//! The body of a confirmation. It is not `Debug`, so the token never reaches a log line.

use serde::Deserialize;

/// The body of `PUT /api/account/email-confirmation`.
#[derive(Deserialize)]
pub struct ConfirmEmailRequest {
    /// The token of the link.
    #[serde(default)]
    pub token: String,
}
