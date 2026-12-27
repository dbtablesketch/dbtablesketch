//! Grants on diagrams in SQLite.

use async_trait::async_trait;
use sqlx::{Sqlite, Transaction};

use super::SqliteDatabase;
use super::invitations::read_diagram_invitations;
use crate::error::AppError;
use crate::features::access::grants::access_list::StoredAccess;
use crate::features::access::grants::repository::{GrantRepository, Grantee, GranteeStanding};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::infrastructure::db::grant_sql::{
    self, AccessGroupRow, AccessPersonRow, grant_statements, grantee_standing, stored_access,
};
use crate::infrastructure::db::invitation_sql;

#[async_trait]
impl GrantRepository for SqliteDatabase {
    async fn read_access(&self, diagram_id: &str) -> Result<Option<StoredAccess>, AppError> {
        // One snapshot for every query, so a person and the groups they are in belong together.
        let mut transaction = self.readers.begin().await.map_err(AppError::internal)?;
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
        let invitations = read_diagram_invitations(&mut transaction, diagram_id).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        stored_access(
            team_id,
            person_rows,
            group_rows,
            group_member_rows,
            invitations,
        )
        .map(Some)
    }

    async fn set_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
        level: AccessLevel,
    ) -> Result<(), AppError> {
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        read_standing(&mut transaction, diagram_id, grantee)
            .await?
            .check_level(level)?;
        let (statements, grantee_id) = grant_statements(grantee);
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
        let standing = read_standing(&mut transaction, diagram_id, grantee).await?;
        delete_grant(&mut transaction, diagram_id, grantee, standing).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn leave(&self, user_id: &str, diagram_id: &str) -> Result<(), AppError> {
        let level_check = LevelCheck::new(user_id, AccessLevel::View);
        let mut transaction = self.begin_checked_write(level_check, diagram_id).await?;
        let guest = Grantee::User(user_id);
        let standing = read_standing(&mut transaction, diagram_id, guest).await?;
        standing.check_leaving()?;
        delete_grant(&mut transaction, diagram_id, guest, standing).await?;
        transaction.commit().await.map_err(AppError::internal)
    }
}

/// What the grantee is to the diagram, inside the transaction that changes their grant.
async fn read_standing(
    transaction: &mut Transaction<'static, Sqlite>,
    diagram_id: &str,
    grantee: Grantee<'_>,
) -> Result<GranteeStanding, AppError> {
    let (statements, grantee_id) = grant_statements(grantee);
    let standing = sqlx::query_scalar::<_, String>(statements.select_standing)
        .bind(diagram_id)
        .bind(grantee_id)
        .fetch_one(&mut **transaction)
        .await
        .map_err(AppError::internal)?;
    grantee_standing(&standing)
}

/// Deletes the grant of a grantee with this standing, and a guest's unused invitations with it.
async fn delete_grant(
    transaction: &mut Transaction<'static, Sqlite>,
    diagram_id: &str,
    grantee: Grantee<'_>,
    standing: GranteeStanding,
) -> Result<(), AppError> {
    let (statements, grantee_id) = grant_statements(grantee);
    sqlx::query(statements.delete)
        .bind(diagram_id)
        .bind(grantee_id)
        .execute(&mut **transaction)
        .await
        .map_err(AppError::internal)?;
    if standing == GranteeStanding::Guest {
        sqlx::query(invitation_sql::DELETE_OF_DIAGRAM_FOR_PERSON)
            .bind(diagram_id)
            .bind(grantee_id)
            .execute(&mut **transaction)
            .await
            .map_err(AppError::internal)?;
    }
    Ok(())
}
