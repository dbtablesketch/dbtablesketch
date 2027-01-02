//! The rules of invitations to a team (TM-01.2 to TM-01.6), to a diagram (TM-06.1, TM-06.2) and to
//! the instance (SV-10.2): owners and admins of the team, whoever has admin on the diagram, or the
//! instance admin make, list and revoke them, and whoever has the link reads it, makes an account with
//! it and accepts it. With email on, the link is also sent to the invited address (TM-09).

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::OffsetDateTime;

use super::invitation::{
    INVITATION_LIFETIME, INVITING_LEVEL, INVITING_ROLE, Invitation, InvitationEmailStatus,
    invited_level, invited_role, pending_invitations,
};
use super::invitation_mail::{InvitationMail, InvitationMailOutcome};
use super::mail_limits::InvitationMailLimits;
use super::repository::{
    AcceptedInvitation, InvitationRepository, NewInvitation, NewInvitationLink, UsedInvitation,
};
use super::token::InvitationToken;
use crate::error::AppError;
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::access::level::LevelCheck;
use crate::features::accounts::email_field_error;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::auth::sign_up_service::{SignUpInput, SignUpService, SignUpWay};
use crate::features::email::mail_queue::{MailOutcome, MailOutcomeReceiver, MailQueueService};
use crate::features::email::service::EmailSettingsService;
use crate::features::instance::service::{InstanceSettingsService, require_admin};
use crate::features::notifications::invitation_accepted::InvitationAccepted;
use crate::features::notifications::service::NotificationService;
use crate::features::teams::repository::TeamRepository;
use crate::features::teams::role::RoleCheck;
use crate::state::AppState;

/// An invitation as it was just stored, with the token only its link ever holds.
pub struct MadeInvitation {
    /// The invitation.
    pub invitation: Invitation,
    /// The link's secret.
    pub token: InvitationToken,
}

/// An invitation that works, as whoever has its link sees it.
pub struct OpenedInvitation {
    /// The invitation.
    pub invitation: Invitation,
    /// Whether an account can be made with it (TM-01.5).
    pub can_create_account: bool,
    /// Whether that account can have a password (TM-08.8). Without one only the provider makes it.
    pub takes_password: bool,
}

/// What the invited person enters to make an account. Not `Debug`, so neither the token nor the
/// password reaches a log line.
pub struct InvitedSignUpInput {
    /// The link's token.
    pub token: InvitationToken,
    /// The name.
    pub name: String,
    /// The password.
    pub password: String,
}

/// Makes and uses invitations, with the ports it needs.
#[derive(Clone)]
pub struct InvitationService {
    invitations: Arc<dyn InvitationRepository>,
    teams: Arc<dyn TeamRepository>,
    access_changes: Arc<dyn AccessChanges>,
    clock: Arc<dyn Clock>,
    instance_settings_service: InstanceSettingsService,
    sign_up_service: SignUpService,
    email_settings: EmailSettingsService,
    mail_queue: MailQueueService,
    mail_limits: Arc<InvitationMailLimits>,
    notification_service: NotificationService,
    public_url: Option<String>,
}

impl FromRef<AppState> for InvitationService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            invitations: state.invitations.clone(),
            teams: state.teams.clone(),
            access_changes: state.access_changes.clone(),
            clock: state.clock.clone(),
            instance_settings_service: InstanceSettingsService::from_ref(state),
            sign_up_service: SignUpService::from_ref(state),
            email_settings: EmailSettingsService::from_ref(state),
            mail_queue: MailQueueService::from_ref(state),
            mail_limits: state.invitation_mail_limits.clone(),
            notification_service: NotificationService::from_ref(state),
            public_url: state.public_url.clone(),
        }
    }
}

impl InvitationService {
    /// Invites an email address into the team. The answer never says whether the email has an
    /// account or is in the team already (decision D24).
    pub async fn invite_to_team(
        &self,
        user: &User,
        team_id: &str,
        email: &str,
        role_text: &str,
        send_email: bool,
    ) -> Result<MadeInvitation, AppError> {
        ensure_email(email)?;
        let role = invited_role(role_text)?;
        let now = self.clock.now();
        let (token, link) = self.new_link(send_email, now).await?;
        let invitation = self
            .invitations
            .invite_to_team(
                RoleCheck::new(&user.id, INVITING_ROLE),
                team_id,
                role,
                new_invitation(email, link, now),
                AuditSource::by_user(&user.id, now),
            )
            .await?;
        Ok(self.with_mail(user, invitation, token, now).await)
    }

