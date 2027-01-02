//! The invitation endpoints' wire shapes. What holds a token is not `Debug`, so it never reaches a
//! log line.

use serde::{Deserialize, Serialize};

use super::invitation::{Invitation, InvitationEmailStatus, InvitationTarget, InvitedRight};
use super::repository::AcceptedInvitation;
use super::service::{MadeInvitation, OpenedInvitation};
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::diagrams::dto::wire_time;
use crate::features::teams::dto::TeamBody;
use crate::features::teams::role::TeamRole;

/// An invitation is sent unless the request says otherwise (TM-09.1).
fn sends_email_by_default() -> bool {
    true
}

/// The body of `POST /api/teams/{team_id}/invitations` (TM-01.2). A missing email counts as empty,
/// a missing role as one that does not exist.
#[derive(Debug, Deserialize)]
pub struct InviteToTeamRequest {
    /// The invited email address.
    #[serde(default)]
    pub email: String,
    /// `member` or `admin`.
    #[serde(default)]
    pub role: String,
    /// Whether to send the link by mail too.
    #[serde(default = "sends_email_by_default")]
    pub send_email: bool,
}

/// The body of `POST /api/diagrams/{diagram_id}/invitations` (TM-06.1). A missing email counts as
/// empty, a missing level as one that does not exist.
#[derive(Debug, Deserialize)]
pub struct InviteToDiagramRequest {
    /// The invited email address.
    #[serde(default)]
    pub email: String,
    /// `view` or `comment`.
    #[serde(default)]
    pub level: String,
    /// Whether to send the link by mail too.
    #[serde(default = "sends_email_by_default")]
    pub send_email: bool,
}

/// The body of `POST /api/instance/invitations` (SV-10.2). A missing email counts as empty.
#[derive(Debug, Deserialize)]
pub struct InviteToInstanceRequest {
    /// The invited email address.
    #[serde(default)]
    pub email: String,
    /// Whether to send the link by mail too.
    #[serde(default = "sends_email_by_default")]
    pub send_email: bool,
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

/// The answer to making an invitation or sending it again, the only ones that ever hold its link
/// (TM-01.2, TM-09.4).
#[derive(Serialize)]
pub struct MadeInvitationBody {
    /// The invitation's id.
    pub id: String,
    /// The invited email address.
    pub email: String,
    /// `role` for a team and for the instance, `level` for a diagram.
    #[serde(flatten)]
    pub right: InvitedRight,
    /// When it stops working, as RFC 3339 text.
    pub expires_at: String,
    /// The link to give to the invited person.
    pub link: String,
    /// `queued` or `not_sent` (TM-09.1).
    pub email_status: Option<InvitationEmailStatus>,
}

impl MadeInvitationBody {
    /// The answer with the link below the app's address.
    pub fn new(made: MadeInvitation, app_url: &str) -> Result<Self, AppError> {
        Ok(Self {
            link: made.token.link(app_url),
            id: made.invitation.id,
            email: made.invitation.email,
            right: made.invitation.target.right(),
            expires_at: wire_time(made.invitation.expires_at)?,
            email_status: made.invitation.email_status,
        })
    }
}

/// A pending invitation in the list of a team or of the instance, or in the list of who has access to
/// a diagram.
#[derive(Debug, Serialize)]
pub struct PendingInvitationBody {
    /// The invitation's id, to revoke it.
    pub id: String,
    /// The invited email address.
    pub email: String,
    /// `role` for a team and for the instance, `level` for a diagram.
    #[serde(flatten)]
    pub right: InvitedRight,
    /// The name of the person who made it.
    pub inviter_name: String,
    /// When it stops working, as RFC 3339 text.
    pub expires_at: String,
    /// `queued`, `sent` or `not_sent` (TM-09.4), null for one made before invitations were sent.
    pub email_status: Option<InvitationEmailStatus>,
}

impl PendingInvitationBody {
    /// The list's entry for an invitation.
    pub fn from_invitation(invitation: Invitation) -> Result<Self, AppError> {
        Ok(Self {
            id: invitation.id,
            email: invitation.email,
            right: invitation.target.right(),
            inviter_name: invitation.inviter_name,
            expires_at: wire_time(invitation.expires_at)?,
            email_status: invitation.email_status,
        })
    }
}

/// What the invitation page shows to whoever has the link (TM-01.3). It does not say whether the
/// email has an account, and a diagram's never names the diagram's team (TM-06.3).
#[derive(Debug, Serialize)]
pub struct OpenedInvitationBody {
    /// What the invitation is to.
    #[serde(flatten)]
    pub target: OpenedTargetBody,
    /// The name of the person who made the invitation.
    pub inviter_name: String,
    /// The invited email address.
    pub email: String,
    /// Whether the invited person may make an account with a password here (TM-01.5, TM-08.8).
    pub can_create_account: bool,
}

/// What an opened invitation is to, told apart by `kind`.
#[derive(Debug, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum OpenedTargetBody {
    /// A team.
    Team {
        /// The team's name.
        team_name: String,
        /// `member` or `admin`.
        role: TeamRole,
    },
    /// A diagram.
    Diagram {
        /// The diagram's name.
        diagram_name: String,
        /// `view` or `comment`.
        level: AccessLevel,
    },
    /// The instance.
    Instance,
}

impl From<OpenedInvitation> for OpenedInvitationBody {
    fn from(opened: OpenedInvitation) -> Self {
        let target = match opened.invitation.target {
            InvitationTarget::Team {
                team_name, role, ..
            } => OpenedTargetBody::Team { team_name, role },
            InvitationTarget::Diagram {
                diagram_name,
                level,
                ..
            } => OpenedTargetBody::Diagram {
                diagram_name,
                level,
            },
            InvitationTarget::Instance { .. } => OpenedTargetBody::Instance,
        };
        Self {
            target,
            inviter_name: opened.invitation.inviter_name,
            email: opened.invitation.email,
            can_create_account: opened.can_create_account && opened.takes_password,
        }
    }
}

/// The answer to accepting: where the person is now, told apart by `kind`.
#[derive(Debug, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum AcceptedInvitationBody {
    /// The team, as every team endpoint answers it.
    Team(TeamBody),
    /// The diagram.
    Diagram {
        /// The diagram's id.
        id: String,
        /// The diagram's name.
        name: String,
        /// The level the person really has on it now.
        level: AccessLevel,
    },
}

impl From<AcceptedInvitation> for AcceptedInvitationBody {
    fn from(accepted: AcceptedInvitation) -> Self {
        match accepted {
            AcceptedInvitation::Team(team) => Self::Team(team.into()),
            AcceptedInvitation::Diagram(diagram) => Self::Diagram {
                id: diagram.id,
                name: diagram.name,
                level: diagram.level,
            },
        }
    }
}
