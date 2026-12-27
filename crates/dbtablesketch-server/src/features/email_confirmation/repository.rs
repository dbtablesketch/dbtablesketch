//! The port the links to confirm an address are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;

/// A link to store. Only the token's hash, never the token (AC-06.1). Not `Debug`, so the hash stays
/// out of every log line.
pub struct NewEmailConfirmation {
    /// The user's id.
    pub user_id: String,
    /// The SHA-256 of the link's token, as lowercase hex.
    pub token_hash: String,
    /// The address the link goes to.
    pub email: String,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
}

/// Where the links and what they confirmed are stored. A link works until it expires, for its own
/// account, while that has the address the link went to.
#[async_trait]
pub trait EmailConfirmationRepository: Send + Sync {
    /// Whether the account's address is confirmed; `false` when no user has this id.
    async fn is_email_confirmed(&self, user_id: &str) -> Result<bool, AppError>;

    /// Stores a link in place of the person's earlier one.
    async fn store_confirmation(
        &self,
        new_confirmation: NewEmailConfirmation,
    ) -> Result<(), AppError>;

    /// Uses the link up and marks this person's address as confirmed, in one transaction. `false`
    /// when the link does not work for them, and nothing changed then: somebody else's link goes on
    /// working for its own account.
    async fn use_confirmation(
        &self,
        user_id: &str,
        token_hash: &str,
        now: OffsetDateTime,
    ) -> Result<bool, AppError>;
}
