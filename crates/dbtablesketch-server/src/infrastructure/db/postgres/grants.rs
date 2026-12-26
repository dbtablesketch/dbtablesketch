//! Grants on diagrams in PostgreSQL.

use async_trait::async_trait;

use super::{PostgresDatabase, check_level_for_write};
use crate::error::AppError;
use crate::features::access::grants::repository::{GrantRepository, Grantee};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::infrastructure::db::grant_sql::grant_statements;

#[async_trait]
impl GrantRepository for PostgresDatabase {
    async fn set_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
        level: AccessLevel,
    ) -> Result<(), AppError> {
        // The team first, then the diagram: a removal of a member holds the team, so it is either
        // done, and the person is not found below, or waits and takes this grant along.
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        sqlx::query(
            "SELECT id FROM teams WHERE id = (SELECT team_id FROM diagrams WHERE id = $1) \
             FOR SHARE",
        )
        .bind(diagram_id)
        .execute(&mut *transaction)
        .await
        .map_err(AppError::internal)?;
        check_level_for_write(&mut transaction, level_check, diagram_id).await?;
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
