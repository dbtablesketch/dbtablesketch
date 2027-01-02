//! The bodies of the accounts' endpoints.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use super::repository::{DeletionOutlook, ListedUser, OwnerlessTeam};
use super::user_page::UserPage;
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// An account in the list.
#[derive(Debug, Serialize)]
pub struct ListedUserBody {
    /// The person's id.
    pub id: String,
    /// The name.
    pub name: String,
    /// The email address.
    pub email: String,
    /// `admin` or `member`.
    pub role: String,
    /// Whether the account is suspended.
    pub suspended: bool,
    /// When the account was made.
    pub created_at: String,
    /// When the person last signed in, null when that was never stored.
    pub last_sign_in_at: Option<String>,
    /// The id of their photo for `GET /api/avatars/{avatar_id}`, `null` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

impl ListedUserBody {
    fn from_user(user: ListedUser) -> Result<Self, AppError> {
        Ok(Self {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            suspended: user.is_suspended,
            created_at: wire_time(user.created_at)?,
            last_sign_in_at: user.last_sign_in_at.map(wire_time).transpose()?,
            avatar_id: user.avatar_id,
        })
    }
}

/// The answer of the list.
#[derive(Debug, Serialize)]
pub struct UserPageBody {
    /// The accounts, by name.
    pub users: Vec<ListedUserBody>,
    /// What to send as `cursor` for the next page, null on the last one.
    pub next_cursor: Option<String>,
    /// The id of the last admin who is not suspended, null while there is another (SV-10.4).
    pub last_admin_id: Option<String>,
}

impl UserPageBody {
    /// The page as the API answers it.
    pub fn from_page(page: UserPage) -> Result<Self, AppError> {
        Ok(Self {
            users: page
                .users
                .into_iter()
                .map(ListedUserBody::from_user)
                .collect::<Result<_, _>>()?,
            next_cursor: page.next_cursor,
            last_admin_id: page.last_admin_id,
        })
    }
}

/// The body that gives an account a role.
#[derive(Debug, Deserialize)]
pub struct InstanceRoleRequest {
    /// `admin` or `member`.
    #[serde(default)]
    pub role: String,
}

/// The body that deletes an account (SV-10.5). A missing confirmation counts as empty.
#[derive(Debug, Deserialize)]
pub struct DeleteUserRequest {
    /// The email of the account, typed out.
    #[serde(default)]
    pub confirmation: String,
    /// The new owner's id by the id of the team, for each team that needs one.
    #[serde(default)]
    pub new_owners: BTreeMap<String, String>,
}

/// What deleting an account would do.
#[derive(Debug, Serialize)]
pub struct DeletionOutlookBody {
    /// How many personal diagrams go.
    pub personal_diagram_count: i64,
    /// How many teams go, since nobody else is in them. Their names are not told.
    pub deleted_team_count: usize,
    /// The teams that need a new owner, by name.
    pub ownerless_teams: Vec<OwnerlessTeamBody>,
}

/// A team that needs a new owner.
#[derive(Debug, Serialize)]
pub struct OwnerlessTeamBody {
    /// The team's id.
    pub id: String,
    /// The team's name.
    pub name: String,
    /// Everybody else in it, by name.
    pub members: Vec<OtherMemberBody>,
}

/// A member who can become the owner.
#[derive(Debug, Serialize)]
pub struct OtherMemberBody {
    /// The person's id.
    pub id: String,
    /// The person's name.
    pub name: String,
}

impl From<DeletionOutlook> for DeletionOutlookBody {
    fn from(outlook: DeletionOutlook) -> Self {
        let mut ownerless_teams = outlook.ownerless_teams;
        ownerless_teams.sort_by_cached_key(|team| (team.name.to_lowercase(), team.id.clone()));
        Self {
            personal_diagram_count: outlook.personal_diagram_count,
            deleted_team_count: outlook.deleted_team_count,
            ownerless_teams: ownerless_teams.into_iter().map(Into::into).collect(),
        }
    }
}

impl From<OwnerlessTeam> for OwnerlessTeamBody {
    fn from(team: OwnerlessTeam) -> Self {
        let mut members = team.other_members;
        members.sort_by_cached_key(|member| (member.name.to_lowercase(), member.id.clone()));
        Self {
            id: team.id,
            name: team.name,
            members: members
                .into_iter()
                .map(|member| OtherMemberBody {
                    id: member.id,
                    name: member.name,
                })
                .collect(),
        }
    }
}
