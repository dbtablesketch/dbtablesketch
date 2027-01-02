//! The statements of single sign-on, the same on both databases.

use super::read_time;
use crate::error::AppError;
use crate::features::single_sign_on::sign_in_attempt::{AttemptPurpose, SignInAtProvider};

/// Deletes the attempts that are too late (`$1` is now).
pub(super) const DELETE_EXPIRED_ATTEMPTS: &str =
    "DELETE FROM sign_in_attempts WHERE expires_at <= $1";

/// Deletes the attempts of one client address (`$1`) but for its newest ones (`$2`).
pub(super) const DELETE_OLDEST_ATTEMPTS_OF_ADDRESS: &str = "DELETE FROM sign_in_attempts \
     WHERE client_address = $1 AND state_hash NOT IN (SELECT state_hash FROM sign_in_attempts \
     WHERE client_address = $1 ORDER BY expires_at DESC, state_hash LIMIT $2)";

/// Deletes all attempts but for the newest ones (`$1`).
pub(super) const DELETE_OLDEST_ATTEMPTS: &str = "DELETE FROM sign_in_attempts \
     WHERE state_hash NOT IN (SELECT state_hash FROM sign_in_attempts \
     ORDER BY expires_at DESC, state_hash LIMIT $1)";

/// Stores an attempt.
pub(super) const INSERT_ATTEMPT: &str = "INSERT INTO sign_in_attempts \
     (state_hash, browser_token_hash, issuer, nonce, pkce_verifier, next, client_address, expires_at, \
     invitation_token_hash, purpose, session_token_hash) \
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)";

/// Takes an attempt out by the hash of its state (`$1`).
pub(super) const TAKE_ATTEMPT: &str = "DELETE FROM sign_in_attempts WHERE state_hash = $1 \
     RETURNING state_hash, browser_token_hash, issuer, nonce, pkce_verifier, next, client_address, \
     expires_at, invitation_token_hash, purpose, session_token_hash";

/// An attempt as [`TAKE_ATTEMPT`] answers it.
#[derive(sqlx::FromRow)]
pub(super) struct AttemptRow {
    state_hash: String,
    browser_token_hash: String,
    issuer: String,
    nonce: String,
    pkce_verifier: String,
    next: String,
    client_address: String,
    expires_at: String,
    invitation_token_hash: Option<String>,
    purpose: String,
    session_token_hash: Option<String>,
}

impl AttemptRow {
    pub(super) fn into_attempt(self) -> Result<SignInAtProvider, AppError> {
        let purpose = AttemptPurpose::parse(&self.purpose, self.session_token_hash)
            .ok_or_else(|| AppError::internal("a stored attempt has a known purpose"))?;
        Ok(SignInAtProvider {
            state_hash: self.state_hash,
            browser_token_hash: self.browser_token_hash,
            issuer: self.issuer,
            nonce: self.nonce,
            pkce_verifier: self.pkce_verifier,
            next: self.next,
            purpose,
            invitation_token_hash: self.invitation_token_hash,
            client_address: self.client_address,
            expires_at: read_time(&self.expires_at)?,
        })
    }
}

/// Connects the identity with this issuer (`$1`) and subject (`$2`) to the person `$3` at the time
/// `$4`, unless it is connected.
pub(super) const INSERT_IDENTITY: &str = "INSERT INTO external_identities \
     (issuer, subject, user_id, connected_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING";

/// The person connected to the identity with this issuer (`$1`) and subject (`$2`).
pub(super) const SELECT_USER_BY_IDENTITY: &str = "SELECT users.id, users.name, users.email, \
     users.role, user_avatars.avatar_id \
     FROM external_identities JOIN users ON users.id = external_identities.user_id \
     LEFT JOIN user_avatars ON user_avatars.user_id = users.id \
     WHERE external_identities.issuer = $1 AND external_identities.subject = $2";

/// How many identities of the issuer `$2` the person `$1` has: one or none.
pub(super) const COUNT_IDENTITIES_OF_PERSON: &str =
    "SELECT COUNT(*) FROM external_identities WHERE user_id = $1 AND issuer = $2";

/// Locks the person `$1` until the transaction ends, as a new password and a suspension do, and answers
/// whether they have a password; no row when they are suspended or gone.
pub(super) const LOCK_PERSON: &str = "UPDATE users SET updated_at = updated_at \
     WHERE id = $1 AND suspended_at IS NULL RETURNING password_hash IS NOT NULL";

/// How many sessions of the person `$2` have the token hash `$1` and work at the time `$3`.
pub(super) const COUNT_WORKING_SESSION: &str = "SELECT COUNT(*) FROM sessions \
     WHERE token_hash = $1 AND user_id = $2 AND expires_at > $3";

/// Ends the connection of the person `$1` to the issuer `$2`.
pub(super) const DELETE_IDENTITY: &str =
    "DELETE FROM external_identities WHERE user_id = $1 AND issuer = $2";

/// Ends the sessions of the person `$1` that started at a provider, but the one with the token hash `$2`.
pub(super) const END_PROVIDER_SESSIONS: &str = "DELETE FROM sessions \
     WHERE user_id = $1 AND signed_in_with = 'provider' AND token_hash <> $2";

/// Stores the time `$1` as the last time the person `$3` signed in again in the session `$2`, if it works
/// at the time `$4` and they are connected to the issuer `$5` with the subject `$6`.
pub(super) const RECORD_SIGN_IN_AGAIN: &str = "UPDATE sessions SET signed_in_again_at = $1 \
     WHERE token_hash = $2 AND user_id = $3 AND expires_at > $4 AND EXISTS (\
     SELECT 1 FROM external_identities WHERE external_identities.user_id = sessions.user_id \
     AND issuer = $5 AND subject = $6)";

/// How many identities with the issuer `$2` and the subject `$3` the person `$1` has: one or none.
pub(super) const COUNT_IDENTITY_OF_PERSON: &str = "SELECT COUNT(*) FROM external_identities \
     WHERE user_id = $1 AND issuer = $2 AND subject = $3";

/// How many people who are not suspended have no identity of the issuer `$1`.
pub(super) const COUNT_PEOPLE_NOT_CONNECTED: &str = "SELECT COUNT(*) FROM users \
     WHERE suspended_at IS NULL AND NOT EXISTS (SELECT 1 FROM external_identities \
     WHERE external_identities.user_id = users.id AND external_identities.issuer = $1)";
