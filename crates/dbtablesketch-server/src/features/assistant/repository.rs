//! The port the assistant's settings are stored behind. They have a table of their own, since the
//! server writes the last failure into it while an admin edits.

use async_trait::async_trait;

use super::failure::LastFailure;
use super::settings::StoredAssistantSettings;
use crate::error::AppError;
use crate::features::audit::event::AuditSource;
use crate::features::instance::repository::SettingChange;

/// Compares the stored settings with what a save makes of them and answers every setting whose value
/// changes.
pub type AssistantChangesReader<'a> =
    dyn Fn(&StoredAssistantSettings) -> Vec<SettingChange> + Send + Sync + 'a;

/// Where the assistant's settings are stored.
#[async_trait]
pub trait AssistantSettingsRepository: Send + Sync {
    /// The stored settings, those of a new instance when nobody has saved any.
    async fn read_settings(&self) -> Result<StoredAssistantSettings, AppError>;

    /// Stores the settings and leaves the last failure as it is. In the same transaction `read_changes`
    /// gets the settings as they were, and each change it answers is in the instance's log.
    async fn save_settings(
        &self,
        settings: &StoredAssistantSettings,
        read_changes: &AssistantChangesReader<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// The last failure, `None` before the first.
    async fn read_last_failure(&self) -> Result<Option<LastFailure>, AppError>;

    /// Stores the failure in place of the last one and leaves the settings as they are, also those of a
    /// new instance, whose provider the environment may give.
    async fn store_last_failure(&self, last_failure: LastFailure) -> Result<(), AppError>;
}
