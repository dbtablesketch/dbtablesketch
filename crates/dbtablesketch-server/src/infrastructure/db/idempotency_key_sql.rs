//! The statements of the keys of requests to the API, the same on both databases but for the locks.

use super::read_time;
use crate::error::AppError;
use crate::features::api::idempotency::{MadeByKey, StoredKey};

/// How often a key is looked at again when it was freed between the two statements that take it.
pub(super) const TAKE_TRIES: usize = 5;

/// Takes the key `$2` of the token `$1` for the body `$3` at the time `$4`, unless it is there.
pub(super) const INSERT_KEY: &str = "INSERT INTO api_idempotency_keys \
     (token_id, key, body_hash, created_at) VALUES ($1, $2, $3, $4) \
     ON CONFLICT (token_id, key) DO NOTHING";

/// The [`KeyRow`] of the key `$2` of the token `$1`.
pub(super) const SELECT_KEY: &str = "SELECT body_hash, diagram_id, proposal_id, created_at \
     FROM api_idempotency_keys WHERE token_id = $1 AND key = $2";

/// [`SELECT_KEY`] for PostgreSQL: of two requests that find a key too old, one alone takes it.
pub(super) const SELECT_KEY_LOCKING: &str = "SELECT body_hash, diagram_id, proposal_id, created_at \
     FROM api_idempotency_keys WHERE token_id = $1 AND key = $2 FOR UPDATE";

/// Takes the key as [`INSERT_KEY`] does when it is there and too old.
pub(super) const TAKE_OLD_KEY: &str = "UPDATE api_idempotency_keys \
     SET body_hash = $3, created_at = $4, diagram_id = NULL, proposal_id = NULL \
     WHERE token_id = $1 AND key = $2";

/// Gives the key `$2` of the token `$1`, still taken for the body `$3`, the diagram `$4`.
pub(super) const GIVE_KEY_ITS_DIAGRAM: &str = "UPDATE api_idempotency_keys SET diagram_id = $4 \
     WHERE token_id = $1 AND key = $2 AND body_hash = $3 \
     AND diagram_id IS NULL AND proposal_id IS NULL";

/// As [`GIVE_KEY_ITS_DIAGRAM`], with the proposal `$4`.
pub(super) const GIVE_KEY_ITS_PROPOSAL: &str = "UPDATE api_idempotency_keys SET proposal_id = $4 \
     WHERE token_id = $1 AND key = $2 AND body_hash = $3 \
     AND diagram_id IS NULL AND proposal_id IS NULL";

/// Frees the key `$2` of the token `$1`, taken for the body `$3`, when it has made nothing.
pub(super) const FREE_KEY: &str = "DELETE FROM api_idempotency_keys \
     WHERE token_id = $1 AND key = $2 AND body_hash = $3 \
     AND diagram_id IS NULL AND proposal_id IS NULL";

/// Frees every key that has made nothing.
pub(super) const FREE_RUNNING_KEYS: &str = "DELETE FROM api_idempotency_keys \
     WHERE diagram_id IS NULL AND proposal_id IS NULL";

/// Deletes the keys of the time `$1` and before.
pub(super) const DELETE_OLD_KEYS: &str = "DELETE FROM api_idempotency_keys WHERE created_at <= $1";

/// [`DELETE_OLD_KEYS`] for PostgreSQL. It leaves out the rows another request holds, so the two never
/// wait for each other in a circle; the next clean-up takes them.
pub(super) const DELETE_OLD_KEYS_UNLOCKED: &str = "DELETE FROM api_idempotency_keys \
     WHERE (token_id, key) IN (SELECT token_id, key FROM api_idempotency_keys \
     WHERE created_at <= $1 FOR UPDATE SKIP LOCKED)";

/// A key as [`SELECT_KEY`] reads it: `body_hash`, `diagram_id`, `proposal_id` and `created_at`.
pub(super) type KeyRow = (String, Option<String>, Option<String>, String);

pub(super) fn stored_key(
    (body_hash, diagram_id, proposal_id, created_at): KeyRow,
) -> Result<StoredKey, AppError> {
    Ok(StoredKey {
        body_hash,
        made: diagram_id
            .map(MadeByKey::Diagram)
            .or(proposal_id.map(MadeByKey::Proposal)),
        created_at: read_time(&created_at)?,
    })
}

/// A key cannot be stored for a token that was revoked since the request was let in.
pub(super) fn taking_error(error: sqlx::Error) -> AppError {
    let is_token_gone = error
        .as_database_error()
        .is_some_and(|database_error| database_error.is_foreign_key_violation());
    if is_token_gone {
        AppError::InvalidApiToken
    } else {
        AppError::internal(error)
    }
}
