//! Teams and their members in PostgreSQL.

use async_trait::async_trait;
use sqlx::{PgConnection, Postgres, Transaction};

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::teams::repository::{ClaimValue, NewTeam, Team, TeamMember, TeamRepository};
use crate::features::teams::role::{
    MemberChange, MemberChangeCheck, RoleCheck, TeamRole, check_deletion_confirmation,
    team_not_found,
};
use crate::infrastructure::db::provider_membership_sql::{self, claim_value, event_of_claim_value};
use crate::infrastructure::db::team_sql::{
    self, DecidingMemberRow, TeamMemberRow, TeamRow, deciding_members, stored_role, team,
    team_member,
};

impl PostgresDatabase {
    /// Starts a write on a team, whose row it locks first: changes of one team's members run one
    /// after the other, so two owners who demote each other never both count two (TM-02.4).
    pub(super) async fn begin_team_write(
        &self,
        team_id: &str,
    ) -> Result<Transaction<'static, Postgres>, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        sqlx::query("SELECT id FROM teams WHERE id = $1 FOR UPDATE")
            .bind(team_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        Ok(transaction)
    }

    /// Starts a write on a team for a person who needs a role in it, refused as
    /// [`RoleCheck::judge`] does, and answers the role they have.
    pub(super) async fn begin_checked_team_write(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
    ) -> Result<(Transaction<'static, Postgres>, TeamRole), AppError> {
        let mut transaction = self.begin_team_write(team_id).await?;
        let role = sqlx::query_scalar::<_, String>(team_sql::SELECT_ROLE)
            .bind(team_id)
            .bind(role_check.user_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let role = role_check.judge(role.as_deref().map(stored_role).transpose()?)?;
        Ok((transaction, role))
    }

    /// Starts a change of a member, refused as [`MemberChangeCheck::judge`] does, and answers the
    /// role the member has.
    async fn begin_member_change(
        &self,
        change_check: MemberChangeCheck<'_>,
        team_id: &str,
    ) -> Result<(Transaction<'static, Postgres>, TeamRole), AppError> {
        let mut transaction = self.begin_team_write(team_id).await?;
        let member_rows = sqlx::query_as::<_, DecidingMemberRow>(team_sql::SELECT_DECIDING_MEMBERS)
            .bind(team_id)
            .bind(change_check.user_id)
            .bind(change_check.member_user_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let member_role = change_check.judge(&deciding_members(member_rows)?)?;
        Ok((transaction, member_role))
    }

    /// Ends a membership with everything it gave, in one transaction.
    async fn end_membership(
        &self,
        change_check: MemberChangeCheck<'_>,
        team_id: &str,
        kind: AuditKind,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let (mut transaction, old_role) = self.begin_member_change(change_check, team_id).await?;
        for statement in team_sql::END_MEMBERSHIP {
            sqlx::query(statement)
                .bind(team_id)
                .bind(change_check.member_user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        let details = AuditDetails::role(Some(old_role), None);
        let event = AuditEvent::of_team(kind, team_id, change_check.member_user_id, details);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }
}

#[async_trait]
impl TeamRepository for PostgresDatabase {
    async fn create(&self, new_team: NewTeam) -> Result<(), AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        for (statement, first_value, second_value) in [
            (team_sql::INSERT_TEAM, &new_team.id, &new_team.name),
            (
                team_sql::INSERT_OWNER,
                &new_team.id,
                &new_team.owner_user_id,
            ),
            (
                team_sql::INSERT_EVERYONE_GROUP,
                &new_team.everyone_group_id,
                &new_team.id,
            ),
        ] {
            sqlx::query(statement)
                .bind(first_value)
                .bind(second_value)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn list(&self, user_id: &str) -> Result<Vec<Team>, AppError> {
        let rows = sqlx::query_as::<_, TeamRow>(team_sql::SELECT_TEAMS)
            .bind(user_id)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        rows.into_iter().map(team).collect()
    }

    async fn find(&self, user_id: &str, team_id: &str) -> Result<Option<Team>, AppError> {
        let row = sqlx::query_as::<_, TeamRow>(team_sql::SELECT_TEAM)
            .bind(user_id)
            .bind(team_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?;
        row.map(team).transpose()
    }

    async fn rename(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        name: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<TeamRole, AppError> {
        let (mut transaction, role) = self.begin_checked_team_write(role_check, team_id).await?;
        let old_name = sqlx::query_scalar::<_, String>(team_sql::SELECT_TEAM_NAME)
            .bind(team_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if old_name == name {
            return Ok(role);
        }
        sqlx::query(team_sql::UPDATE_TEAM_NAME)
            .bind(name)
            .bind(team_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let details = AuditDetails::team_renamed(&old_name, name);
        let event = AuditEvent::of_team(AuditKind::TeamRenamed, team_id, team_id, details);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(role)
    }

    async fn delete(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        confirmation: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let name = sqlx::query_scalar::<_, String>(team_sql::SELECT_TEAM_NAME)
            .bind(team_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        check_deletion_confirmation(&name, confirmation)?;
        // In the order of the ids, as every request that locks several diagrams does.
        sqlx::query("SELECT id FROM diagrams WHERE team_id = $1 ORDER BY id FOR UPDATE")
            .bind(team_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        for statement in team_sql::DELETE_TEAM {
            sqlx::query(statement)
                .bind(team_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        let event = AuditEvent::of_instance(AuditKind::TeamDeleted, team_id, AuditDetails::none());
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn list_members(&self, team_id: &str) -> Result<Vec<TeamMember>, AppError> {
        let rows = sqlx::query_as::<_, TeamMemberRow>(team_sql::SELECT_MEMBERS)
            .bind(team_id)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        rows.into_iter().map(team_member).collect()
    }

    async fn change_role(
        &self,
        user_id: &str,
        team_id: &str,
        member_user_id: &str,
        new_role: TeamRole,
        is_provider_in_charge: bool,
        audit_source: AuditSource<'_>,
    ) -> Result<TeamMember, AppError> {
        let change_check = MemberChangeCheck {
            user_id,
            member_user_id,
            change: MemberChange::SetRole(new_role),
            is_provider_in_charge,
        };
        let (mut transaction, old_role) = self.begin_member_change(change_check, team_id).await?;
        if old_role != new_role {
            sqlx::query(team_sql::UPDATE_ROLE)
                .bind(new_role.as_str())
                .bind(team_id)
                .bind(member_user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            let details = AuditDetails::role(Some(old_role), Some(new_role));
            let event = AuditEvent::of_team(
                AuditKind::MemberRoleChanged,
                team_id,
                member_user_id,
                details,
            );
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        let member_row = sqlx::query_as::<_, TeamMemberRow>(team_sql::SELECT_MEMBER)
            .bind(team_id)
            .bind(member_user_id)
            .fetch_optional(&mut *transaction)
            .await
            .map_err(AppError::internal)?
            .ok_or_else(team_not_found)?;
        transaction.commit().await.map_err(AppError::internal)?;
        team_member(member_row)
    }

    async fn remove_member(
        &self,
        user_id: &str,
        team_id: &str,
        member_user_id: &str,
        is_provider_in_charge: bool,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let change_check = MemberChangeCheck {
            user_id,
            member_user_id,
            change: MemberChange::Remove,
            is_provider_in_charge,
        };
        self.end_membership(
            change_check,
            team_id,
            AuditKind::MemberRemoved,
            audit_source,
        )
        .await
    }

    async fn leave(
        &self,
        user_id: &str,
        team_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let change_check = MemberChangeCheck {
            user_id,
            member_user_id: user_id,
            change: MemberChange::Leave,
            is_provider_in_charge: false,
        };
        self.end_membership(change_check, team_id, AuditKind::MemberLeft, audit_source)
            .await
    }

    async fn list_claim_values(&self, team_id: &str) -> Result<Vec<ClaimValue>, AppError> {
        let rows =
            sqlx::query_as::<_, (String, String)>(provider_membership_sql::SELECT_CLAIM_VALUES)
                .bind(team_id)
                .fetch_all(&self.pool)
                .await
                .map_err(AppError::internal)?;
        rows.into_iter().map(claim_value).collect()
    }

    async fn store_claim_value(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        claim_value: &ClaimValue,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let ClaimValue { value, role } = claim_value;
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let old_role = find_role_of_claim_value(&mut transaction, team_id, value).await?;
        if old_role == Some(*role) {
            return Ok(());
        }
        sqlx::query(provider_membership_sql::STORE_CLAIM_VALUE)
            .bind(team_id)
            .bind(value)
            .bind(role.as_str())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let event = event_of_claim_value(team_id, value, old_role, Some(*role));
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn delete_claim_value(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        value: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let old_role = find_role_of_claim_value(&mut transaction, team_id, value).await?;
        if old_role.is_none() {
            return Ok(false);
        }
        sqlx::query(provider_membership_sql::DELETE_CLAIM_VALUE)
            .bind(team_id)
            .bind(value)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let event = event_of_claim_value(team_id, value, old_role, None);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }
}

/// The role of people with this value in the team, `None` when it takes nobody for it.
async fn find_role_of_claim_value(
    connection: &mut PgConnection,
    team_id: &str,
    value: &str,
) -> Result<Option<TeamRole>, AppError> {
    sqlx::query_scalar::<_, String>(provider_membership_sql::SELECT_ROLE_OF_CLAIM_VALUE)
        .bind(team_id)
        .bind(value)
        .fetch_optional(connection)
        .await
        .map_err(AppError::internal)?
        .as_deref()
        .map(stored_role)
        .transpose()
}
