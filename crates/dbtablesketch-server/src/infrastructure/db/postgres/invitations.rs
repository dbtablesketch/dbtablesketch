//! Invitations in PostgreSQL.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::PostgresDatabase;
use crate::error::AppError;
use crate::features::invitations::invitation::TeamInvitation;
use crate::features::invitations::repository::{InvitationRepository, NewTeamInvitation};
use crate::features::teams::repository::Team;
use crate::features::teams::role::RoleCheck;
use crate::infrastructure::db::invitation_sql::{self, TeamInvitationRow, team_invitation};
use crate::infrastructure::db::stored_time;
use crate::infrastructure::db::team_sql::{self, TeamRow, team};

#[async_trait]
impl InvitationRepository for PostgresDatabase {
    async fn invite(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        new_invitation: NewTeamInvitation,
    ) -> Result<(), AppError> {
        let expires_at = stored_time(new_invitation.expires_at)?;
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        sqlx::query(invitation_sql::DELETE_FOR_EMAIL)
            .bind(team_id)
            .bind(&new_invitation.email)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        sqlx::query(invitation_sql::INSERT)
            .bind(&new_invitation.id)
            .bind(&new_invitation.token_hash)
            .bind(&new_invitation.email)
            .bind(role_check.user_id)
            .bind(&expires_at)
            .bind(team_id)
            .bind(new_invitation.role.as_str())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn list_invitations(&self, team_id: &str) -> Result<Vec<TeamInvitation>, AppError> {
        let rows = sqlx::query_as::<_, TeamInvitationRow>(invitation_sql::SELECT_OF_TEAM)
            .bind(team_id)
            .fetch_all(&self.pool)
            .await
            .map_err(AppError::internal)?;
        rows.into_iter().map(team_invitation).collect()
    }

    async fn revoke(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        invitation_id: &str,
    ) -> Result<(), AppError> {
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        sqlx::query(invitation_sql::DELETE_OF_TEAM)
            .bind(team_id)
            .bind(invitation_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn find_invitation(&self, token_hash: &str) -> Result<Option<TeamInvitation>, AppError> {
        let row = sqlx::query_as::<_, TeamInvitationRow>(invitation_sql::SELECT_BY_TOKEN_HASH)
            .bind(token_hash)
            .fetch_optional(&self.pool)
            .await
            .map_err(AppError::internal)?;
        row.map(team_invitation).transpose()
    }

    async fn accept(
        &self,
        token_hash: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<Team, AppError> {
        // The team first, as every write that gives somebody something in it, then the invitation
        // again: until the team was locked it could be used, revoked or lose its maker's role.
        let found_invitation = self
            .find_invitation(token_hash)
            .await?
            .ok_or(AppError::InvitationNotFound)?;
        let mut transaction = self.begin_team_write(&found_invitation.team_id).await?;
        let invitation =
            sqlx::query_as::<_, TeamInvitationRow>(invitation_sql::SELECT_BY_TOKEN_HASH)
                .bind(token_hash)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(AppError::internal)?
                .map(team_invitation)
                .transpose()?
                .filter(|invitation| invitation.is_open(now))
                .ok_or(AppError::InvitationNotFound)?;
        let count_with_email =
            sqlx::query_scalar::<_, i64>(invitation_sql::COUNT_PERSON_WITH_EMAIL)
                .bind(user_id)
                .bind(&invitation.email)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        if count_with_email == 0 {
            return Err(AppError::InvitationEmailMismatch);
        }
        let deleted = sqlx::query(invitation_sql::DELETE_USED)
            .bind(&invitation.id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if deleted.rows_affected() == 0 {
            return Err(AppError::InvitationNotFound);
        }
        sqlx::query(invitation_sql::INSERT_MEMBER)
            .bind(&invitation.team_id)
            .bind(user_id)
            .bind(invitation.role.as_str())
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let joined_team = sqlx::query_as::<_, TeamRow>(team_sql::SELECT_TEAM)
            .bind(user_id)
            .bind(&invitation.team_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        team(joined_team)
    }
}
