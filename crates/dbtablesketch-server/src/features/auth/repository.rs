//! The ports first-run setup and sessions read and write.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::audit::event::{AccountWay, AuditSource, SignInFailure};

/// Whether the instance has been set up: until the first user exists, page paths lead to
/// `/setup` (SV-01.8, SV-03.1).
#[async_trait]
pub trait SetupState: Send + Sync {
    /// Whether at least one user exists.
    async fn has_any_user(&self) -> Result<bool, AppError>;
}

/// A session to store. Only the token's hash, never the token (SV-04.5).
pub struct NewSession {
    /// The SHA-256 of the cookie's token, as lowercase hex.
    pub token_hash: String,
    /// The signed-in user's id.
    pub user_id: String,
    /// When the session started; also its first `last_used_at`.
    pub created_at: OffsetDateTime,
    /// When the session stops working unless it is renewed.
    pub expires_at: OffsetDateTime,
}

/// A stored session with its user.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredSession {
    /// The signed-in user.
    pub user: User,
    /// When the session was last renewed (SV-04.8).
    pub last_used_at: OffsetDateTime,
    /// When the session stops working unless it is renewed.
    pub expires_at: OffsetDateTime,
}

/// A sign-in for the audit log, done or failed (SV-12.2).
#[derive(Clone, Copy, Debug)]
pub struct SignInAttempt<'a> {
    /// Who, when and from where.
    pub audit_source: AuditSource<'a>,
    /// The way of signing in.
    pub way: AccountWay,
}

/// Where sessions are stored, each found by its token's hash.
#[async_trait]
pub trait SessionRepository: Send + Sync {
    /// Stores a new session, with the event of the sign-in that starts it in the same transaction
    /// (SV-12.4). A session that starts with a new account has none, since making the account has
    /// its own. It is the person's last sign-in from then on (SV-10.1). A suspended account gets no
    /// session: 403 `account_suspended` (SV-10.3), judged in the same transaction.
    async fn create_session(
        &self,
        new_session: NewSession,
        sign_in: Option<SignInAttempt<'_>>,
    ) -> Result<(), AppError>;

    /// Stores the event of a failed sign-in to this person's account (SV-12.2).
    async fn record_failed_sign_in(
        &self,
        user_id: &str,
        sign_in: SignInAttempt<'_>,
        failure: SignInFailure,
    ) -> Result<(), AppError>;

    /// The session with this token hash and its user, expired or not.
    async fn find_session(&self, token_hash: &str) -> Result<Option<StoredSession>, AppError>;

    /// Moves the session's last use and expiry on (SV-04.8).
    async fn renew_session(
        &self,
        token_hash: &str,
        last_used_at: OffsetDateTime,
        expires_at: OffsetDateTime,
    ) -> Result<(), AppError>;

    /// Deletes one session; a session that is already gone is no error.
    async fn delete_session(&self, token_hash: &str) -> Result<(), AppError>;

    /// Deletes every session of the user, who signs out everywhere (SV-04.9), with its event.
    async fn delete_user_sessions(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;
}
