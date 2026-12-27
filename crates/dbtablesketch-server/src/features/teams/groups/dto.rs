//! The user group endpoints' wire shapes.

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

use super::repository::ListedUserGroup;
use super::user_group::UserGroup;
use crate::features::access::level::AccessLevel;

/// The body of `POST /api/teams/{team_id}/groups` (TM-05.2). A missing name counts as empty, a
/// missing default level as none.
#[derive(Debug, Deserialize)]
pub struct CreateGroupRequest {
    /// The group's name.
    #[serde(default)]
    pub name: String,
    /// A level, or `null` for none; any JSON value is read, so a wrong one has its own error code.
    #[serde(default)]
    pub default_level: Value,
}

/// The body of `PATCH /api/teams/{team_id}/groups/{group_id}` (TM-05.1, TM-05.2). A missing field
/// is left as it is.
#[derive(Debug, Deserialize)]
pub struct ChangeGroupRequest {
    /// The group's new name.
    #[serde(default)]
    pub name: Option<String>,
    /// The new default level, `null` for none, which is not the same as a missing field.
    #[serde(default, deserialize_with = "present_value")]
    pub default_level: Option<Value>,
}

/// Reads a field that is there, `null` included, as `Some`.
fn present_value<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<Value>, D::Error> {
    Value::deserialize(deserializer).map(Some)
}

/// A user group, as the endpoints that make and change one answer it.
#[derive(Debug, Serialize)]
pub struct UserGroupBody {
    /// The group's id.
    pub id: String,
    /// The group's name.
    pub name: String,
    /// What the group gets on each new diagram of the team, `null` for nothing.
    pub default_level: Option<AccessLevel>,
    /// Whether it is the built-in group Everyone.
    pub is_everyone: bool,
}

impl From<UserGroup> for UserGroupBody {
    fn from(group: UserGroup) -> Self {
        Self {
            id: group.id,
            name: group.name,
            default_level: group.default_level,
            is_everyone: group.is_everyone,
        }
    }
}

/// A user group of the list, with who is in it and what it has access to.
#[derive(Debug, Serialize)]
pub struct ListedUserGroupBody {
    /// The group.
    #[serde(flatten)]
    pub group: UserGroupBody,
    /// The ids of the people in it, whom the team's members endpoint names.
    pub member_user_ids: Vec<String>,
    /// How many diagrams the group has access to, left out for a plain member (TM-05.6).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub diagram_count: Option<i64>,
}

impl From<ListedUserGroup> for ListedUserGroupBody {
    fn from(listed_group: ListedUserGroup) -> Self {
        Self {
            group: listed_group.group.into(),
            member_user_ids: listed_group.member_user_ids,
            diagram_count: listed_group.diagram_count,
        }
    }
}
