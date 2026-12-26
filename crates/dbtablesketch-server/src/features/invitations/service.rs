//! The rules of invitations to a team (TM-01.2 to TM-01.6): owners and admins make, list and
//! revoke them, and whoever has the link reads it, makes an account with it and joins.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::OffsetDateTime;

use super::invitation::{INVITATION_LIFETIME, INVITING_ROLE, TeamInvitation, invited_role};
use super::repository::{InvitationRepository, NewTeamInvitation};
use super::token::InvitationToken;
use crate::error::AppError;
use crate::features::accounts::email_field_error;
use crate::features::accounts::repository::User;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::auth::sign_up_service::{SignUpInput, SignUpService};
use crate::features::instance::service::InstanceSettingsService;
use crate::features::teams::repository::{Team, TeamRepository};
use crate::features::teams::role::{RoleCheck, TeamRole};
use crate::state::AppState;

/// An invitation just made, with the token only its link ever holds.
pub struct MadeInvitation {
    /// The invitation's id.
    pub id: String,
    /// The invited email address, trimmed.
    pub email: String,
    /// The role it gives.
    pub role: TeamRole,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
    /// The link's secret.
    pub token: InvitationToken,
}

/// An invitation that works, as whoever has its link sees it.
pub struct OpenedInvitation {
    /// The invitation.
    pub invitation: TeamInvitation,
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
    pub async fn invite(
        &self,
        user: &User,
        team_id: &str,
        email: &str,
        role_text: &str,
    ) -> Result<MadeInvitation, AppError> {
        if let Some(field_error) = email_field_error(email) {
            return Err(AppError::InvalidFields(vec![field_error]));
        }
        let role = invited_role(role_text)?;
        let now = self.clock.now();
        let made = MadeInvitation {
            id: uuid_v7_at(now),
            email: email.trim().to_owned(),
            role,
            expires_at: now + INVITATION_LIFETIME,
            token: InvitationToken::generate()?,
        };
        self.invitations
            .invite(
                RoleCheck::new(&user.id, INVITING_ROLE),
                team_id,
                NewTeamInvitation {
                    id: made.id.clone(),
                    token_hash: made.token.hash(),
                    email: made.email.clone(),
                    role,
                    expires_at: made.expires_at,
                },
            )
            .await?;
        Ok(made)
    }

    /// The team's invitations that work now, by email.
    pub async fn list(&self, user: &User, team_id: &str) -> Result<Vec<TeamInvitation>, AppError> {
        let team = self.teams.find(&user.id, team_id).await?;
        RoleCheck::new(&user.id, INVITING_ROLE).judge(team.map(|team| team.role))?;
        let now = self.clock.now();
        let mut invitations = self.invitations.list_invitations(team_id).await?;
        invitations.retain(|invitation| invitation.is_open(now));
        invitations.sort_by_cached_key(|invitation| {
            (invitation.email.to_lowercase(), invitation.id.clone())
        });
        Ok(invitations)
    }

    /// Ends an invitation nobody has used yet.
    pub async fn revoke(
        &self,
        user: &User,
        team_id: &str,
        invitation_id: &str,
    ) -> Result<(), AppError> {
        self.invitations
            .revoke(
                RoleCheck::new(&user.id, INVITING_ROLE),
                team_id,
                invitation_id,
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

    /// Makes the user a member of the invitation's team, which uses the invitation up.
    pub async fn accept(&self, user: &User, token: &InvitationToken) -> Result<Team, AppError> {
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

    /// Stores a new member with the invited email (TM-01.5). The invitation stays, since joining
    /// the team is a step of its own.
    pub async fn sign_up(&self, input: InvitedSignUpInput) -> Result<User, AppError> {
        self.ensure_sign_up_allowed(input.client_address).await?;
        let invitation = self.find_open(&input.token).await?;
        self.sign_up_service
            .create_member(SignUpInput {
                name: input.name,
                email: invitation.email,
                password: input.password,
                client_address: input.client_address,
            })
            .await
    }

    /// The invitation with this token while it works; 404 `invitation_not_found` for every other.
    async fn find_open(&self, token: &InvitationToken) -> Result<TeamInvitation, AppError> {
        let now = self.clock.now();
        self.invitations
            .find_invitation(&token.hash())
            .await?
            .filter(|invitation| invitation.is_open(now))
            .ok_or(AppError::InvitationNotFound)
    }
}
