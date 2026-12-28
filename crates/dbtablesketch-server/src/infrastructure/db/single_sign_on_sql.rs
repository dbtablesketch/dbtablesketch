//! The statements of single sign-on, the same on both databases.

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
     (state_hash, browser_token_hash, issuer, nonce, pkce_verifier, next, client_address, expires_at) \
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)";

/// Takes an attempt out by the hash of its state (`$1`).
pub(super) const TAKE_ATTEMPT: &str = "DELETE FROM sign_in_attempts WHERE state_hash = $1 \
     RETURNING state_hash, browser_token_hash, issuer, nonce, pkce_verifier, next, client_address, \
     expires_at";

/// The person connected to the identity with this issuer (`$1`) and subject (`$2`).
pub(super) const SELECT_USER_BY_IDENTITY: &str = "SELECT users.id, users.name, users.email, \
     users.role FROM external_identities JOIN users ON users.id = external_identities.user_id \
     WHERE external_identities.issuer = $1 AND external_identities.subject = $2";
