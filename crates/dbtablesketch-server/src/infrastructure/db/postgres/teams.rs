//! Teams and their members in PostgreSQL.

use async_trait::async_trait;
use sqlx::{Postgres, Transaction};

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::teams::repository::{NewTeam, Team, TeamMember, TeamRepository};
use crate::features::teams::role::{
    MemberChange, MemberChangeCheck, RoleCheck, TeamRole, check_deletion_confirmation,
    team_not_found,
};
use crate::infrastructure::db::team_sql::{
    self, TeamMemberRow, TeamRow, deciding_roles, stored_role, team, team_member,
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

    /// Starts a change of a member, refused as [`MemberChangeCheck::judge`] does.
    async fn begin_member_change(
        &self,
        change_check: MemberChangeCheck<'_>,
        team_id: &str,
    ) -> Result<Transaction<'static, Postgres>, AppError> {
        let mut transaction = self.begin_team_write(team_id).await?;
        let role_rows = sqlx::query_as::<_, (String, String)>(team_sql::SELECT_DECIDING_ROLES)
            .bind(team_id)
            .bind(change_check.user_id)
            .bind(change_check.member_user_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        change_check.judge(&deciding_roles(role_rows)?)?;
        Ok(transaction)
    }

    /// Ends a membership with everything it gave, in one transaction.
    async fn end_membership(
        &self,
        change_check: MemberChangeCheck<'_>,
        team_id: &str,
    ) -> Result<(), AppError> {
        let mut transaction = self.begin_member_change(change_check, team_id).await?;
        for statement in team_sql::END_MEMBERSHIP {
            sqlx::query(statement)
                .bind(team_id)
                .bind(change_check.member_user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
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
    ) -> Result<TeamRole, AppError> {
        let (mut transaction, role) = self.begin_checked_team_write(role_check, team_id).await?;
        sqlx::query(team_sql::UPDATE_TEAM_NAME)
            .bind(name)
            .bind(team_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(role)
    }

    async fn delete(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        confirmation: &str,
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
    ) -> Result<TeamMember, AppError> {
        let change_check = MemberChangeCheck {
            user_id,
            member_user_id,
            change: MemberChange::SetRole(new_role),
        };
        let mut transaction = self.begin_member_change(change_check, team_id).await?;
        sqlx::query(team_sql::UPDATE_ROLE)
            .bind(new_role.as_str())
            .bind(team_id)
            .bind(member_user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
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
    ) -> Result<(), AppError> {
        let change_check = MemberChangeCheck {
            user_id,
            member_user_id,
            change: MemberChange::Remove,
        };
        self.end_membership(change_check, team_id).await
    }

    async fn leave(&self, user_id: &str, team_id: &str) -> Result<(), AppError> {
        let change_check = MemberChangeCheck {
            user_id,
            member_user_id: user_id,
            change: MemberChange::Leave,
        };
        self.end_membership(change_check, team_id).await
    }
}
