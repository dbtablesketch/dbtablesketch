//! The keys of requests to the API in PostgreSQL.

use async_trait::async_trait;
use sqlx::PgConnection;
use time::OffsetDateTime;

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::api::idempotency::{
    IdempotencyKeyRepository, KeyState, KeyedRequest, MadeByKey,
};
use crate::infrastructure::db::idempotency_key_sql::{self, KeyRow};
use crate::infrastructure::db::stored_time;

/// Gives the request's key what it made, as the last write of the transaction that stores that. A key
/// that is not the request's any more refuses it, so that no key ever makes two.
pub(super) async fn give_key_what_it_made(
    connection: &mut PgConnection,
    request: &KeyedRequest,
    made: &MadeByKey,
) -> Result<(), AppError> {
    let (statement, made_id) = match made {
        MadeByKey::Diagram(diagram_id) => (idempotency_key_sql::GIVE_KEY_ITS_DIAGRAM, diagram_id),
        MadeByKey::Proposal(proposal_id) => {
            (idempotency_key_sql::GIVE_KEY_ITS_PROPOSAL, proposal_id)
        }
    };
    let given = sqlx::query(statement)
        .bind(&request.token_id)
        .bind(&request.key)
        .bind(&request.body_hash)
        .bind(made_id)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    if given.rows_affected() == 0 {
        return Err(AppError::still_creating());
    }
    Ok(())
}

#[async_trait]
impl IdempotencyKeyRepository for PostgresDatabase {
    async fn take_idempotency_key(
        &self,
        request: &KeyedRequest,
        now: OffsetDateTime,
    ) -> Result<KeyState, AppError> {
        let created_at = stored_time(now)?;
        for _ in 0..idempotency_key_sql::TAKE_TRIES {
            let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
            let inserted = sqlx::query(idempotency_key_sql::INSERT_KEY)
                .bind(&request.token_id)
                .bind(&request.key)
                .bind(&request.body_hash)
                .bind(&created_at)
                .execute(&mut *transaction)
                .await
                .map_err(idempotency_key_sql::taking_error)?;
            if inserted.rows_affected() > 0 {
                transaction.commit().await.map_err(AppError::internal)?;
                return Ok(KeyState::Taken);
            }
            let Some(row) = sqlx::query_as::<_, KeyRow>(idempotency_key_sql::SELECT_KEY_LOCKING)
                .bind(&request.token_id)
                .bind(&request.key)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(AppError::internal)?
            else {
                continue;
            };
            let stored = idempotency_key_sql::stored_key(row)?;
            if let Some(state) = stored.state_for(&request.body_hash, now) {
                return Ok(state);
            }
            sqlx::query(idempotency_key_sql::TAKE_OLD_KEY)
                .bind(&request.token_id)
                .bind(&request.key)
                .bind(&request.body_hash)
                .bind(&created_at)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            transaction.commit().await.map_err(AppError::internal)?;
            return Ok(KeyState::Taken);
        }
        Ok(KeyState::Running)
    }

    async fn free_idempotency_key(&self, request: &KeyedRequest) -> Result<(), AppError> {
        sqlx::query(idempotency_key_sql::FREE_KEY)
            .bind(&request.token_id)
            .bind(&request.key)
            .bind(&request.body_hash)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn free_running_idempotency_keys(&self) -> Result<u64, AppError> {
        let freed = sqlx::query(idempotency_key_sql::FREE_RUNNING_KEYS)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(freed.rows_affected())
    }

    async fn delete_idempotency_keys_made_by(
        &self,
        made_by: OffsetDateTime,
    ) -> Result<u64, AppError> {
        let deleted = sqlx::query(idempotency_key_sql::DELETE_OLD_KEYS_UNLOCKED)
            .bind(stored_time(made_by)?)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(deleted.rows_affected())
    }
}
