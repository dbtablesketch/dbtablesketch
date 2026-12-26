//! Grants on diagrams in SQLite.

use async_trait::async_trait;

use super::SqliteDatabase;
use crate::error::AppError;
use crate::features::access::grants::repository::{GrantRepository, Grantee};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::infrastructure::db::grant_sql::grant_statements;

#[async_trait]
impl GrantRepository for SqliteDatabase {
    async fn set_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
        level: AccessLevel,
    ) -> Result<(), AppError> {
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let (statements, grantee_id) = grant_statements(grantee);
        let count_in_team = sqlx::query_scalar::<_, i64>(statements.count_in_team)
            .bind(diagram_id)
            .bind(grantee_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if count_in_team == 0 {
            return Err(AppError::NotInTeam);
        }
        sqlx::query(statements.upsert)
            .bind(diagram_id)
            .bind(grantee_id)
            .bind(level.as_str())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn remove_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let (statements, grantee_id) = grant_statements(grantee);
        sqlx::query(statements.delete)
            .bind(diagram_id)
            .bind(grantee_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }
}
