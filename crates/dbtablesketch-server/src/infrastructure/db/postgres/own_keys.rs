//! People's own AI keys in PostgreSQL.

use std::collections::HashMap;

use async_trait::async_trait;

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use crate::error::AppError;
use crate::features::assistant::failure::LastFailure;
use crate::features::assistant::own_keys::repository::{OwnKeyRepository, StoredOwnKey};
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::infrastructure::db::own_key_sql::{self, OwnKeyRow, OwnKeySave};
use crate::infrastructure::db::stored_time;

#[async_trait]
impl OwnKeyRepository for PostgresDatabase {
    async fn find_own_key(
        &self,
        user_id: &str,
    ) -> Result<Option<(StoredOwnKey, Option<LastFailure>)>, AppError> {
        let row = sqlx::query_as::<_, OwnKeyRow>(own_key_sql::SELECT_OWN_KEY)
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?;
        row.map(own_key_sql::stored_own_key).transpose()
    }

    async fn save_own_key(
        &self,
        user_id: &str,
        own_key: &StoredOwnKey,
        is_key_kept: bool,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // Of two saves at once the second reads what the first one stored.
        sqlx::query("LOCK TABLE assistant_own_keys IN SHARE ROW EXCLUSIVE MODE")
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let row = sqlx::query_as::<_, OwnKeyRow>(own_key_sql::SELECT_OWN_KEY)
            .bind(user_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let stored = row.map(own_key_sql::stored_own_key).transpose()?;
        let stored = stored.as_ref().map(|(stored, _)| stored);
        let kind = match OwnKeySave::over(stored, own_key, is_key_kept) {
            OwnKeySave::KeyIsGone => return Ok(false),
            OwnKeySave::NoChange => return Ok(true),
            OwnKeySave::Store(kind) => kind,
        };
        sqlx::query(own_key_sql::STORE_OWN_KEY)
            .bind(user_id)
            .bind(&own_key.provider_id)
            .bind(&own_key.provider_name)
            .bind(&own_key.model)
            .bind(&own_key.encrypted_key)
            .bind(own_key.uses_instance)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let details = AuditDetails::ai_provider(&own_key.provider_name);
        let event = AuditEvent::of_instance(kind, user_id, details);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }

    async fn delete_own_key(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let provider_name = sqlx::query_scalar::<_, String>(own_key_sql::DELETE_OWN_KEY)
            .bind(user_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if let Some(provider_name) = provider_name {
            let details = AuditDetails::ai_provider(&provider_name);
            let event = AuditEvent::of_instance(AuditKind::AccountAiKeyDeleted, user_id, details);
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn store_own_key_failure(
        &self,
        user_id: &str,
        last_failure: LastFailure,
    ) -> Result<(), AppError> {
        sqlx::query(own_key_sql::STORE_OWN_KEY_FAILURE)
            .bind(user_id)
            .bind(stored_time(last_failure.at)?)
            .bind(last_failure.status.map(i64::from))
            .bind(last_failure.failure.code())
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn count_people_by_provider(&self) -> Result<HashMap<String, u64>, AppError> {
        let rows = sqlx::query_as::<_, (String, i64)>(own_key_sql::COUNT_PEOPLE_BY_PROVIDER)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        own_key_sql::people_by_provider(rows)
    }
}
