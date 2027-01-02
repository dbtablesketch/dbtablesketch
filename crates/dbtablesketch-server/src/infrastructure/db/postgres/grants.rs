//! Grants on diagrams in PostgreSQL.

use async_trait::async_trait;
use sqlx::{Postgres, Transaction};

use super::PostgresDatabase;
use super::audit_events::insert_diagram_event;
use super::invitations::read_diagram_invitations;
use crate::error::AppError;
use crate::features::access::grants::access_list::StoredAccess;
use crate::features::access::grants::repository::{GrantRepository, Grantee, GranteeStanding};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::audit::event::{AuditDetails, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::infrastructure::db::grant_sql::{
    self, AccessGroupRow, AccessPersonRow, grant_statements, grantee_standing, stored_access,
    stored_level,
};
use crate::infrastructure::db::invitation_sql;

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
        audit_source: AuditSource<'_>,
    ) -> Result<Option<AccessLevel>, AppError> {
        // This holds the team first: a removal of a member holds it too, so it is either done, and
        // the person is not found below, or waits and takes this grant along.
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        read_standing(&mut transaction, diagram_id, grantee)
            .await?
            .check_level(level)?;
        let old_level = read_granted_level(&mut transaction, diagram_id, grantee).await?;
        let (statements, grantee_id) = grant_statements(grantee);
        sqlx::query(statements.upsert)
            .bind(diagram_id)
            .bind(grantee_id)
            .bind(level.as_str())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if old_level != Some(level) {
            let kind = match old_level {
                Some(_) => AuditKind::DiagramAccessChanged,
                None => AuditKind::DiagramAccessGiven,
            };
            let levels = [old_level, Some(level)];
            insert_grant_event(
                &mut transaction,
                audit_source,
                kind,
                diagram_id,
                grantee,
                levels,
            )
            .await?;
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(old_level)
    }

    async fn remove_grant(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        grantee: Grantee<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        let standing = read_standing(&mut transaction, diagram_id, grantee).await?;
        let old_level = delete_grant(&mut transaction, diagram_id, grantee, standing).await?;
        if old_level.is_some() {
            insert_grant_event(
                &mut transaction,
                audit_source,
                AuditKind::DiagramAccessRemoved,
                diagram_id,
                grantee,
                [old_level, None],
            )
            .await?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn leave(
        &self,
        user_id: &str,
        diagram_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let level_check = LevelCheck::new(user_id, AccessLevel::View);
        let mut transaction = self
            .begin_administering_write(level_check, diagram_id)
            .await?;
        let guest = Grantee::User(user_id);
        let standing = read_standing(&mut transaction, diagram_id, guest).await?;
        standing.check_leaving()?;
        let old_level = delete_grant(&mut transaction, diagram_id, guest, standing).await?;
        insert_grant_event(
            &mut transaction,
            audit_source,
            AuditKind::DiagramGuestLeft,
            diagram_id,
            guest,
            [old_level, None],
        )
        .await?;
        transaction.commit().await.map_err(AppError::internal)
    }
}

/// What the grantee is to the diagram, inside the transaction that changes their grant.
pub(super) async fn read_standing(
    transaction: &mut Transaction<'static, Postgres>,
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

/// The level of the grantee's own grant, `None` without one, inside the transaction that changes it.
pub(super) async fn read_granted_level(
    transaction: &mut Transaction<'static, Postgres>,
    diagram_id: &str,
    grantee: Grantee<'_>,
) -> Result<Option<AccessLevel>, AppError> {
    let (statements, grantee_id) = grant_statements(grantee);
    sqlx::query_scalar::<_, String>(statements.select_level)
        .bind(diagram_id)
        .bind(grantee_id)
        .fetch_optional(&mut **transaction)
        .await
        .map_err(AppError::internal)?
        .as_deref()
        .map(stored_level)
        .transpose()
}

/// Stores the event of a grant that changed from the first of these levels to the second.
pub(super) async fn insert_grant_event(
    transaction: &mut Transaction<'static, Postgres>,
    audit_source: AuditSource<'_>,
    kind: AuditKind,
    diagram_id: &str,
    grantee: Grantee<'_>,
    [old_level, new_level]: [Option<AccessLevel>; 2],
) -> Result<(), AppError> {
    let details = match grantee {
        Grantee::User(user_id) => AuditDetails::level_of_user(user_id, old_level, new_level),
        Grantee::Group(group_id) => {
            let group_name = sqlx::query_scalar::<_, String>(grant_sql::SELECT_GROUP_NAME)
                .bind(group_id)
                .fetch_one(&mut **transaction)
                .await
                .map_err(AppError::internal)?;
            AuditDetails::level_of_group(group_id, &group_name, old_level, new_level)
        }
    };
    insert_diagram_event(transaction, audit_source, kind, diagram_id, details).await
}

/// Deletes the grant of a grantee with this standing, and a guest's unused invitations with it.
/// Answers the level it gave, `None` when there was none.
async fn delete_grant(
    transaction: &mut Transaction<'static, Postgres>,
    diagram_id: &str,
    grantee: Grantee<'_>,
    standing: GranteeStanding,
) -> Result<Option<AccessLevel>, AppError> {
    let (statements, grantee_id) = grant_statements(grantee);
    let old_level = sqlx::query_scalar::<_, String>(statements.delete)
        .bind(diagram_id)
        .bind(grantee_id)
        .fetch_optional(&mut **transaction)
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
    old_level.as_deref().map(stored_level).transpose()
}
