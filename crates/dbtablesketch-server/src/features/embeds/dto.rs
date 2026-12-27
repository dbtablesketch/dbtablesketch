//! The wire shapes of private embeds.

use serde::Serialize;

use super::service::IssuedEmbedToken;
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// `POST /api/diagrams/{diagram_id}/embed-tokens`'s 201 answer (SH-05.4). Not `Debug`, so the token
/// never reaches a log line by accident.
#[derive(Serialize)]
pub struct EmbedTokenBody {
    /// The token, for `Authorization: Bearer`.
    pub token: String,
    /// When it stops working, as RFC 3339 text.
    pub expires_at: String,
}

impl EmbedTokenBody {
    /// The answer for a token just made.
    pub fn from_issued(issued: IssuedEmbedToken) -> Result<Self, AppError> {
        Ok(Self {
            token: issued.token.as_str().to_owned(),
            expires_at: wire_time(issued.expires_at)?,
        })
    }
}