    /// Invites an email address to the diagram as a guest (TM-06.1). As for a team, the answer never
    /// says whether the email has an account or access already.
    pub async fn invite_to_diagram(
        &self,
        user: &User,
        diagram_id: &str,
        email: &str,
        level_text: &str,
        send_email: bool,
    ) -> Result<MadeInvitation, AppError> {
        ensure_email(email)?;
        let level = invited_level(level_text)?;
        let now = self.clock.now();
        let (token, link) = self.new_link(send_email, now).await?;
        let invitation = self
            .invitations
            .invite_to_diagram(
                LevelCheck::new(&user.id, INVITING_LEVEL),
                diagram_id,
                level,
                new_invitation(email, link, now),
                AuditSource::by_user(&user.id, now),
            )
            .await?;
        Ok(self.with_mail(user, invitation, token, now).await)
    }

    /// The team's invitations that work now, by email. A diagram's are in the list of who has
    /// access.
    pub async fn list_of_team(
        &self,
        user: &User,
        team_id: &str,
    ) -> Result<Vec<Invitation>, AppError> {
        let team = self.teams.find(&user.id, team_id).await?;
        RoleCheck::new(&user.id, INVITING_ROLE).judge(team.map(|team| team.role))?;
        let invitations = self.invitations.list_team_invitations(team_id).await?;
        Ok(pending_invitations(invitations, self.clock.now()))
    }

    /// Ends an invitation to the team nobody has used yet.
    pub async fn revoke_from_team(
        &self,
        user: &User,
        team_id: &str,
        invitation_id: &str,
    ) -> Result<(), AppError> {
        self.invitations
            .revoke_from_team(
                RoleCheck::new(&user.id, INVITING_ROLE),
                team_id,
                invitation_id,
                AuditSource::by_user(&user.id, self.clock.now()),
            )
            .await
    }

    /// Ends an invitation to the diagram nobody has used yet (TM-06.5).
    pub async fn revoke_from_diagram(
        &self,
        user: &User,
        diagram_id: &str,
        invitation_id: &str,
    ) -> Result<(), AppError> {
        self.invitations
            .revoke_from_diagram(
                LevelCheck::new(&user.id, INVITING_LEVEL),
                diagram_id,
                invitation_id,
                AuditSource::by_user(&user.id, self.clock.now()),
            )
            .await
    }

    /// Invites an email address to make an account (SV-10.2). As for a team, the answer never says
    /// whether the email has one already.
    pub async fn invite_to_instance(
        &self,
        admin: &User,
        email: &str,
        send_email: bool,
        client_address: IpAddr,
    ) -> Result<MadeInvitation, AppError> {
        require_admin(admin)?;
        ensure_email(email)?;
        let now = self.clock.now();
        let (token, link) = self.new_link(send_email, now).await?;
        let audit_source = AuditSource::by_user(&admin.id, now).from_address(client_address);
        let invitation = self
            .invitations
            .invite_to_instance(&admin.id, new_invitation(email, link, now), audit_source)
            .await?;
        Ok(self.with_mail(admin, invitation, token, now).await)
    }

    /// The invitations to the instance that work now, by email.
    pub async fn list_of_instance(&self, admin: &User) -> Result<Vec<Invitation>, AppError> {
        require_admin(admin)?;
        let invitations = self.invitations.list_instance_invitations().await?;
        Ok(pending_invitations(invitations, self.clock.now()))
    }

    /// Ends an invitation to the instance nobody has used yet.
    pub async fn revoke_from_instance(
        &self,
        admin: &User,
        invitation_id: &str,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        require_admin(admin)?;
        let audit_source =
            AuditSource::by_user(&admin.id, self.clock.now()).from_address(client_address);
        self.invitations
            .revoke_from_instance(&admin.id, invitation_id, audit_source)
            .await
    }

    /// Sends an invitation to the team again, with a new link, since only the old one's hash is
    /// stored (TM-09.4). The old link works no more, and the invitation is from whoever sends it now.
    pub async fn send_again_to_team(
        &self,
        user: &User,
        team_id: &str,
        invitation_id: &str,
    ) -> Result<MadeInvitation, AppError> {
        let now = self.clock.now();
        let (token, link) = self.new_link(true, now).await?;
        let invitation = self
            .invitations
            .renew_link_of_team(
                RoleCheck::new(&user.id, INVITING_ROLE),
                team_id,
                invitation_id,
                link,
                AuditSource::by_user(&user.id, now),
            )
            .await?;
        Ok(self.with_mail(user, invitation, token, now).await)
    }

