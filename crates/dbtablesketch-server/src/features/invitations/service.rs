//! The rules of invitations to a team (TM-01.2 to TM-01.6) and to a diagram (TM-06.1, TM-06.2):
//! owners and admins of the team, or whoever has admin on the diagram, make, list and revoke them,
//! and whoever has the link reads it, makes an account with it and accepts it.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::OffsetDateTime;

use super::invitation::{
    INVITATION_LIFETIME, INVITING_LEVEL, INVITING_ROLE, Invitation, InvitedRight, invited_level,
    invited_role, pending_invitations,
};
use super::repository::{AcceptedInvitation, InvitationRepository, NewInvitation};
use super::token::InvitationToken;
use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::accounts::email_field_error;
use crate::features::accounts::repository::User;
use crate::features::audit::event::{AccountWay, AuditSource};
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::auth::sign_up_service::{SignUpInput, SignUpService};
use crate::features::instance::service::InstanceSettingsService;
use crate::features::teams::repository::TeamRepository;
use crate::features::teams::role::RoleCheck;
use crate::state::AppState;

/// An invitation just made, with the token only its link ever holds.
pub struct MadeInvitation {
    /// The invitation's id.
    pub id: String,
    /// The invited email address, trimmed.
    pub email: String,
    /// The role or the level it gives.
    pub right: InvitedRight,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
    /// The link's secret.
    pub token: InvitationToken,
}

impl MadeInvitation {
    /// An invitation made at `now` with a new token, not stored yet.
    fn new(email: &str, right: InvitedRight, now: OffsetDateTime) -> Result<Self, AppError> {
        Ok(Self {
            id: uuid_v7_at(now),
            email: email.trim().to_owned(),
            right,
            expires_at: now + INVITATION_LIFETIME,
            token: InvitationToken::generate()?,
        })
    }

    /// What is stored of it: the token's hash, never the token.
    fn to_store(&self) -> NewInvitation {
        NewInvitation {
            id: self.id.clone(),
            token_hash: self.token.hash(),
            email: self.email.clone(),
            expires_at: self.expires_at,
        }
    }
}

/// An invitation that works, as whoever has its link sees it.
pub struct OpenedInvitation {
    /// The invitation.
    pub invitation: Invitation,
    /// Whether an account can be made with it (TM-01.5).
    pub can_create_account: bool,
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
    /// Where the request came from, for the sign-in limit (SV-04.11).
    pub client_address: IpAddr,
}

/// Makes and uses invitations, with the ports it needs.
#[derive(Clone)]
pub struct InvitationService {
    invitations: Arc<dyn InvitationRepository>,
    teams: Arc<dyn TeamRepository>,
    clock: Arc<dyn Clock>,
    instance_settings_service: InstanceSettingsService,
    sign_up_service: SignUpService,
}

impl FromRef<AppState> for InvitationService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            invitations: state.invitations.clone(),
            teams: state.teams.clone(),
            clock: state.clock.clone(),
            instance_settings_service: InstanceSettingsService::from_ref(state),
            sign_up_service: SignUpService::from_ref(state),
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
    ) -> Result<MadeInvitation, AppError> {
        ensure_email(email)?;
        let role = invited_role(role_text)?;
        let now = self.clock.now();
        let made = MadeInvitation::new(email, InvitedRight::Role(role), now)?;
        self.invitations
            .invite_to_team(
                RoleCheck::new(&user.id, INVITING_ROLE),
                team_id,
                role,
                made.to_store(),
                AuditSource::by_user(&user.id, now),
            )
            .await?;
        Ok(made)
    }

    /// Invites an email address to the diagram as a guest (TM-06.1). As for a team, the answer never
    /// says whether the email has an account or access already.
    pub async fn invite_to_diagram(
        &self,
        user: &User,
        diagram_id: &str,
        email: &str,
        level_text: &str,
    ) -> Result<MadeInvitation, AppError> {
        ensure_email(email)?;
        let level = invited_level(level_text)?;
        let now = self.clock.now();
        let made = MadeInvitation::new(email, InvitedRight::Level(level), now)?;
        self.invitations
            .invite_to_diagram(
                LevelCheck::new(&user.id, INVITING_LEVEL),
                diagram_id,
                level,
                made.to_store(),
                AuditSource::by_user(&user.id, now),
            )
            .await?;
        Ok(made)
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

    /// What the link's page shows, signed in or not.
    pub async fn read(&self, token: &InvitationToken) -> Result<OpenedInvitation, AppError> {
        let invitation = self.find_open(token).await?;
        let settings = self.instance_settings_service.read().await?;
        Ok(OpenedInvitation {
            invitation,
            can_create_account: settings.is_invited_sign_up_open(),
        })
    }

    /// Lets the user into the invitation's team or onto its diagram, which uses the invitation up.
    pub async fn accept(
        &self,
        user: &User,
        token: &InvitationToken,
    ) -> Result<AcceptedInvitation, AppError> {
        self.invitations
            .accept(&token.hash(), &user.id, self.clock.now())
            .await
    }

    /// What sign-up with an invitation checks before the body is read, as
    /// [`SignUpService::ensure_invited_sign_up_allowed`].
    pub async fn ensure_sign_up_allowed(&self, client_address: IpAddr) -> Result<(), AppError> {
        self.sign_up_service
            .ensure_invited_sign_up_allowed(client_address)
            .await
    }

    /// Stores a new member with the invited email (TM-01.5). The invitation stays, since accepting
    /// it is a step of its own.
    pub async fn sign_up(&self, input: InvitedSignUpInput) -> Result<User, AppError> {
        self.ensure_sign_up_allowed(input.client_address).await?;
        let invitation = self.find_open(&input.token).await?;
        self.sign_up_service
            .create_member(
                SignUpInput {
                    name: input.name,
                    email: invitation.email,
                    password: input.password,
                    client_address: input.client_address,
                },
                AccountWay::Invitation,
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

/// 422 `invalid_fields` for a text that is no email address.
fn ensure_email(email: &str) -> Result<(), AppError> {
    match email_field_error(email) {
        Some(field_error) => Err(AppError::InvalidFields(vec![field_error])),
        None => Ok(()),
    }
}
