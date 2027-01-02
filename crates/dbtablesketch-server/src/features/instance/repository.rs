//! The port the instance settings are stored behind (decision D2): one row per key, its value as
//! JSON text.

use async_trait::async_trait;

use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditSource};

/// A setting that got another value, for the audit log.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SettingChange {
    /// The setting's key, `sign_up_open` or `email.host` for example.
    pub key: String,
    /// Its values, or nothing for one the log may not show.
    pub details: AuditDetails,
}

/// Compares the stored rows, as [`InstanceSettingsRepository::read_all`] answers them, with what a
/// save makes of them and answers every setting whose value changes.
pub type SettingChangesReader<'a> =
    dyn Fn(&[(String, String)]) -> Vec<SettingChange> + Send + Sync + 'a;

/// Where the instance settings are stored.
#[async_trait]
pub trait InstanceSettingsRepository: Send + Sync {
    /// Every stored row as its key and its value's JSON text, ordered by key. A key with no row
    /// has never been saved.
    async fn read_all(&self) -> Result<Vec<(String, String)>, AppError>;

    /// Stores every key with its value's JSON text in one transaction, replacing a stored value,
    /// so either every value is saved or none is. In it `read_changes` gets the rows as they were, and
    /// each change it answers is in the instance's log.
    async fn save(
        &self,
        values: Vec<(String, String)>,
        read_changes: &SettingChangesReader<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;
}
