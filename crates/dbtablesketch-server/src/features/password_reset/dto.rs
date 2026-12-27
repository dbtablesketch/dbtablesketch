//! The bodies of the password reset. Neither is `Debug`, so an address, a token or a password never
//! reaches a log line.

use serde::Deserialize;

/// The body of `POST /api/auth/password-reset`.
#[derive(Deserialize)]
pub struct ResetLinkRequest {
    /// The address of the account.
    #[serde(default)]
    pub email: String,
}

/// The body of `PUT /api/auth/password-reset`.
#[derive(Deserialize)]
pub struct NewPasswordRequest {
    /// The token of the link.
    #[serde(default)]
    pub token: String,
    /// The new password.
    #[serde(default)]
    pub password: String,
}