    /// The same for an invitation to the diagram.
    pub async fn send_again_to_diagram(
        &self,
        user: &User,
        diagram_id: &str,
        invitation_id: &str,
    ) -> Result<MadeInvitation, AppError> {
        let now = self.clock.now();
        let (token, link) = self.new_link(true, now).await?;
        let invitation = self
            .invitations
            .renew_link_of_diagram(
                LevelCheck::new(&user.id, INVITING_LEVEL),
                diagram_id,
                invitation_id,
                link,
                AuditSource::by_user(&user.id, now),
            )
            .await?;
        Ok(self.with_mail(user, invitation, token, now).await)
    }

    /// The same for an invitation to the instance.
    pub async fn send_again_to_instance(
        &self,
        admin: &User,
        invitation_id: &str,
        client_address: IpAddr,
    ) -> Result<MadeInvitation, AppError> {
        require_admin(admin)?;
        let now = self.clock.now();
        let (token, link) = self.new_link(true, now).await?;
        let audit_source = AuditSource::by_user(&admin.id, now).from_address(client_address);
        let invitation = self
            .invitations
            .renew_link_of_instance(&admin.id, invitation_id, link, audit_source)
            .await?;
        Ok(self.with_mail(admin, invitation, token, now).await)
    }

    /// Stores that the mails that waited when the server stopped were not sent: they waited in memory
    /// only (decision D25). For the start of the server, before it takes requests.
    pub async fn give_up_waiting_emails(&self) -> Result<(), AppError> {
        self.invitations.give_up_waiting_emails().await
    }

    /// A new link and its token. Its mail counts as waiting when one is wanted and email works.
    async fn new_link(
        &self,
        send_email: bool,
        now: OffsetDateTime,
    ) -> Result<(InvitationToken, NewInvitationLink), AppError> {
        let is_mail_made = send_email && self.email_settings.working_settings().await?.is_some();
        let token = InvitationToken::generate()?;
        let link = NewInvitationLink {
            token_hash: token.hash(),
            expires_at: now + INVITATION_LIFETIME,
            email_status: if is_mail_made {
                InvitationEmailStatus::Queued
            } else {
                InvitationEmailStatus::NotSent
            },
        };
        Ok((token, link))
    }

    /// The stored invitation for the answer, after its mail went into the queue when it has one. No
    /// failure from here on undoes the invitation.
    async fn with_mail(
        &self,
        inviter: &User,
        mut invitation: Invitation,
        token: InvitationToken,
        now: OffsetDateTime,
    ) -> MadeInvitation {
        if invitation.email_status == Some(InvitationEmailStatus::Queued)
            && !self
                .enqueue_mail(&inviter.id, &invitation, &token, now)
                .await
        {
            invitation.email_status = Some(InvitationEmailStatus::NotSent);
        }
        MadeInvitation { invitation, token }
    }

    /// Puts the invitation's mail into the queue. False when a limit (TM-09.5) or a full queue keeps
    /// it from being sent, which is stored then.
    async fn enqueue_mail(
        &self,
        inviter_user_id: &str,
        invitation: &Invitation,
        token: &InvitationToken,
        now: OffsetDateTime,
    ) -> bool {
        let mail_outcome = InvitationMailOutcome {
            invitations: self.invitations.clone(),
            token_hash: token.hash(),
        };
        // Email never works without a public URL.
        let sending_url = self.public_url.as_deref().filter(|_| {
            self.mail_limits
                .count(inviter_user_id, &invitation.email, now)
        });
        let Some(public_url) = sending_url else {
            mail_outcome.receive(MailOutcome::NotSent).await;
            return false;
        };
        let mail = InvitationMail::new(
            invitation,
            token,
            public_url,
            self.invitations.clone(),
            self.clock.clone(),
        );
        self.mail_queue
            .enqueue_and_tell(Box::new(mail), Arc::new(mail_outcome))
            .await
    }

    /// What the link's page shows, signed in or not.
    pub async fn read(&self, token: &InvitationToken) -> Result<OpenedInvitation, AppError> {
        self.find_open_by_hash(&token.hash())
            .await?
            .ok_or(AppError::InvitationNotFound)
    }

