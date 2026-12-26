//! The invitation endpoints' wire shapes. What holds a token is not `Debug`, so it never reaches a
//! log line.

use serde::{Deserialize, Serialize};

use super::invitation::TeamInvitation;
use super::service::{MadeInvitation, OpenedInvitation};
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;
use crate::features::teams::role::TeamRole;

/// The body of `POST /api/teams/{team_id}/invitations` (TM-01.2). A missing email counts as empty,
/// a missing role as one that does not exist.
#[derive(Debug, Deserialize)]
pub struct InviteRequest {
    /// The invited email address.
    #[serde(default)]
    pub email: String,
    /// `member` or `admin`.
    #[serde(default)]
    pub role: String,
}

/// The body of `POST /api/invitations/read` and `/accept`. A missing token counts as an unknown
/// one.
#[derive(Deserialize)]
pub struct InvitationTokenRequest {
    /// The text after the link's `#`.
    #[serde(default)]
    pub token: String,
}

/// The body of `POST /api/invitations/sign-up` (TM-01.5). It has no email: the account gets the
/// invited one.
#[derive(Deserialize)]
pub struct InvitedSignUpRequest {
    /// The text after the link's `#`.
    #[serde(default)]
    pub token: String,
    /// The name.
    #[serde(default)]
    pub name: String,
    /// The password.
    #[serde(default)]
    pub password: String,
}

/// The answer to making an invitation, the only one that ever holds its link (TM-01.2).
#[derive(Serialize)]
pub struct MadeInvitationBody {
    /// The invitation's id.
    pub id: String,
    /// The invited email address.
    pub email: String,
    /// `member` or `admin`.
    pub role: TeamRole,
    /// When it stops working, as RFC 3339 text.
    pub expires_at: String,
    /// The link to give to the invited person.
    pub link: String,
}

impl MadeInvitationBody {
    /// The answer with the link below the app's address.
    pub fn new(made: MadeInvitation, app_url: &str) -> Result<Self, AppError> {
        Ok(Self {
            link: format!("{app_url}/invite#{}", made.token.as_str()),
            id: made.id,
            email: made.email,
            role: made.role,
            expires_at: wire_time(made.expires_at)?,
        })
    }
}

/// A pending invitation in the team's list.
#[derive(Debug, Serialize)]
pub struct PendingInvitationBody {
    /// The invitation's id, to revoke it.
    pub id: String,
    /// The invited email address.
    pub email: String,
    /// `member` or `admin`.
    pub role: TeamRole,
    /// The name of the person who made it.
    pub inviter_name: String,
    /// When it stops working, as RFC 3339 text.
    pub expires_at: String,
}

impl PendingInvitationBody {
    /// The list's entry for an invitation.
    pub fn from_invitation(invitation: TeamInvitation) -> Result<Self, AppError> {
        Ok(Self {
            id: invitation.id,
            email: invitation.email,
            role: invitation.role,
            inviter_name: invitation.inviter_name,
            expires_at: wire_time(invitation.expires_at)?,
        })
    }
}

/// What the invitation page shows to whoever has the link (TM-01.3). It does not say whether the
/// email has an account.
#[derive(Debug, Serialize)]
pub struct OpenedInvitationBody {
    /// The team's name.
    pub team_name: String,
    /// The name of the person who made the invitation.
    pub inviter_name: String,
    /// `member` or `admin`.
    pub role: TeamRole,
    /// The invited email address.
    pub email: String,
    /// Whether the invited person may make an account here (TM-01.5).
    pub can_create_account: bool,
}

impl From<OpenedInvitation> for OpenedInvitationBody {
    fn from(opened: OpenedInvitation) -> Self {
        Self {
            team_name: opened.invitation.team_name,
            inviter_name: opened.invitation.inviter_name,
            role: opened.invitation.role,
            email: opened.invitation.email,
            can_create_account: opened.can_create_account,
        }
    }
}
