//! The assistant's settings and the numbers of its use in PostgreSQL.

use async_trait::async_trait;
use time::Date;

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use crate::error::AppError;
use crate::features::assistant::failure::LastFailure;
use crate::features::assistant::provider::TokenUsage;
use crate::features::assistant::repository::{AssistantChangesReader, AssistantSettingsRepository};
use crate::features::assistant::settings::StoredAssistantSettings;
use crate::features::assistant::usage::{AssistantUsageRepository, UsageNumbers};
use crate::features::audit::event::{AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::infrastructure::db::assistant_sql::{
    self, AssistantSettingsRow, LastFailureRow, UsageRow,
};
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
            .bind(settings.own_keys_allowed)
            .bind(assistant_sql::addresses_json(&settings.own_key_addresses)?)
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

#[async_trait]
impl AssistantUsageRepository for PostgresDatabase {
    async fn count_message(
        &self,
        user_id: &str,
        day: Date,
        most: Option<u32>,
    ) -> Result<Option<u32>, AppError> {
        let count = sqlx::query_scalar::<_, i64>(assistant_sql::COUNT_MESSAGE)
            .bind(user_id)
            .bind(day.to_string())
            .bind(most.map(i64::from))
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?;
        count
            .map(u32::try_from)
            .transpose()
            .map_err(AppError::internal)
    }

    async fn count_of_day(&self, user_id: &str, day: Date) -> Result<u32, AppError> {
        let count = sqlx::query_scalar::<_, i64>(assistant_sql::SELECT_COUNT_OF_DAY)
            .bind(user_id)
            .bind(day.to_string())
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?;
        u32::try_from(count.unwrap_or_default()).map_err(AppError::internal)
    }

    async fn add_tokens(
        &self,
        user_id: &str,
        day: Date,
        tokens: TokenUsage,
    ) -> Result<(), AppError> {
        sqlx::query(assistant_sql::ADD_TOKENS)
            .bind(user_id)
            .bind(day.to_string())
            .bind(assistant_sql::stored_tokens(tokens.input_tokens))
            .bind(assistant_sql::stored_tokens(tokens.output_tokens))
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn numbers_since(&self, first_day: Date) -> Result<UsageNumbers, AppError> {
        let row = sqlx::query_as::<_, UsageRow>(assistant_sql::SELECT_NUMBERS)
            .bind(first_day.to_string())
            .fetch_one(&self.pool)
            .await
            .map_err(AppError::internal)?;
        assistant_sql::usage_numbers(row)
    }

    async fn delete_before(&self, first_day: Date) -> Result<u64, AppError> {
        let deleted = sqlx::query(assistant_sql::DELETE_OLD_USAGE)
            .bind(first_day.to_string())
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(deleted.rows_affected())
    }
}
