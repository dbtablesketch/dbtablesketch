//! The bodies the auth endpoints take and answer.

use serde::{Deserialize, Serialize};

use crate::features::accounts::repository::User;
use crate::features::assistant::dto::ShownProviderBody;
use crate::features::single_sign_on::sign_out::ProviderSignOut;

/// `POST /api/setup`'s body. A missing field counts as empty, so it gets its field error. Not
/// `Debug`, so the password never reaches a log line.
#[derive(Deserialize)]
pub struct SetupRequest {
    /// The admin's name.
    #[serde(default)]
    pub name: String,
    /// The admin's email address.
    #[serde(default)]
    pub email: String,
    /// The admin's password.
    #[serde(default)]
    pub password: String,
    /// The server's setup token, when it has one (SV-03.6).
    #[serde(default)]
    pub setup_token: Option<String>,
}

/// `GET /api/setup`'s answer before the first user exists: whether the setup page asks for the
/// setup token (SV-03.6). Never the token.
#[derive(Debug, Serialize)]
pub struct SetupStatusBody {
    /// Whether the server has a setup token.
    pub token_required: bool,
}

/// `POST /api/auth/sign-in`'s body. A missing field counts as empty, so it gets its field
/// error. Not `Debug`, so the password never reaches a log line.
#[derive(Deserialize)]
pub struct SignInRequest {
    /// The email address.
    #[serde(default)]
    pub email: String,
    /// The password.
    #[serde(default)]
    pub password: String,
}

/// `POST /api/auth/sign-up`'s body (AC-01.2). A missing field counts as empty, so it gets its
/// field error. Not `Debug`, so the password never reaches a log line.
#[derive(Deserialize)]
pub struct SignUpRequest {
    /// The name.
    #[serde(default)]
    pub name: String,
    /// The email address.
    #[serde(default)]
    pub email: String,
    /// The password.
    #[serde(default)]
    pub password: String,
}

/// `POST /api/auth/sign-out`'s answer after a session from the provider (TM-08.9).
#[derive(Debug, Serialize)]
pub struct SignedOutBody {
    /// Where the person can sign out of the provider too.
    pub provider_sign_out: ProviderSignOut,
}

/// A user as the API shows it: never the password or its hash.
#[derive(Debug, Serialize)]
pub struct UserResponse {
    /// A UUID v7.
    pub id: String,
    /// The name.
    pub name: String,
    /// The email address.
    pub email: String,
    /// `admin` or `member`.
    pub role: String,
    /// The id of their photo for `GET /api/avatars/{avatar_id}`, `null` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

impl From<User> for UserResponse {
    fn from(user: User) -> Self {
        Self {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            avatar_id: user.avatar_id,
        }
    }
}

/// The answer of every endpoint that names a user: setup's 201 (the admin just created),
/// sign-up's 201 (the member just created) and sign-in's 200 (the signed-in user).
#[derive(Debug, Serialize)]
pub struct UserBody {
    /// The user.
    pub user: UserResponse,
}

impl From<User> for UserBody {
    fn from(user: User) -> Self {
        Self { user: user.into() }
    }
}

/// `GET /api/auth/session`'s 200 answer.
#[derive(Debug, Serialize)]
pub struct SessionBody {
    /// The signed-in user.
    pub user: UserResponse,
    /// Where this person's questions to the assistant go now (AI-01.4, AI-01.6). Left out while it is
    /// off, so that nothing says that there is one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assistant: Option<ShownProviderBody>,
    /// Whether the person could ask with a key of their own and does not: there is no assistant for them
    /// (AI-13.6), or it asks with the instance's key (AI-13.4). Left out otherwise.
    #[serde(skip_serializing_if = "is_false")]
    pub can_use_own_ai_key: bool,
}

/// Serde asks for a reference here.
fn is_false(value: &bool) -> bool {
    !*value
}
