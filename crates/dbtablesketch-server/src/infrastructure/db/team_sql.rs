//! The statements of the team repository, the same on both databases: only how a transaction starts
//! and how the team is locked differ.

use crate::error::AppError;
use crate::features::teams::repository::{Team, TeamMember};
use crate::features::teams::role::{DecidingMember, TeamRole};

pub(super) const INSERT_TEAM: &str = "INSERT INTO teams (id, name) VALUES ($1, $2)";

pub(super) const INSERT_OWNER: &str =
    "INSERT INTO team_members (team_id, user_id, role) VALUES ($1, $2, 'owner')";

/// The group Everyone gives edit on new diagrams (decision D24).
pub(super) const INSERT_EVERYONE_GROUP: &str = "INSERT INTO user_groups \
     (id, team_id, name, default_level, is_everyone) VALUES ($1, $2, 'Everyone', 'edit', TRUE)";

/// A [`TeamRow`] for each team of the person `$1`.
pub(super) const SELECT_TEAMS: &str = "SELECT teams.id, teams.name, team_members.role FROM teams \
     JOIN team_members ON team_members.team_id = teams.id WHERE team_members.user_id = $1";

/// The [`TeamRow`] of the team `$2` when the person `$1` is in it.
pub(super) const SELECT_TEAM: &str = "SELECT teams.id, teams.name, team_members.role FROM teams \
     JOIN team_members ON team_members.team_id = teams.id \
     WHERE team_members.user_id = $1 AND teams.id = $2";

pub(super) const SELECT_ROLE: &str =
    "SELECT role FROM team_members WHERE team_id = $1 AND user_id = $2";

pub(super) const UPDATE_TEAM_NAME: &str = "UPDATE teams SET name = $1 WHERE id = $2";

/// A [`TeamMemberRow`] for each member of the team `$1`.
pub(super) const SELECT_MEMBERS: &str = "SELECT users.id, users.name, users.email, \
     team_members.role, team_members.is_from_provider, user_avatars.avatar_id \
     FROM team_members JOIN users ON users.id = team_members.user_id \
     LEFT JOIN user_avatars ON user_avatars.user_id = users.id \
     WHERE team_members.team_id = $1";

/// The [`TeamMemberRow`] of the person `$2` in the team `$1`.
pub(super) const SELECT_MEMBER: &str = "SELECT users.id, users.name, users.email, \
     team_members.role, team_members.is_from_provider, user_avatars.avatar_id \
     FROM team_members JOIN users ON users.id = team_members.user_id \
     LEFT JOIN user_avatars ON user_avatars.user_id = users.id \
     WHERE team_members.team_id = $1 AND team_members.user_id = $2";

/// The [`DecidingMemberRow`]s that decide a change of a member: the person asking (`$2`), the member (`$3`)
/// and every owner of the team `$1`.
pub(super) const SELECT_DECIDING_MEMBERS: &str = "SELECT user_id, role, is_from_provider FROM team_members \
     WHERE team_id = $1 AND (user_id = $2 OR user_id = $3 OR role = 'owner')";

/// Gives the member `$3` of the team `$2` the role `$1` by hand: the provider changes it no more
/// (TM-10.4).
pub(super) const UPDATE_ROLE: &str = "UPDATE team_members SET role = $1, is_from_provider = FALSE \
     WHERE team_id = $2 AND user_id = $3";

/// What ends with the membership of the person `$2` in the team `$1` (TM-01.7), the unused
/// invitations to the team and its diagrams for their own email too, so a link they kept is no way
/// back in. No foreign key ties
/// these to `team_members`, as one does the person's API tokens for the team, which go with the row.
/// The order is the one in which a write on a diagram locks the rows that
/// give a level, so neither waits for the other in a circle.
pub(super) const END_MEMBERSHIP: [&str; 5] = [
    "DELETE FROM diagram_user_grants WHERE user_id = $2 \
     AND diagram_id IN (SELECT id FROM diagrams WHERE team_id = $1)",
    "DELETE FROM user_group_members WHERE user_id = $2 \
     AND group_id IN (SELECT id FROM user_groups WHERE team_id = $1)",
    "DELETE FROM team_members WHERE team_id = $1 AND user_id = $2",
    "DELETE FROM invitations WHERE invited_by = $2 \
     AND (team_id = $1 OR diagram_id IN (SELECT id FROM diagrams WHERE team_id = $1))",
    "DELETE FROM invitations \
     WHERE (team_id = $1 OR diagram_id IN (SELECT id FROM diagrams WHERE team_id = $1)) \
     AND lower(email) = (SELECT lower(email) FROM users WHERE id = $2)",
];

pub(super) const SELECT_TEAM_NAME: &str = "SELECT name FROM teams WHERE id = $1";

/// Deletes the team `$1` (TM-01.8), its diagrams first, as a write on a diagram locks the diagram
/// before the rows that give a level. The rest goes by `ON DELETE CASCADE`: what is stored beside
/// each diagram, and the team's folders, groups, members and invitations.
pub(super) const DELETE_TEAM: [&str; 2] = [
    "DELETE FROM diagrams WHERE team_id = $1",
    "DELETE FROM teams WHERE id = $1",
];

/// A team's id, its name and the role of the person asking.
pub(super) type TeamRow = (String, String, String);

/// A member's user id, name, email, role, whether they are from the provider and the id of their photo.
pub(super) type TeamMemberRow = (String, String, String, String, bool, Option<String>);

/// A member's user id, role and whether they are from the provider.
pub(super) type DecidingMemberRow = (String, String, bool);

/// A team from its row.
pub(super) fn team((id, name, role): TeamRow) -> Result<Team, AppError> {
    Ok(Team {
        id,
        name,
        role: stored_role(&role)?,
    })
}

/// A member from their row.
pub(super) fn team_member(
    (user_id, name, email, role, is_from_provider, avatar_id): TeamMemberRow,
) -> Result<TeamMember, AppError> {
    Ok(TeamMember {
        user_id,
        name,
        email,
        role: stored_role(&role)?,
        is_from_provider,
        avatar_id,
    })
}

/// The rows of [`SELECT_DECIDING_MEMBERS`] with their roles read.
pub(super) fn deciding_members(
    rows: Vec<DecidingMemberRow>,
) -> Result<Vec<DecidingMember>, AppError> {
    rows.into_iter()
        .map(|(user_id, role, is_from_provider)| {
            Ok(DecidingMember {
                user_id,
                role: stored_role(&role)?,
                is_from_provider,
            })
        })
        .collect()
}

/// A role read back from its column.
pub(super) fn stored_role(role: &str) -> Result<TeamRole, AppError> {
    TeamRole::parse(role).ok_or_else(|| AppError::internal("a stored role is one of the three"))
}
