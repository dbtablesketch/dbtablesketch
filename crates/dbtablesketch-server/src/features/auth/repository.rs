//! The ports first-run setup and sessions read and write.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::audit::event::{AccountWay, AuditSource, SignInFailure};
use crate::features::single_sign_on::team_memberships::ProviderVisit;

/// Whether the instance has been set up: until the first user exists, page paths lead to
/// `/setup` (SV-01.8, SV-03.1).
#[async_trait]
pub trait SetupState: Send + Sync {
    /// Whether at least one user exists.
    async fn has_any_user(&self) -> Result<bool, AppError>;
}

/// How a session started, as the `sessions` table names it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SignedInWith {
    /// With a password, or by making an account.
    Password,
    /// At the organization's provider (TM-08).
    Provider,
}

impl SignedInWith {
    /// The value the table holds.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Password => "password",
            Self::Provider => "provider",
        }
    }

    /// The way behind a stored value, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Password, Self::Provider]
            .into_iter()
            .find(|way| way.as_str() == text)
    }

    /// The same way in the audit log.
    pub fn account_way(self) -> AccountWay {
        match self {
            Self::Password => AccountWay::Password,
            Self::Provider => AccountWay::Provider,
        }
    }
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
    /// How it starts.
    pub signed_in_with: SignedInWith,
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
    /// How it started. One from the provider is never renewed (TM-08.7).
    pub signed_in_with: SignedInWith,
    /// When its person last signed in at the provider again to show that it is still them (TM-08.9).
    pub signed_in_again_at: Option<OffsetDateTime>,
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

    /// The same for somebody the provider vouches for, whose memberships follow what it says in the same
    /// transaction, with an event for each change (TM-10). `false`, and nothing stored, when the identity is
    /// not this person's any more: they disconnected since it was looked up (TM-08.6).
    async fn create_provider_session(
        &self,
        new_session: NewSession,
        sign_in: Option<SignInAttempt<'_>>,
        visit: ProviderVisit<'_>,
    ) -> Result<bool, AppError>;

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
