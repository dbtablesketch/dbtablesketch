//! Grants on diagrams in PostgreSQL.

use async_trait::async_trait;

use super::{PostgresDatabase, check_level_for_write};
use crate::error::AppError;
use crate::features::access::grants::access_list::StoredAccess;
use crate::features::access::grants::repository::{GrantRepository, Grantee};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::infrastructure::db::grant_sql::{
    self, AccessGroupRow, AccessPersonRow, grant_statements, grantee_standing, stored_access,
};

#[async_trait]
impl GrantRepository for PostgresDatabase {
    async fn read_access(&self, diagram_id: &str) -> Result<Option<StoredAccess>, AppError> {
        // One snapshot for every query, so a person and the groups they are in belong together.
        let mut transaction = self
            .pool
            .begin_with("BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            .await
            .map_err(AppError::internal)?;
        let team_id = sqlx::query_scalar::<_, Option<String>>(grant_sql::SELECT_DIAGRAM_TEAM)
            .bind(diagram_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let Some(team_id) = team_id else {
            return Ok(None);
        };
        let person_rows = sqlx::query_as::<_, AccessPersonRow>(grant_sql::SELECT_ACCESS_PEOPLE)
            .bind(diagram_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let group_rows = sqlx::query_as::<_, AccessGroupRow>(grant_sql::SELECT_ACCESS_GROUPS)
            .bind(diagram_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let group_member_rows =
            sqlx::query_as::<_, (String, String)>(grant_sql::SELECT_ACCESS_GROUP_MEMBERS)
                .bind(diagram_id)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        stored_access(team_id, person_rows, group_rows, group_member_rows).map(Some)
    }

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
        let standing = sqlx::query_scalar::<_, String>(statements.select_standing)
            .bind(diagram_id)
            .bind(grantee_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        grantee_standing(&standing)?.check_level(level)?;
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
