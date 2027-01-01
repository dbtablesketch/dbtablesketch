//! The port people's own keys are stored behind.

use std::collections::HashMap;

use async_trait::async_trait;

use crate::error::AppError;
use crate::features::assistant::failure::LastFailure;
use crate::features::audit::event::AuditSource;

/// A person's key as it is stored. Not `Debug`: nothing needs to print the encrypted key.
#[derive(Clone, PartialEq, Eq)]
pub struct StoredOwnKey {
    /// The id of its provider, which the list may not have any more.
    pub provider_id: String,
    /// The provider's name when the key was saved, for the audit log.
    pub provider_name: String,
    /// The model.
    pub model: String,
    /// The key, encrypted for the account and the provider's kind and address.
    pub encrypted_key: String,
    /// Whether the person's questions go to the instance's provider although they have a key.
    pub uses_instance: bool,
}

/// Where people's own keys are stored. Every method is about one account, except the count.
#[async_trait]
pub trait OwnKeyRepository: Send + Sync {
    /// The person's key with its last failure, `None` without one.
    async fn find_own_key(
        &self,
        user_id: &str,
    ) -> Result<Option<(StoredOwnKey, Option<LastFailure>)>, AppError>;

    /// Stores the key in place of the one before, forgets the last failure, and writes the event in the
    /// same transaction; the same key again changes nothing. With `is_key_kept` the encrypted key is the
    /// one that was read, and the answer is `false` with nothing stored when it is not there any more, so
    /// that a save never brings back a key that was deleted in between.
    async fn save_own_key(
        &self,
        user_id: &str,
        own_key: &StoredOwnKey,
        is_key_kept: bool,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError>;

    /// Deletes the person's key and writes the event in the same transaction. Without a key it does
    /// nothing.
    async fn delete_own_key(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Stores the last failure of the person's key. Without a key it does nothing.
    async fn store_own_key_failure(
        &self,
        user_id: &str,
        last_failure: LastFailure,
    ) -> Result<(), AppError>;

    /// How many people have a key for each provider, by its id, and never who. A provider without one is
    /// left out.
    async fn count_people_by_provider(&self) -> Result<HashMap<String, u64>, AppError>;
}
