//! The statements of people's own AI keys, the same on both databases.

use std::collections::HashMap;

use super::assistant_sql::{LastFailureRow, last_failure};
use crate::error::AppError;
use crate::features::assistant::failure::LastFailure;
use crate::features::assistant::own_keys::repository::StoredOwnKey;
use crate::features::audit::kind::AuditKind;

/// The [`OwnKeyRow`] of the person `$1`.
pub(super) const SELECT_OWN_KEY: &str = "SELECT provider, provider_name, model, encrypted_key, \
     uses_instance, last_failure_at, last_failure_status, last_failure_code \
     FROM assistant_own_keys WHERE user_id = $1";

/// Stores the key of the person `$1` and forgets the last failure, which was of the one before.
pub(super) const STORE_OWN_KEY: &str = "INSERT INTO assistant_own_keys \
     (user_id, provider, provider_name, model, encrypted_key, uses_instance) \
     VALUES ($1, $2, $3, $4, $5, $6) \
     ON CONFLICT (user_id) DO UPDATE SET provider = excluded.provider, \
     provider_name = excluded.provider_name, model = excluded.model, \
     encrypted_key = excluded.encrypted_key, uses_instance = excluded.uses_instance, \
     last_failure_at = NULL, last_failure_status = NULL, last_failure_code = NULL";

/// Deletes the key of the person `$1` and answers the name of its provider.
pub(super) const DELETE_OWN_KEY: &str =
    "DELETE FROM assistant_own_keys WHERE user_id = $1 RETURNING provider_name";

/// Stores the time, the status and the code of a failure of the person `$1`.
pub(super) const STORE_OWN_KEY_FAILURE: &str = "UPDATE assistant_own_keys SET \
     last_failure_at = $2, last_failure_status = $3, last_failure_code = $4 WHERE user_id = $1";

/// The id of each provider with the number of its people.
pub(super) const COUNT_PEOPLE_BY_PROVIDER: &str =
    "SELECT provider, COUNT(*) FROM assistant_own_keys GROUP BY provider";

/// The key and its last failure as both adapters select them.
pub(super) type OwnKeyRow = (
    String,
    String,
    String,
    String,
    bool,
    Option<String>,
    Option<i64>,
    Option<String>,
);

/// The key from its row.
pub(super) fn stored_own_key(
    row: OwnKeyRow,
) -> Result<(StoredOwnKey, Option<LastFailure>), AppError> {
    let (provider_id, provider_name, model, encrypted_key, uses_instance, at, status, code) = row;
    let failure_row: Option<LastFailureRow> = at.zip(code).map(|(at, code)| (at, status, code));
    let own_key = StoredOwnKey {
        provider_id,
        provider_name,
        model,
        encrypted_key,
        uses_instance,
    };
    Ok((own_key, failure_row.map(last_failure).transpose()?))
}

/// What a save does to the key that is stored now.
pub(super) enum OwnKeySave {
    /// The key that should be kept is not there any more.
    KeyIsGone,
    /// It is stored like this already.
    NoChange,
    /// It is stored, with an event of this kind.
    Store(AuditKind),
}

impl OwnKeySave {
    pub(super) fn over(
        stored: Option<&StoredOwnKey>,
        own_key: &StoredOwnKey,
        is_key_kept: bool,
    ) -> Self {
        let is_same_key =
            stored.is_some_and(|stored| stored.encrypted_key == own_key.encrypted_key);
        if is_key_kept && !is_same_key {
            return Self::KeyIsGone;
        }
        match stored {
            None => Self::Store(AuditKind::AccountAiKeySet),
            Some(stored) if stored == own_key => Self::NoChange,
            Some(_) => Self::Store(AuditKind::AccountAiKeyChanged),
        }
    }
}

/// The counts from their rows.
pub(super) fn people_by_provider(
    rows: Vec<(String, i64)>,
) -> Result<HashMap<String, u64>, AppError> {
    rows.into_iter()
        .map(|(provider_id, count)| {
            let count = u64::try_from(count).map_err(AppError::internal)?;
            Ok((provider_id, count))
        })
        .collect()
}
