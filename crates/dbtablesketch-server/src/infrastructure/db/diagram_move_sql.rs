//! The statements that move a diagram to another place, the same on both databases: only how the
//! places are locked differs.

use super::highest_level;
use super::team_sql::stored_role;
use crate::error::AppError;
use crate::features::diagrams::place::MoverStanding;
use crate::features::sharing::repository::Visibility;

/// The [`MoverStandingRow`] of the person `$2` who moves the diagram `$1` to the team `$3`, which is
/// `NULL` for their own diagrams.
pub(super) const SELECT_MOVER_STANDING: &str = "SELECT diagrams.owner_user_id, diagrams.team_id, \
     membership.role, target_membership.role, diagrams.visibility FROM diagrams \
     LEFT JOIN team_members AS membership \
     ON membership.team_id = diagrams.team_id AND membership.user_id = $2 \
     LEFT JOIN team_members AS target_membership \
     ON target_membership.team_id = $3 AND target_membership.user_id = $2 \
     WHERE diagrams.id = $1";

/// What the diagram `$1` loses with its place (DM-06.5): whoever had access by a grant, a guest too,
/// the links that would give it, and the tokens of private embeds. The order is the one in which a
/// write on a diagram locks the rows that give a level. Its folder goes with [`UPDATE_PLACE`].
///
/// What stays hangs on the diagram's id: its document, batches, versions, discussions, thumbnail and
/// share image, and the favorites, which are each person's own and show nothing to whoever lost
/// access. A new table that names a diagram is one or the other: `tests/diagram_moves.rs` lists both.
pub(super) const DELETE_ACCESS: [&str; 4] = [
    "DELETE FROM diagram_user_grants WHERE diagram_id = $1",
    "DELETE FROM diagram_group_grants WHERE diagram_id = $1",
    "DELETE FROM invitations WHERE diagram_id = $1",
    "DELETE FROM embed_tokens WHERE diagram_id = $1",
];

/// Puts the diagram `$1` into the team `$2` or among the diagrams of the person `$3`, one of them
/// `NULL`. It is no save, so the revision and `updated_at` stay.
pub(super) const UPDATE_PLACE: &str =
    "UPDATE diagrams SET team_id = $2, owner_user_id = $3, folder_id = NULL WHERE id = $1";

/// How many people beside `$2` have a level on the diagram `$1` and would have none in the team `$3`,
/// or among the diagrams of `$2` when that is `NULL`. First every source of a level that
/// `diagram_levels_sql` knows, then what a diagram that comes into the team gives: a role, and the
/// default level of a group.
pub(super) const COUNT_LOSING_ACCESS: &str = "SELECT COUNT(*) FROM (\
     SELECT owner_user_id AS user_id FROM diagrams \
     WHERE id = $1 AND owner_user_id IS NOT NULL \
     UNION SELECT team_members.user_id FROM diagrams \
     JOIN team_members ON team_members.team_id = diagrams.team_id \
     WHERE diagrams.id = $1 AND team_members.role IN ('owner', 'admin') \
     UNION SELECT user_id FROM diagram_user_grants WHERE diagram_id = $1 \
     UNION SELECT user_group_members.user_id FROM diagram_group_grants \
     JOIN user_group_members ON user_group_members.group_id = diagram_group_grants.group_id \
     WHERE diagram_group_grants.diagram_id = $1 \
     UNION SELECT team_members.user_id FROM diagram_group_grants \
     JOIN user_groups ON user_groups.id = diagram_group_grants.group_id \
     JOIN team_members ON team_members.team_id = user_groups.team_id \
     WHERE diagram_group_grants.diagram_id = $1 AND user_groups.is_everyone \
     EXCEPT SELECT user_id FROM team_members \
     WHERE team_id = $3 AND role IN ('owner', 'admin') \
     EXCEPT SELECT user_group_members.user_id FROM user_groups \
     JOIN user_group_members ON user_group_members.group_id = user_groups.id \
     WHERE user_groups.team_id = $3 AND user_groups.default_level IS NOT NULL \
     EXCEPT SELECT team_members.user_id FROM user_groups \
     JOIN team_members ON team_members.team_id = user_groups.team_id \
     WHERE user_groups.team_id = $3 AND user_groups.is_everyone \
     AND user_groups.default_level IS NOT NULL\
     ) AS people WHERE user_id <> $2";

/// How many discussions the diagram `$1` has, open and resolved. `diagrams.discussion_count` counts
/// their events instead.
pub(super) const COUNT_THREADS: &str =
    "SELECT COUNT(*) FROM discussion_threads WHERE diagram_id = $1";

/// The owner and the team of a diagram, the person's roles in that team and in the target team, and
/// the diagram's visibility.
pub(super) type MoverStandingRow = (
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    String,
);

/// What decides the move, from the row and the levels the person has, and whether the diagram is
/// public.
pub(super) fn mover_standing(
    (owner_user_id, team_id, role, target_role, visibility): MoverStandingRow,
    levels: Vec<String>,
) -> Result<(MoverStanding, bool), AppError> {
    let visibility = Visibility::parse(&visibility)
        .ok_or_else(|| AppError::internal("a stored visibility is private or public"))?;
    let standing = MoverStanding {
        level: highest_level(levels)?,
        owner_user_id,
        team_id,
        role: role.as_deref().map(stored_role).transpose()?,
        target_role: target_role.as_deref().map(stored_role).transpose()?,
    };
    Ok((standing, visibility == Visibility::Public))
}

/// The team and the owner of a diagram the person moves to this place: exactly one of the two.
pub(super) fn target_columns<'a>(
    user_id: &'a str,
    target_team_id: Option<&'a str>,
) -> (Option<&'a str>, Option<&'a str>) {
    match target_team_id {
        Some(team_id) => (Some(team_id), None),
        None => (None, Some(user_id)),
    }
}
