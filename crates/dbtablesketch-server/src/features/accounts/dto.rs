//! The bodies the account endpoints take and answer.

use serde::{Deserialize, Serialize};

use super::repository::User;
use crate::features::auth::dto::UserResponse;

/// The answer of `GET` and `PATCH /api/account`: the signed-in user with what only they read.
#[derive(Debug, Serialize)]
pub struct AccountBody {
    /// The user.
    pub user: AccountResponse,
    /// Whether this server's API for programs is on (AP-10.8), so people learn why their tokens do not
    /// work. Only admins read the other instance settings.
    pub api_open: bool,
    /// The address people open the server at (`DBTABLESKETCH_PUBLIC_URL`), null when it is not set: the
    /// settings that connect an agent hold it (MC-05.3).
    pub public_url: Option<String>,
}

/// The signed-in user's own account.
#[derive(Debug, Serialize)]
pub struct AccountResponse {
    /// The fields every answer about a signed-in user has.
    #[serde(flatten)]
    pub user: UserResponse,
    /// What nobody else is told.
    #[serde(flatten)]
    pub facts: AccountFacts,
}

/// What only the person reads about their account.
#[derive(Debug, Serialize)]
pub struct AccountFacts {
    /// Whether the person showed that they read the mail of this address (AC-06.1).
    pub email_confirmed: bool,
    /// Whether the account has a password. Without one they sign in at the provider again where others
    /// enter it (TM-08.9).
    pub has_password: bool,
    /// Whether the account is connected to the provider in use (TM-08.6).
    pub provider_connected: bool,
    /// The names of the teams the person is in because of the provider, by name: disconnecting ends these
    /// memberships.
    pub teams_from_provider: Vec<String>,
}

impl AccountBody {
    /// The answer for this user.
    pub fn new(
        user: User,
        facts: AccountFacts,
        api_open: bool,
        public_url: Option<String>,
    ) -> Self {
        Self {
            api_open,
            public_url,
            user: AccountResponse {
                user: user.into(),
                facts,
            },
        }
    }
}

/// `PATCH /api/account`'s body (AC-01.5): a field left out keeps its stored value. Not `Debug`, so
/// the password never reaches a log line.
#[derive(Deserialize)]
pub struct UpdateAccountRequest {
    /// The new name.
    #[serde(default)]
    pub name: Option<String>,
    /// The new email address.
    #[serde(default)]
    pub email: Option<String>,
    /// The current password, needed only for a new email.
    #[serde(default)]
    pub current_password: Option<String>,
}

/// `POST /api/account/password`'s body (AC-01.6). A missing field counts as empty. Not `Debug`,
/// so neither password reaches a log line.
#[derive(Deserialize)]
pub struct ChangePasswordRequest {
    /// The current password.
    #[serde(default)]
    pub current_password: String,
    /// The new password.
    #[serde(default)]
    pub new_password: String,
}

/// `DELETE /api/account`'s body (AC-02.2). A missing field counts as empty. Not `Debug`, so the
/// password never reaches a log line.
#[derive(Deserialize)]
pub struct DeleteAccountRequest {
    /// The current password.
    #[serde(default)]
    pub password: String,
    /// The user's email typed out.
    #[serde(default)]
    pub confirmation: String,
}
