//! API tokens in PostgreSQL.

use async_trait::async_trait;
use sqlx::PgConnection;
use time::OffsetDateTime;

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::api_tokens::repository::{
    ApiTokenRepository, FoundApiToken, NewApiToken, StoredApiToken, TeamApiToken,
    api_token_not_found,
};
use crate::features::teams::role::{RoleCheck, team_not_found};
use crate::infrastructure::db::api_token_sql::{
    self, ApiTokenRow, FoundApiTokenRow, TeamApiTokenRow,
};
use crate::infrastructure::db::stored_time;

/// Deletes every token of the person, inside the transaction of what ends them.
pub(super) async fn delete_api_tokens(
    connection: &mut PgConnection,
    user_id: &str,
) -> Result<(), AppError> {
    sqlx::query(api_token_sql::DELETE_TOKENS_OF_PERSON)
        .bind(user_id)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}

#[async_trait]
impl ApiTokenRepository for PostgresDatabase {
    async fn store_api_token(&self, new_token: NewApiToken) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        // The membership before the person, as deleting an account locks them.
        if let Some(team_id) = &new_token.team_id {
            sqlx::query_scalar::<_, String>(api_token_sql::SELECT_MEMBERSHIP_LOCKING)
                .bind(team_id)
                .bind(&new_token.user_id)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(AppError::internal)?
                .ok_or_else(team_not_found)?;
        }
        sqlx::query_scalar::<_, String>(api_token_sql::SELECT_ACTIVE_PERSON_LOCKING)
            .bind(&new_token.user_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?
            .ok_or(AppError::Unauthenticated)?;
        sqlx::query(api_token_sql::INSERT_TOKEN)
            .bind(&new_token.id)
            .bind(&new_token.token_hash)
            .bind(&new_token.last_characters)
            .bind(&new_token.name)
            .bind(&new_token.user_id)
            .bind(&new_token.team_id)
            .bind(new_token.scope.as_str())
            .bind(stored_time(new_token.created_at)?)
            .bind(stored_time(new_token.expires_at)?)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn find_api_token(&self, token_hash: &str) -> Result<Option<FoundApiToken>, AppError> {
        sqlx::query_as::<_, FoundApiTokenRow>(api_token_sql::SELECT_TOKEN)
            .bind(token_hash)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?
            .map(FoundApiTokenRow::into_token)
            .transpose()
    }

    async fn list_api_tokens_of_person(
        &self,
        user_id: &str,
    ) -> Result<Vec<StoredApiToken>, AppError> {
        sqlx::query_as::<_, ApiTokenRow>(api_token_sql::SELECT_TOKENS_OF_PERSON)
            .bind(user_id)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?
            .into_iter()
            .map(ApiTokenRow::into_token)
            .collect()
    }

    async fn list_api_tokens_of_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
    ) -> Result<Vec<TeamApiToken>, AppError> {
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let rows = sqlx::query_as::<_, TeamApiTokenRow>(api_token_sql::SELECT_TOKENS_OF_TEAM)
            .bind(team_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        rows.into_iter().map(TeamApiTokenRow::into_token).collect()
    }

    async fn revoke_own_api_token(
        &self,
        user_id: &str,
        token_id: &str,
    ) -> Result<StoredApiToken, AppError> {
        sqlx::query_as::<_, ApiTokenRow>(api_token_sql::DELETE_OWN_TOKEN)
            .bind(token_id)
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?
            .ok_or_else(api_token_not_found)?
            .into_token()
    }

    async fn revoke_api_token_of_team(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        token_id: &str,
    ) -> Result<StoredApiToken, AppError> {
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let revoked = sqlx::query_as::<_, ApiTokenRow>(api_token_sql::DELETE_TOKEN_OF_TEAM)
            .bind(token_id)
            .bind(team_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?
            .ok_or_else(api_token_not_found)?
            .into_token()?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(revoked)
    }

    async fn note_api_token_use(
        &self,
        token_id: &str,
        used_at: OffsetDateTime,
    ) -> Result<(), AppError> {
        sqlx::query(api_token_sql::NOTE_USE)
            .bind(stored_time(used_at)?)
            .bind(token_id)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(())
    }

    async fn delete_api_tokens_expired_by(
        &self,
        expired_by: OffsetDateTime,
    ) -> Result<u64, AppError> {
        let deleted = sqlx::query(api_token_sql::DELETE_EXPIRED_UNLOCKED)
            .bind(stored_time(expired_by)?)
            .execute(&self.pool)
            .await
            .map_err(AppError::internal)?;
        Ok(deleted.rows_affected())
    }
}
