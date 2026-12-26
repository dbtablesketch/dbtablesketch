//! The statements of the user group repository, the same on both databases.

use std::collections::HashMap;

use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::teams::groups::repository::UserGroupWithMembers;
use crate::features::teams::groups::user_group::UserGroup;

/// A [`UserGroupRow`] for each group of the team `$1`.
pub(super) const SELECT_GROUPS: &str =
    "SELECT id, name, default_level, is_everyone FROM user_groups WHERE team_id = $1";

/// A group's id and a person in it, for every group of the team `$1`. Everyone has no rows of its
/// own: its members are the team's.
pub(super) const SELECT_GROUP_MEMBERS: &str = "SELECT user_groups.id, user_group_members.user_id \
     FROM user_groups JOIN user_group_members ON user_group_members.group_id = user_groups.id \
     WHERE user_groups.team_id = $1 \
     UNION ALL SELECT user_groups.id, team_members.user_id \
     FROM user_groups JOIN team_members ON team_members.team_id = user_groups.team_id \
     WHERE user_groups.team_id = $1 AND user_groups.is_everyone";

pub(super) const INSERT_GROUP: &str = "INSERT INTO user_groups \
     (id, team_id, name, default_level, is_everyone) VALUES ($1, $2, $3, $4, FALSE)";

pub(super) const UPDATE_GROUP: &str =
    "UPDATE user_groups SET name = $1, default_level = $2 WHERE id = $3";

/// Everything of the group `$1`, in the order in which a write on a diagram locks the rows that give
/// a level, so neither waits for the other in a circle.
pub(super) const DELETE_GROUP: [&str; 3] = [
    "DELETE FROM diagram_group_grants WHERE group_id = $1",
    "DELETE FROM user_group_members WHERE group_id = $1",
    "DELETE FROM user_groups WHERE id = $1",
];

pub(super) const INSERT_GROUP_MEMBER: &str =
    "INSERT INTO user_group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING";

pub(super) const DELETE_GROUP_MEMBER: &str =
    "DELETE FROM user_group_members WHERE group_id = $1 AND user_id = $2";

/// A group's id, name, default level and whether it is Everyone.
pub(super) type UserGroupRow = (String, String, Option<String>, bool);

/// The groups from their rows.
pub(super) fn user_groups(rows: Vec<UserGroupRow>) -> Result<Vec<UserGroup>, AppError> {
    rows.into_iter()
        .map(|(id, name, default_level, is_everyone)| {
            let default_level = default_level
                .map(|level| {
                    AccessLevel::parse(&level)
                        .ok_or_else(|| AppError::internal("a stored level is one of the four"))
                })
                .transpose()?;
            Ok(UserGroup {
                id,
                name,
                default_level,
                is_everyone,
            })
        })
        .collect()
}

/// The groups with their members from the rows of [`SELECT_GROUPS`] and [`SELECT_GROUP_MEMBERS`].
pub(super) fn user_groups_with_members(
    group_rows: Vec<UserGroupRow>,
    member_rows: Vec<(String, String)>,
) -> Result<Vec<UserGroupWithMembers>, AppError> {
    let mut members_by_group: HashMap<String, Vec<String>> = HashMap::new();
    for (group_id, user_id) in member_rows {
        members_by_group.entry(group_id).or_default().push(user_id);
    }
    let groups = user_groups(group_rows)?;
    Ok(groups
        .into_iter()
        .map(|group| UserGroupWithMembers {
            member_user_ids: members_by_group.remove(&group.id).unwrap_or_default(),
            group,
        })
        .collect())
}