    /// Lets the user into the invitation's team or onto its diagram, which uses the invitation up, and
    /// tells whoever made it (AC-06.3).
    pub async fn accept(
        &self,
        user: &User,
        token: &InvitationToken,
    ) -> Result<AcceptedInvitation, AppError> {
        let used = self
            .invitations
            .accept(&token.hash(), &user.id, self.clock.now())
            .await?;
        self.access_changes
            .tell(AccessChange::OfPerson(user.id.clone()));
        self.tell_inviter(&used, &user.id).await;
        Ok(used.accepted)
    }

    /// Tells whoever made the invitation that this person used it (AC-06.3).
    pub async fn tell_inviter(&self, used: &UsedInvitation, invited_user_id: &str) {
        self.notification_service
            .notify(InvitationAccepted {
                inviter_user_id: used.inviter_user_id.clone(),
                invited_user_id: invited_user_id.to_owned(),
                place: (&used.accepted).into(),
            })
            .await;
    }

    /// The invitation whose token has this hash while it works, and whether an account can be made with
    /// it now (TM-01.5). `None` for every other.
    pub async fn find_open_by_hash(
        &self,
        token_hash: &str,
    ) -> Result<Option<OpenedInvitation>, AppError> {
        let now = self.clock.now();
        let found_invitation = self.invitations.find_invitation(token_hash).await?;
        let Some(invitation) = found_invitation.filter(|invitation| invitation.is_open(now)) else {
            return Ok(None);
        };
        let settings = self.instance_settings_service.read().await?;
        Ok(Some(OpenedInvitation {
            can_create_account: invitation.target.is_instance()
                || settings.is_invited_sign_up_open(),
            takes_password: self.sign_up_service.takes_password_of_members().await?,
            invitation,
        }))
    }

    /// Stores a new member with the invited email. An invitation to a team or a diagram stays, since
    /// accepting it is a step of its own (TM-01.5); one to the instance is used up by it, and works
    /// whatever the settings say about sign-up (SV-10.2). While they close it to everybody else, any
    /// other request reads only that, and every one while nobody new can sign in with a password
    /// (TM-08.8). `input` is the refusal of a body that cannot be read.
    pub async fn sign_up(
        &self,
        input: Result<InvitedSignUpInput, AppError>,
        client_address: IpAddr,
    ) -> Result<User, AppError> {
        if !self.sign_up_service.takes_password_of_members().await? {
            return Err(AppError::SignUpClosed);
        }
        let settings = self.instance_settings_service.read().await?;
        let (input, invitation) = if settings.is_invited_sign_up_open() {
            self.sign_up_service.ensure_address_open(client_address)?;
            let input = input?;
            let invitation = self.find_open(&input.token).await?;
            (input, invitation)
        } else {
            let input = input.map_err(|_| AppError::SignUpClosed)?;
            let invitation = match self.find_open(&input.token).await {
                Ok(invitation) if invitation.target.is_instance() => invitation,
                Ok(_) | Err(AppError::InvitationNotFound) => return Err(AppError::SignUpClosed),
                Err(error) => return Err(error),
            };
            self.sign_up_service.ensure_address_open(client_address)?;
            (input, invitation)
        };
        let token_hash = input.token.hash();
        let way = if invitation.target.is_instance() {
            SignUpWay::InstanceInvitation {
                token_hash: &token_hash,
            }
        } else {
            SignUpWay::Invitation
        };
        self.sign_up_service
            .create_member(
                SignUpInput {
                    name: input.name,
                    email: invitation.email,
                    password: input.password,
                    client_address,
                },
                way,
            )
            .await
    }

    /// The invitation with this token while it works; 404 `invitation_not_found` for every other.
    async fn find_open(&self, token: &InvitationToken) -> Result<Invitation, AppError> {
        let now = self.clock.now();
        self.invitations
            .find_invitation(&token.hash())
            .await?
            .filter(|invitation| invitation.is_open(now))
            .ok_or(AppError::InvitationNotFound)
    }
}

/// A new invitation to store for this email address.
fn new_invitation(email: &str, link: NewInvitationLink, now: OffsetDateTime) -> NewInvitation {
    NewInvitation {
        id: uuid_v7_at(now),
        email: email.trim().to_owned(),
        link,
    }
}

/// 422 `invalid_fields` for a text that is no email address.
fn ensure_email(email: &str) -> Result<(), AppError> {
    match email_field_error(email) {
        Some(field_error) => Err(AppError::InvalidFields(vec![field_error])),
        None => Ok(()),
    }
}
