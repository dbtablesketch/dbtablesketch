//! The port the links to set a new password are stored behind.

use std::net::IpAddr;

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;

/// An account that may get a mail.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ResettableAccount {
    /// The user's id.
    pub user_id: String,
    /// The account's address as it is stored, where the mail goes.
    pub email: String,
    /// Whether it has a password. One without gets no link (AC-05.3).
    pub has_password: bool,
    /// Its role on the instance, which decides whether a password signs it in (TM-08.8).
    pub role: String,
}

/// A link to store. Only the token's hash, never the token (AC-05.4). Not `Debug`, so the hash stays
/// out of every log line.
pub struct NewPasswordReset {
    /// The user's id.
    pub user_id: String,
    /// The SHA-256 of the link's token, as lowercase hex.
    pub token_hash: String,
    /// The address the link goes to.
    pub email: String,
    /// When it stops working.
    pub expires_at: OffsetDateTime,
}

/// Where the links are stored. A link works until it expires, while its account is not suspended and
/// still has the address the link went to.
#[async_trait]
pub trait PasswordResetRepository: Send + Sync {
    /// The account with this address, compared as sign-in does; `None` without one and for a
    /// suspended one.
    async fn find_resettable_account(
        &self,
        email: &str,
    ) -> Result<Option<ResettableAccount>, AppError>;

    /// Stores a link in place of the person's earlier one.
    async fn store_reset(&self, new_reset: NewPasswordReset) -> Result<(), AppError>;

    /// The account of the link with this token hash, `None` when it does not work now.
    async fn find_account_of_reset(
        &self,
        token_hash: &str,
        now: OffsetDateTime,
    ) -> Result<Option<ResettableAccount>, AppError>;

    /// Uses the link up, stores the new password's hash, marks the address as confirmed, deletes
    /// every session of the person and writes the event with the client's address, all in one
    /// transaction. Answers the account's address, for the notice; `None` when the link does not work,
    /// and nothing changed then: of two requests at once, one finds it gone.
    async fn use_reset(
        &self,
        token_hash: &str,
        password_hash: &str,
        now: OffsetDateTime,
        client_address: IpAddr,
    ) -> Result<Option<String>, AppError>;
}
