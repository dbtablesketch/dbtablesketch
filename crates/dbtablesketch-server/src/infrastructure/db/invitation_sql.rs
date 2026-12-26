//! The statements of the invitation repository, the same on both databases. `lower` compares emails
//! as each database's unique index on `users` does (AC-01.3).

use super::read_time;
use super::team_sql::stored_role;
use crate::error::AppError;
use crate::features::invitations::invitation::TeamInvitation;

/// Selects a [`TeamInvitationRow`] for each invitation to a team that fits `$condition`. One whose
/// maker is not in the team any more has no row.
macro_rules! select_team_invitations_sql {
    ($condition:literal) => {
        concat!(
            "SELECT invitations.id, teams.id, teams.name, invitations.email, invitations.role, \
             invitations.expires_at, inviters.name, inviter_membership.role, inviters.suspended_at \
             FROM invitations JOIN teams ON teams.id = invitations.team_id \
             JOIN users AS inviters ON inviters.id = invitations.invited_by \
             JOIN team_members AS inviter_membership \
             ON inviter_membership.team_id = invitations.team_id \
             AND inviter_membership.user_id = invitations.invited_by WHERE ",
            $condition
        )
    };
}

/// Every invitation to the team `$1`.
pub(super) const SELECT_OF_TEAM: &str = select_team_invitations_sql!("invitations.team_id = $1");

/// The invitation with the token hash `$1`.
pub(super) const SELECT_BY_TOKEN_HASH: &str =
    select_team_invitations_sql!("invitations.token_hash = $1");

/// Deletes the team `$1`'s earlier invitation for the email `$2`.
pub(super) const DELETE_FOR_EMAIL: &str =
    "DELETE FROM invitations WHERE team_id = $1 AND lower(email) = lower($2)";

pub(super) const INSERT: &str = "INSERT INTO invitations \
     (id, token_hash, email, invited_by, expires_at, team_id, role) \
     VALUES ($1, $2, $3, $4, $5, $6, $7)";

/// Revokes the invitation `$2` of the team `$1`.
pub(super) const DELETE_OF_TEAM: &str = "DELETE FROM invitations WHERE team_id = $1 AND id = $2";

/// How many people have the id `$1` and the email `$2`: one or none.
pub(super) const COUNT_PERSON_WITH_EMAIL: &str =
    "SELECT COUNT(*) FROM users WHERE id = $1 AND lower(email) = lower($2)";

/// Uses the invitation `$1` up. Whoever deletes the row is the one who joins (TM-01.6).
pub(super) const DELETE_USED: &str = "DELETE FROM invitations WHERE id = $1";

/// Makes the person `$2` a member of the team `$1` with the role `$3`, unless they are one.
pub(super) const INSERT_MEMBER: &str = "INSERT INTO team_members (team_id, user_id, role) \
     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING";

/// An invitation's id, its team's id and name, its email, role and expiry, its maker's name and role
/// in the team, and when their account was suspended.
pub(super) type TeamInvitationRow = (
    String,
    String,
    String,
    String,
    String,
    String,
    String,
    String,
    Option<String>,
);

/// An invitation from its row.
pub(super) fn team_invitation(row: TeamInvitationRow) -> Result<TeamInvitation, AppError> {
    let (
        id,
        team_id,
        team_name,
        email,
        role,
        expires_at,
        inviter_name,
        inviter_role,
        inviter_suspended_at,
    ) = row;
    Ok(TeamInvitation {
        id,
        team_id,
        team_name,
        email,
        role: stored_role(&role)?,
        expires_at: read_time(&expires_at)?,
        inviter_name,
        inviter_role: stored_role(&inviter_role)?,
        is_inviter_suspended: inviter_suspended_at.is_some(),
    })
}
