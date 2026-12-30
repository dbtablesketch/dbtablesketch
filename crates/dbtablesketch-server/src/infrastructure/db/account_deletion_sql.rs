//! The statements that delete an account with what belongs to it, the same on both databases (what
//! ends with a membership is `team_sql::END_MEMBERSHIP`, and a team goes by
//! `team_sql::DELETE_TEAM`).

use crate::error::AppError;
use crate::features::teams::account_deletion::TeamOfPerson;
use crate::features::users::repository::OtherMember;

use super::team_sql::stored_role;

/// A [`TeamOfPersonRow`] for each team of the person `$1`.
pub(super) const SELECT_TEAMS_OF_PERSON: &str = "SELECT teams.id, teams.name, own_membership.role, \
     (SELECT COUNT(*) FROM team_members WHERE team_members.team_id = teams.id), \
     (SELECT COUNT(*) FROM team_members WHERE team_members.team_id = teams.id \
     AND team_members.role = 'owner') \
     FROM teams JOIN team_members AS own_membership ON own_membership.team_id = teams.id \
     WHERE own_membership.user_id = $1";

/// A [`GuestGrantRow`] for each diagram of a team the person `$1` is a guest on: a grant without a
/// membership in the team.
pub(super) const SELECT_GUEST_GRANTS: &str = "SELECT diagrams.id, diagrams.team_id, \
     diagram_user_grants.level FROM diagram_user_grants \
     JOIN diagrams ON diagrams.id = diagram_user_grants.diagram_id \
     WHERE diagram_user_grants.user_id = $1 AND diagrams.team_id IS NOT NULL \
     AND NOT EXISTS (SELECT 1 FROM team_members \
     WHERE team_members.team_id = diagrams.team_id AND team_members.user_id = $1) \
     ORDER BY diagrams.id";

/// How many diagrams the person `$1` has outside every team.
pub(super) const COUNT_PERSONAL_DIAGRAMS: &str =
    "SELECT COUNT(*) FROM diagrams WHERE owner_user_id = $1";

/// The id and name of everybody in the team `$1` but the person `$2`.
pub(super) const SELECT_OTHER_MEMBERS: &str = "SELECT users.id, users.name FROM team_members \
     JOIN users ON users.id = team_members.user_id \
     WHERE team_members.team_id = $1 AND team_members.user_id <> $2";

pub(super) const SELECT_EMAIL: &str = "SELECT email FROM users WHERE id = $1";

/// Everything of the person `$1` outside their teams, in the order in which a write on a diagram
/// locks its rows. Their diagrams go; one they made in a team stays, without a creator. The
/// diagrams' versions, batches, discussions, proposals, favorites, thumbnails, share images, grants
/// and invitations go by `ON DELETE CASCADE`.
pub(super) const DELETE_OWN_ROWS: [&str; 4] = [
    "DELETE FROM diagrams WHERE owner_user_id = $1",
    "UPDATE diagrams SET creator_user_id = NULL WHERE creator_user_id = $1",
    "DELETE FROM diagram_user_grants WHERE user_id = $1",
    "DELETE FROM sessions WHERE user_id = $1",
];

/// Takes the id of the person `$1` out of the messages that mention them, which say then that the
/// account is deleted. It is no change of the message, so nothing else of it moves.
pub(super) const FORGET_MENTIONS: &str = "UPDATE discussion_messages \
     SET text = REPLACE(text, '@{' || CAST($1 AS TEXT) || '}', '@{deleted}') \
     WHERE id IN (SELECT message_id FROM discussion_mentions WHERE user_id = $1)";

/// Deletes the person `$1`. The rest goes by `ON DELETE CASCADE`: their favorites on other diagrams
/// and discussions' read marks, what mentions them, and the invitations they made. Their versions,
/// batches, threads, messages and proposals on other diagrams stay without a person, by `ON DELETE SET NULL`.
pub(super) const DELETE_USER: &str = "DELETE FROM users WHERE id = $1";

/// A diagram's id, its team's id and the guest's level.
pub(super) type GuestGrantRow = (String, String, String);

/// A team's id and name, the person's role in it, and how many members and owners it has.
pub(super) type TeamOfPersonRow = (String, String, String, i64, i64);

pub(super) fn team_of_person(
    (id, name, role, member_count, owner_count): TeamOfPersonRow,
) -> Result<TeamOfPerson, AppError> {
    Ok(TeamOfPerson {
        id,
        name,
        role: stored_role(&role)?,
        member_count,
        owner_count,
    })
}

/// The members of the rows of [`SELECT_OTHER_MEMBERS`].
pub(super) fn other_members(rows: Vec<(String, String)>) -> Vec<OtherMember> {
    rows.into_iter()
        .map(|(id, name)| OtherMember { id, name })
        .collect()
}
