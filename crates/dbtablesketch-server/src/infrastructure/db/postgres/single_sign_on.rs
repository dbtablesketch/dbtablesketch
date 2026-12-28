//! The sign-ins at the provider and the connected identities in PostgreSQL.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::single_sign_on::repository::SingleSignOnRepository;
use crate::features::single_sign_on::sign_in_attempt::{
    MAX_ATTEMPTS, MAX_ATTEMPTS_OF_ADDRESS, SignInAtProvider,
};
use crate::infrastructure::db::{read_time, single_sign_on_sql, stored_time};

#[async_trait]
impl SingleSignOnRepository for PostgresDatabase {
    async fn store_attempt(
        &self,
        attempt: SignInAtProvider,
        now: OffsetDateTime,
    ) -> Result<(), AppError> {
        // Each statement for itself: two sign-ins that clean up at the same moment would else wait for
        // each other's rows, and none of them needs the others.
        sqlx::query(single_sign_on_sql::DELETE_EXPIRED_ATTEMPTS)
            .bind(stored_time(now)?)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        // One less than may stay, for the new one.
        sqlx::query(single_sign_on_sql::DELETE_OLDEST_ATTEMPTS_OF_ADDRESS)
            .bind(&attempt.client_address)
            .bind(MAX_ATTEMPTS_OF_ADDRESS - 1)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(single_sign_on_sql::DELETE_OLDEST_ATTEMPTS)
            .bind(MAX_ATTEMPTS - 1)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(single_sign_on_sql::INSERT_ATTEMPT)
            .bind(&attempt.state_hash)
            .bind(&attempt.browser_token_hash)
            .bind(&attempt.issuer)
            .bind(&attempt.nonce)
            .bind(&attempt.pkce_verifier)
            .bind(&attempt.next)
            .bind(&attempt.client_address)
            .bind(stored_time(attempt.expires_at)?)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn take_attempt(&self, state_hash: &str) -> Result<Option<SignInAtProvider>, AppError> {
        let row = sqlx::query_as::<
            _,
            (
                String,
                String,
                String,
                String,
                String,
                String,
                String,
                String,
            ),
        >(single_sign_on_sql::TAKE_ATTEMPT)
        .bind(state_hash)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        let Some((
            state_hash,
            browser_token_hash,
            issuer,
            nonce,
            pkce_verifier,
            next,
            client_address,
            expires_at,
        )) = row
        else {
            return Ok(None);
        };
        Ok(Some(SignInAtProvider {
            state_hash,
            browser_token_hash,
            issuer,
            nonce,
            pkce_verifier,
            next,
            client_address,
            expires_at: read_time(&expires_at)?,
        }))
    }

    async fn find_user_by_identity(
        &self,
        issuer: &str,
        subject: &str,
    ) -> Result<Option<User>, AppError> {
        let row = sqlx::query_as::<_, (String, String, String, String)>(
            single_sign_on_sql::SELECT_USER_BY_IDENTITY,
        )
        .bind(issuer)
        .bind(subject)
        .fetch_optional(&self.pool)
        .await
        .map_err(AppError::internal)?;
        Ok(row.map(|(id, name, email, role)| User {
            id,
            name,
            email,
            role,
        }))
    }
}
