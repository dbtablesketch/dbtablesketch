//! The assistant's settings in PostgreSQL.

use async_trait::async_trait;

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use crate::error::AppError;
use crate::features::assistant::failure::LastFailure;
use crate::features::assistant::repository::{AssistantChangesReader, AssistantSettingsRepository};
use crate::features::assistant::settings::StoredAssistantSettings;
use crate::features::audit::event::{AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::infrastructure::db::assistant_sql::{self, AssistantSettingsRow, LastFailureRow};
use crate::infrastructure::db::stored_time;

#[async_trait]
impl AssistantSettingsRepository for PostgresDatabase {
    async fn read_settings(&self) -> Result<StoredAssistantSettings, AppError> {
        let row = sqlx::query_as::<_, AssistantSettingsRow>(assistant_sql::SELECT_SETTINGS)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?;
        assistant_sql::stored_settings(row)
    }

    async fn save_settings(
        &self,
        settings: &StoredAssistantSettings,
        read_changes: &AssistantChangesReader<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // Of two saves at once the second reads what the first one stored.
        sqlx::query("LOCK TABLE assistant_settings IN SHARE ROW EXCLUSIVE MODE")
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let row = sqlx::query_as::<_, AssistantSettingsRow>(assistant_sql::SELECT_SETTINGS)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        for change in read_changes(&assistant_sql::stored_settings(row)?) {
            let event =
                AuditEvent::of_instance(AuditKind::SettingChanged, &change.key, change.details);
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        let reasoning_effort =
            (!settings.reasoning_effort.is_empty()).then_some(&settings.reasoning_effort);
        sqlx::query(assistant_sql::STORE_SETTINGS)
            .bind(settings.is_on)
            .bind(settings.server.kind.name())
            .bind(&settings.server.address)
            .bind(&settings.model)
            .bind(&settings.encrypted_key)
            .bind(i64::from(settings.max_answer_tokens))
            .bind(reasoning_effort)
            .bind(settings.messages_per_day.map(i64::from))
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn read_last_failure(&self) -> Result<Option<LastFailure>, AppError> {
        let row = sqlx::query_as::<_, LastFailureRow>(assistant_sql::SELECT_LAST_FAILURE)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?;
        row.map(assistant_sql::last_failure).transpose()
    }

    async fn store_last_failure(&self, last_failure: LastFailure) -> Result<(), AppError> {
        let new_instance = StoredAssistantSettings::default();
        sqlx::query(assistant_sql::STORE_LAST_FAILURE)
            .bind(stored_time(last_failure.at)?)
            .bind(last_failure.status.map(i64::from))
            .bind(last_failure.failure.code())
            .bind(new_instance.server.kind.name())
            .bind(i64::from(new_instance.max_answer_tokens))
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }
}
