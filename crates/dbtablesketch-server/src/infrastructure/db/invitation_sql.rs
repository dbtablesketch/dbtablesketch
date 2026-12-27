//! The statements of the invitation repository, the same on both databases. `lower` compares emails
//! as each database's unique index on `users` does (AC-01.3).

use super::grant_sql::stored_level;
use super::read_time;
use super::team_sql::stored_role;
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::invitations::invitation::{
    Invitation, InvitationEmailStatus, InvitationTarget,
};
use crate::features::users::instance_role::InstanceRole;

/// Selects an [`InvitationRow`] for each invitation that fits `$condition`, to a team, to a
/// diagram or to the instance.
macro_rules! select_invitations_sql {
    ($condition:literal) => {
        concat!(
            "SELECT invitations.id, invitations.email, invitations.expires_at, \
             invitations.email_status, invitations.invited_by, inviters.name AS inviter_name, \
             inviters.suspended_at AS inviter_suspended_at, \
             inviters.role AS inviter_instance_role, \
             teams.id AS team_id, teams.name AS team_name, invitations.role, \
             inviter_membership.role AS inviter_role, \
             diagrams.id AS diagram_id, diagrams.name AS diagram_name, invitations.level \
             FROM invitations JOIN users AS inviters ON inviters.id = invitations.invited_by \
             LEFT JOIN teams ON teams.id = invitations.team_id \
             LEFT JOIN team_members AS inviter_membership \
             ON inviter_membership.team_id = invitations.team_id \
             AND inviter_membership.user_id = invitations.invited_by \
             LEFT JOIN diagrams ON diagrams.id = invitations.diagram_id WHERE ",
            $condition
        )
    };
}

/// Every invitation to the team `$1`.
pub(super) const SELECT_OF_TEAM: &str = select_invitations_sql!("invitations.team_id = $1");

/// Every invitation to the diagram `$1`.
pub(super) const SELECT_OF_DIAGRAM: &str = select_invitations_sql!("invitations.diagram_id = $1");

/// Every invitation to the instance.
pub(super) const SELECT_OF_INSTANCE: &str =
    select_invitations_sql!("invitations.team_id IS NULL AND invitations.diagram_id IS NULL");

/// The invitation with the token hash `$1`.
pub(super) const SELECT_BY_TOKEN_HASH: &str =
    select_invitations_sql!("invitations.token_hash = $1");

/// Deletes the team `$1`'s earlier invitation for the email `$2`.
pub(super) const DELETE_OF_TEAM_FOR_EMAIL: &str =
    "DELETE FROM invitations WHERE team_id = $1 AND lower(email) = lower($2)";

/// Deletes the diagram `$1`'s earlier invitation for the email `$2`.
pub(super) const DELETE_OF_DIAGRAM_FOR_EMAIL: &str =
    "DELETE FROM invitations WHERE diagram_id = $1 AND lower(email) = lower($2)";

/// Deletes the instance's earlier invitation for the email `$1`.
pub(super) const DELETE_OF_INSTANCE_FOR_EMAIL: &str = "DELETE FROM invitations \
     WHERE team_id IS NULL AND diagram_id IS NULL AND lower(email) = lower($1)";

/// Deletes the instance's unused invitation for the email of the person `$1`.
pub(super) const DELETE_OF_INSTANCE_FOR_PERSON: &str = "DELETE FROM invitations \
     WHERE team_id IS NULL AND diagram_id IS NULL \
     AND lower(email) = (SELECT lower(email) FROM users WHERE id = $1)";

/// Deletes the unused invitations to the diagram `$1` for the email of the person `$2`.
pub(super) const DELETE_OF_DIAGRAM_FOR_PERSON: &str = "DELETE FROM invitations \
     WHERE diagram_id = $1 AND lower(email) = (SELECT lower(email) FROM users WHERE id = $2)";

pub(super) const INSERT_TO_TEAM: &str = "INSERT INTO invitations \
     (id, token_hash, email, invited_by, expires_at, email_status, team_id, role) \
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)";

pub(super) const INSERT_TO_DIAGRAM: &str = "INSERT INTO invitations \
     (id, token_hash, email, invited_by, expires_at, email_status, diagram_id, level) \
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)";

pub(super) const INSERT_TO_INSTANCE: &str = "INSERT INTO invitations \
     (id, token_hash, email, invited_by, expires_at, email_status) VALUES ($1, $2, $3, $4, $5, $6)";

/// Gives an invitation the token hash `$1`, the time `$2`, the mail status `$3` and the maker `$4`, when
/// it fits `$condition`.
macro_rules! renew_link_sql {
    ($condition:literal) => {
        concat!(
            "UPDATE invitations SET token_hash = $1, expires_at = $2, email_status = $3, \
             invited_by = $4 WHERE ",
            $condition
        )
    };
}

/// Gives the invitation `$5` of the team `$6` a new link.
pub(super) const RENEW_LINK_OF_TEAM: &str = renew_link_sql!("id = $5 AND team_id = $6");

/// Gives the invitation `$5` of the diagram `$6` a new link.
pub(super) const RENEW_LINK_OF_DIAGRAM: &str = renew_link_sql!("id = $5 AND diagram_id = $6");

