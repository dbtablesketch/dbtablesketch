//! User groups in PostgreSQL.

use async_trait::async_trait;
use sqlx::{Postgres, Transaction};

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::teams::groups::repository::{ListedUserGroup, UserGroupRepository};
use crate::features::teams::groups::user_group::{
    GroupChange, UserGroup, find_group, find_own_group, require_free_name,
};
use crate::features::teams::role::RoleCheck;
use crate::infrastructure::db::group_sql::{self, UserGroupRow, listed_user_groups, user_groups};
use crate::infrastructure::db::team_sql;

impl PostgresDatabase {
    /// Starts a write on a team's groups, refused as [`RoleCheck::judge`] does, and reads them all.
    async fn begin_group_write(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
    ) -> Result<(Transaction<'static, Postgres>, Vec<UserGroup>), AppError> {
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let rows = sqlx::query_as::<_, UserGroupRow>(group_sql::SELECT_GROUPS)
            .bind(team_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        Ok((transaction, user_groups(rows)?))
    }
}

#[async_trait]
impl UserGroupRepository for PostgresDatabase {
    async fn list_groups(&self, team_id: &str) -> Result<Vec<ListedUserGroup>, AppError> {
        let group_rows = sqlx::query_as::<_, UserGroupRow>(group_sql::SELECT_GROUPS)
            .bind(team_id)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        let member_rows = sqlx::query_as::<_, (String, String)>(group_sql::SELECT_GROUP_MEMBERS)
            .bind(team_id)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        let diagram_count_rows =
            sqlx::query_as::<_, (String, i64)>(group_sql::SELECT_GROUP_DIAGRAM_COUNTS)
                .bind(team_id)
                .fetch_all(&self.pool)
                .await
                .map_err(AppError::internal)?;
        listed_user_groups(group_rows, member_rows, diagram_count_rows)
    }

    async fn create_group(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        new_group: &UserGroup,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let (mut transaction, groups) = self.begin_group_write(role_check, team_id).await?;
        require_free_name(&groups, None, &new_group.name)?;
        sqlx::query(group_sql::INSERT_GROUP)
            .bind(&new_group.id)
            .bind(team_id)
            .bind(&new_group.name)
            .bind(new_group.default_level.map(|level| level.as_str()))
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let details = AuditDetails::group(None, Some(new_group));
        let event = AuditEvent::of_team(AuditKind::GroupCreated, team_id, &new_group.id, details);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn change_group(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        group_id: &str,
        change: GroupChange,
        audit_source: AuditSource<'_>,
    ) -> Result<UserGroup, AppError> {
        let (mut transaction, groups) = self.begin_group_write(role_check, team_id).await?;
        let old_group = find_group(&groups, group_id)?;
        let changed_group = change.apply(&groups, group_id)?;
        if changed_group == *old_group {
            return Ok(changed_group);
        }
        sqlx::query(group_sql::UPDATE_GROUP)
            .bind(&changed_group.name)
            .bind(changed_group.default_level.map(|level| level.as_str()))
            .bind(group_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let details = AuditDetails::group(Some(old_group), Some(&changed_group));
        let event = AuditEvent::of_team(AuditKind::GroupChanged, team_id, group_id, details);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(changed_group)
    }

    async fn delete_group(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        group_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let (mut transaction, groups) = self.begin_group_write(role_check, team_id).await?;
        let group = find_own_group(&groups, group_id)?;
        for statement in group_sql::DELETE_GROUP {
            sqlx::query(statement)
                .bind(group_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        let details = AuditDetails::group(Some(group), None);
        let event = AuditEvent::of_team(AuditKind::GroupDeleted, team_id, group_id, details);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn add_group_member(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        group_id: &str,
        member_user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let (mut transaction, groups) = self.begin_group_write(role_check, team_id).await?;
        let group = find_own_group(&groups, group_id)?;
        let member_role = sqlx::query_scalar::<_, String>(team_sql::SELECT_ROLE)
            .bind(team_id)
            .bind(member_user_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if member_role.is_none() {
            return Err(AppError::NotInTeam);
        }
        let added = sqlx::query(group_sql::INSERT_GROUP_MEMBER)
            .bind(group_id)
            .bind(member_user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if added.rows_affected() > 0 {
            let details = AuditDetails::group_of_member(group);
            let event = AuditEvent::of_team(
                AuditKind::GroupMemberAdded,
                team_id,
                member_user_id,
                details,
            );
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn remove_group_member(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        group_id: &str,
        member_user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let (mut transaction, groups) = self.begin_group_write(role_check, team_id).await?;
        let group = find_own_group(&groups, group_id)?;
        let removed = sqlx::query(group_sql::DELETE_GROUP_MEMBER)
            .bind(group_id)
            .bind(member_user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if removed.rows_affected() > 0 {
            let details = AuditDetails::group_of_member(group);
            let event = AuditEvent::of_team(
                AuditKind::GroupMemberRemoved,
                team_id,
                member_user_id,
                details,
            );
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }
}
