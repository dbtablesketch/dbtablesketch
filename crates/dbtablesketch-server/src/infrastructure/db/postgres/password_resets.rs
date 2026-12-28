//! The links to set a new password in PostgreSQL.

use std::net::IpAddr;

use async_trait::async_trait;
use time::OffsetDateTime;

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use crate::error::AppError;
use crate::features::audit::event::{AccountWay, AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::password_reset::repository::{
    NewPasswordReset, PasswordResetRepository, ResettableAccount,
};
use crate::infrastructure::db::password_reset_sql::{
    self, AccountOfResetRow, ResetRow, ResettableAccountRow, resettable_account,
};
use crate::infrastructure::db::{read_time, stored_time};

#[async_trait]
impl PasswordResetRepository for PostgresDatabase {
    async fn find_resettable_account(
        &self,
        email: &str,
    ) -> Result<Option<ResettableAccount>, AppError> {
        let row = sqlx::query_as::<_, ResettableAccountRow>(
            password_reset_sql::SELECT_RESETTABLE_ACCOUNT,
        )
        .bind(email.trim())
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(row.map(resettable_account))
    }

    async fn store_reset(&self, new_reset: NewPasswordReset) -> Result<(), AppError> {
        sqlx::query(password_reset_sql::STORE_RESET)
            .bind(&new_reset.user_id)
            .bind(&new_reset.token_hash)
            .bind(&new_reset.email)
            .bind(stored_time(new_reset.expires_at)?)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn find_account_of_reset(
        &self,
        token_hash: &str,
        now: OffsetDateTime,
    ) -> Result<Option<ResettableAccount>, AppError> {
        let row =
            sqlx::query_as::<_, AccountOfResetRow>(password_reset_sql::SELECT_ACCOUNT_OF_RESET)
                .bind(token_hash)
                .fetch_optional(&self.pool)
                .await
                .map_err(AppError::internal)?;
        let Some((user_id, email, has_password, role, expires_at)) = row else {
            return Ok(None);
        };
        let is_in_time = now < read_time(&expires_at)?;
        let account = resettable_account((user_id, email, has_password, role));
        Ok(is_in_time.then_some(account))
    }

    async fn use_reset(
        &self,
        token_hash: &str,
        password_hash: &str,
        now: OffsetDateTime,
        client_address: IpAddr,
    ) -> Result<Option<String>, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let found = sqlx::query_as::<_, ResetRow>(password_reset_sql::SELECT_RESET)
            .bind(token_hash)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let Some((found_user_id, _, _)) = found else {
            return Ok(None);
        };
        // The sessions before the person, as deleting an account locks them, so that the two never
        // wait for each other in a circle.
        sqlx::query(password_reset_sql::DELETE_SESSIONS)
            .bind(&found_user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // The person again, now locked: they can have been suspended or got another address.
        let row = sqlx::query_as::<_, ResetRow>(password_reset_sql::SELECT_RESET_LOCKING_USER)
            .bind(token_hash)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let Some((user_id, email, expires_at)) = row else {
            return Ok(None);
        };
        if now >= read_time(&expires_at)? {
            return Ok(None);
        }
        let deleted = sqlx::query(password_reset_sql::DELETE_USED_RESET)
            .bind(token_hash)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if deleted.rows_affected() == 0 {
            return Ok(None);
        }
        sqlx::query(password_reset_sql::SET_PASSWORD_AND_CONFIRM_EMAIL)
            .bind(password_hash)
            .bind(stored_time(now)?)
            .bind(&user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // Once more, for a session that started before the person was locked.
        sqlx::query(password_reset_sql::DELETE_SESSIONS)
            .bind(&user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // Whoever has the link reads the account's mail, so they count as the person.
        let source = AuditSource::by_user(&user_id, now).from_address(client_address);
        let details = AuditDetails::way(AccountWay::Mail);
        let event = AuditEvent::of_instance(AuditKind::PasswordReset, &user_id, details);
        insert_audit_event(&mut transaction, source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(Some(email))
    }
}