/// Gives the invitation `$5` of the instance a new link.
pub(super) const RENEW_LINK_OF_INSTANCE: &str =
    renew_link_sql!("id = $5 AND team_id IS NULL AND diagram_id IS NULL");

/// Stores the mail status `$2` for the link with the token hash `$1`.
pub(super) const UPDATE_EMAIL_STATUS: &str =
    "UPDATE invitations SET email_status = $2 WHERE token_hash = $1";

/// Stores that no waiting mail was sent.
pub(super) const GIVE_UP_WAITING_EMAILS: &str =
    "UPDATE invitations SET email_status = 'not_sent' WHERE email_status = 'queued'";

/// Revokes the invitation `$2` of the team `$1` and answers the role it gave, for the audit log.
pub(super) const DELETE_OF_TEAM: &str =
    "DELETE FROM invitations WHERE team_id = $1 AND id = $2 RETURNING role";

/// Revokes the invitation `$2` of the diagram `$1` and answers the level it gave, for the audit log.
pub(super) const DELETE_OF_DIAGRAM: &str =
    "DELETE FROM invitations WHERE diagram_id = $1 AND id = $2 RETURNING level";

/// Revokes the invitation `$1` of the instance.
pub(super) const DELETE_OF_INSTANCE: &str =
    "DELETE FROM invitations WHERE id = $1 AND team_id IS NULL AND diagram_id IS NULL";

/// How many people have the id `$1` and the email `$2`: one or none.
pub(super) const COUNT_PERSON_WITH_EMAIL: &str =
    "SELECT COUNT(*) FROM users WHERE id = $1 AND lower(email) = lower($2)";

/// Uses the invitation `$1` up. Whoever deletes the row is the one who joins (TM-01.6).
pub(super) const DELETE_USED: &str = "DELETE FROM invitations WHERE id = $1";

/// Makes the person `$2` a member of the team `$1` with the role `$3`, unless they are one.
pub(super) const INSERT_MEMBER: &str = "INSERT INTO team_members (team_id, user_id, role) \
     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING";

/// Gives the person `$2` the level `$3`, view or comment, on the diagram `$1` by a direct grant. The
/// owner of a personal diagram gets none. A grant that is there is only raised: view is the one
/// level below another that an invitation gives.
pub(super) const INSERT_INVITED_GRANT: &str = "INSERT INTO diagram_user_grants \
     (diagram_id, user_id, level) SELECT diagrams.id, $2, $3 FROM diagrams \
     WHERE diagrams.id = $1 AND (diagrams.owner_user_id IS NULL OR diagrams.owner_user_id <> $2) \
     ON CONFLICT (diagram_id, user_id) DO UPDATE SET level = excluded.level \
     WHERE diagram_user_grants.level = 'view'";

/// An invitation as [`select_invitations_sql`] reads it. The columns of the team are `NULL` for a
/// diagram's and the other way round, and all of them for the instance's.
#[derive(sqlx::FromRow)]
pub(super) struct InvitationRow {
    id: String,
    email: String,
    expires_at: String,
    email_status: Option<String>,
    invited_by: String,
    inviter_name: String,
    inviter_suspended_at: Option<String>,
    inviter_instance_role: String,
    team_id: Option<String>,
    team_name: Option<String>,
    role: Option<String>,
    inviter_role: Option<String>,
    diagram_id: Option<String>,
    diagram_name: Option<String>,
    level: Option<String>,
}

impl InvitationRow {
    /// The diagram the invitation is to and the person who made it, whose level there decides
    /// whether it still works; `None` for a team's and the instance's.
    pub(super) fn diagram_and_inviter(&self) -> Option<(&str, &str)> {
        let diagram_id = self.diagram_id.as_deref()?;
        Some((diagram_id, &self.invited_by))
    }

    /// The invitation, with the level its maker has on its diagram now. One that is neither to a team
    /// nor to a diagram is to the instance.
    pub(super) fn into_invitation(
        self,
        inviter_level: Option<AccessLevel>,
    ) -> Result<Invitation, AppError> {
        let target = if let (Some(team_id), Some(team_name), Some(role)) =
            (self.team_id, self.team_name, self.role)
        {
            InvitationTarget::Team {
                team_id,
                team_name,
                role: stored_role(&role)?,
                inviter_role: self.inviter_role.as_deref().map(stored_role).transpose()?,
            }
        } else if let (Some(diagram_id), Some(diagram_name), Some(level)) =
            (self.diagram_id, self.diagram_name, self.level)
        {
            InvitationTarget::Diagram {
                diagram_id,
                diagram_name,
                level: stored_level(&level)?,
                inviter_level,
            }
        } else {
            let inviter_role = InstanceRole::parse(&self.inviter_instance_role)
                .ok_or_else(|| AppError::internal("a stored role is one of the two"))?;
            InvitationTarget::Instance { inviter_role }
        };
        let email_status = self
            .email_status
            .map(|text| {
                InvitationEmailStatus::parse(&text)
                    .ok_or_else(|| AppError::internal("a stored mail status is one of the three"))
            })
            .transpose()?;
        Ok(Invitation {
            id: self.id,
            email: self.email,
            expires_at: read_time(&self.expires_at)?,
            inviter_user_id: self.invited_by,
            inviter_name: self.inviter_name,
            is_inviter_suspended: self.inviter_suspended_at.is_some(),
            email_status,
            target,
        })
    }
}
