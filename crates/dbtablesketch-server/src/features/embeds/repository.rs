//! The port the tokens of private embeds are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::sharing::repository::SharedDiagram;

/// A token to store. Only its hash, never the token (SH-05.4). Not `Debug`, so the hashes stay out
/// of every log line.
pub struct NewEmbedToken {
    /// The SHA-256 of the token, as lowercase hex.
    pub token_hash: String,
    /// The one diagram it reads.
    pub diagram_id: String,
    /// The hash of the session it comes from and ends with.
    pub session_token_hash: String,
    /// When it is made.
    pub created_at: OffsetDateTime,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
}

/// What reading a diagram with a token found.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum EmbeddedDiagramOutcome {
    /// The diagram as it is now.
    Opened(SharedDiagram),
    /// No such token, or it or its session has ended, or the person is suspended.
    TokenNotWorking,
    /// The token works, but it is another diagram's, or the person has no level on it any more.
    NoAccess,
}

/// Where the tokens of private embeds are stored.
#[async_trait]
pub trait EmbedTokenRepository: Send + Sync {
    /// Stores the token for the person of `level_check`, whose level is judged in the same
    /// transaction: a refusal is the error of [`LevelCheck::judge`]. The transaction also deletes
    /// every expired token, and the session's oldest ones for this diagram beyond `kept_count`, the
    /// new one counted. `Unauthenticated` when the session has ended meanwhile.
    async fn store_token(
        &self,
        level_check: LevelCheck<'_>,
        new_token: NewEmbedToken,
        kept_count: i64,
    ) -> Result<(), AppError>;

    /// The diagram as the token with this hash reads it at `now`, its document with every confirmed
    /// batch in it. The token, its session, the person's level and the diagram are read from one
    /// snapshot, so nothing changes in between. `diagram_id` is the one the request names.
    async fn read_embedded_diagram(
        &self,
        token_hash: &str,
        diagram_id: &str,
        now: OffsetDateTime,
    ) -> Result<EmbeddedDiagramOutcome, AppError>;
}
