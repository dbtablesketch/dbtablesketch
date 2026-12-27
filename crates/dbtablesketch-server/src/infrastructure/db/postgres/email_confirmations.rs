//! The links to confirm an address in PostgreSQL.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::email_confirmation::repository::{
    EmailConfirmationRepository, NewEmailConfirmation,
};
use crate::infrastructure::db::email_confirmation_sql;
use crate::infrastructure::db::{read_time, stored_time};

#[async_trait]
impl EmailConfirmationRepository for PostgresDatabase {
    async fn is_email_confirmed(&self, user_id: &str) -> Result<bool, AppError> {
        let is_confirmed =
            sqlx::query_scalar::<_, bool>(email_confirmation_sql::SELECT_IS_CONFIRMED)
                .bind(user_id)
                .fetch_optional(&self.pool)
                .await
                .map_err(AppError::internal)?;
        Ok(is_confirmed.unwrap_or(false))
    }

    async fn store_confirmation(
        &self,
        new_confirmation: NewEmailConfirmation,
    ) -> Result<(), AppError> {
        sqlx::query(email_confirmation_sql::STORE_CONFIRMATION)
            .bind(&new_confirmation.user_id)
            .bind(&new_confirmation.token_hash)
            .bind(&new_confirmation.email)
            .bind(stored_time(new_confirmation.expires_at)?)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn use_confirmation(
        &self,
        user_id: &str,
        token_hash: &str,
        now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        // The person is locked before the link is deleted, as changing the address locks them, so that
        // the two never wait for each other in a circle.
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let expires_at = sqlx::query_scalar::<_, String>(
            email_confirmation_sql::SELECT_CONFIRMATION_LOCKING_USER,
        )
        .bind(token_hash)
        .bind(user_id)
        .fetch_optional(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        let Some(expires_at) = expires_at else {
            return Ok(false);
        };
        if now >= read_time(&expires_at)? {
            return Ok(false);
        }
        let deleted = sqlx::query(email_confirmation_sql::DELETE_USED_CONFIRMATION)
            .bind(token_hash)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if deleted.rows_affected() == 0 {
            return Ok(false);
        }
        sqlx::query(email_confirmation_sql::CONFIRM_EMAIL)
            .bind(stored_time(now)?)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }
}
