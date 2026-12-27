//! The bodies of the accounts' endpoints.

use serde::{Deserialize, Serialize};

use super::repository::ListedUser;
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
