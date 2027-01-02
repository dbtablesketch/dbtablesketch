//! The grant endpoints' wire shapes.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::access_list::{AccessList, GroupAccess, LevelSource, PersonAccess};
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::invitations::dto::PendingInvitationBody;

/// The body of a `PUT` of a grant (TM-04.1).
#[derive(Debug, Deserialize)]
pub struct GrantRequest {
    /// `view`, `comment`, `edit` or `admin`; any JSON value is read, so a wrong one has its own
    /// error code.
    #[serde(default)]
    pub level: Value,
}

/// A person's direct grant on a diagram.
#[derive(Debug, Serialize)]
pub struct UserGrantBody {
    /// The person's id.
    pub user_id: String,
    /// The level the grant gives, which another source can exceed.
    pub level: AccessLevel,
}

/// A user group's grant on a diagram.
#[derive(Debug, Serialize)]
pub struct GroupGrantBody {
    /// The group's id.
    pub group_id: String,
    /// The level the grant gives each member of the group.
    pub level: AccessLevel,
}

/// Who has access to a diagram (TM-04.3).
#[derive(Debug, Serialize)]
pub struct AccessListBody {
    /// The team the diagram is in, whose members and groups can be given access; `null` for a
    /// personal diagram.
    pub team_id: Option<String>,
    /// Those whose level no grant changes: the owner of a personal diagram, or the team's owners
    /// and admins.
    pub managers: Vec<PersonAccessBody>,
    /// Everybody else with a direct grant, members of the team and guests.
    pub people: Vec<PersonAccessBody>,
    /// The user groups with a grant.
    pub groups: Vec<GroupAccessBody>,
    /// The pending invitations, without their links.
    pub invitations: Vec<PendingInvitationBody>,
}

/// One person in the list.
#[derive(Debug, Serialize)]
pub struct PersonAccessBody {
    /// The person's id.
    pub user_id: String,
    /// The person's name.
    pub name: String,
    /// The person's email address.
    pub email: String,
    /// Whether the person is not in the diagram's team, so can only view or comment.
    pub is_guest: bool,
    /// The level of the person's direct grant, `null` without one.
    pub granted_level: Option<AccessLevel>,
    /// The level the person really has.
    pub level: AccessLevel,
    /// Where that level comes from.
    pub source: LevelSource,
    /// The id of their photo for `GET /api/avatars/{avatar_id}`, `null` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

/// One user group in the list.
#[derive(Debug, Serialize)]
pub struct GroupAccessBody {
    /// The group's id.
    pub group_id: String,
    /// The group's name.
    pub name: String,
    /// Whether it is the built-in group that always holds the whole team.
    pub is_everyone: bool,
    /// The level the grant gives each member of the group.
    pub level: AccessLevel,
}

impl TryFrom<AccessList> for AccessListBody {
    type Error = AppError;

    fn try_from(access_list: AccessList) -> Result<Self, AppError> {
        let invitations = access_list
            .invitations
            .into_iter()
            .map(PendingInvitationBody::from_invitation)
            .collect::<Result<_, AppError>>()?;
        Ok(Self {
            team_id: access_list.team_id,
            managers: access_list.managers.into_iter().map(Into::into).collect(),
            people: access_list.people.into_iter().map(Into::into).collect(),
            groups: access_list.groups.into_iter().map(Into::into).collect(),
            invitations,
        })
    }
}

impl From<PersonAccess> for PersonAccessBody {
    fn from(person: PersonAccess) -> Self {
        Self {
            user_id: person.user_id,
            name: person.name,
            email: person.email,
            is_guest: person.is_guest,
            granted_level: person.granted_level,
            level: person.level,
            source: person.source,
            avatar_id: person.avatar_id,
        }
    }
}

impl From<GroupAccess> for GroupAccessBody {
    fn from(group: GroupAccess) -> Self {
        Self {
            group_id: group.group_id,
            name: group.name,
            is_everyone: group.is_everyone,
            level: group.level,
        }
    }
}
