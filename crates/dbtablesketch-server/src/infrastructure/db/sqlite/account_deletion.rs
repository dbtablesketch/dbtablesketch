//! Deleting an account with what belongs to it in SQLite.

use super::SqliteDatabase;
use super::audit_events::insert_audit_event;
use super::users::read_standings;
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::teams::account_deletion::judge_account_deletion;
use crate::features::users::admin_count::ensure_an_admin_stays;
use crate::infrastructure::db::account_deletion_sql::{
    self, GuestGrantRow, TeamOfPersonRow, team_of_person,
};
use crate::infrastructure::db::grant_sql::stored_level;
use crate::infrastructure::db::team_sql;

impl SqliteDatabase {
    /// Deletes the person in one transaction (AC-02.3, TM-01.9), `false` when there is none and 409
    /// `last_admin` for the last instance admin (AC-02.5). The one
    /// writer connection belongs to it until it ends, so nobody joins or leaves a team in between.
    pub(super) async fn delete_account_with_teams(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
        let accounts = read_standings(&mut transaction, [user_id, user_id]).await?;
        ensure_an_admin_stays(user_id, &accounts)?;
        let team_rows =
            sqlx::query_as::<_, TeamOfPersonRow>(account_deletion_sql::SELECT_TEAMS_OF_PERSON)
                .bind(user_id)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        let teams = team_rows
            .into_iter()
            .map(team_of_person)
            .collect::<Result<Vec<_>, AppError>>()?;
        let outcome = judge_account_deletion(teams)?;
        let guest_grants =
            sqlx::query_as::<_, GuestGrantRow>(account_deletion_sql::SELECT_GUEST_GRANTS)
                .bind(user_id)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        for (diagram_id, team_id, level) in &guest_grants {
            let details = AuditDetails::level_of_user(user_id, Some(stored_level(level)?), None);
            let event =
                AuditEvent::of_team(AuditKind::DiagramGuestLeft, team_id, diagram_id, details);
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        for statement in account_deletion_sql::DELETE_OWN_ROWS {
            sqlx::query(statement)
                .bind(user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        for team in &outcome.left_teams {
            for statement in team_sql::END_MEMBERSHIP {
                sqlx::query(statement)
                    .bind(&team.id)
                    .bind(user_id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
            let details = AuditDetails::role(Some(team.role), None);
            let event = AuditEvent::of_team(AuditKind::MemberLeft, &team.id, user_id, details);
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        for team_id in &outcome.deleted_team_ids {
            for statement in team_sql::DELETE_TEAM {
                sqlx::query(statement)
                    .bind(team_id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
            let event =
                AuditEvent::of_instance(AuditKind::TeamDeleted, team_id, AuditDetails::none());
            insert_audit_event(&mut transaction, audit_source, event).await?;
        }
        let deleted = sqlx::query(account_deletion_sql::DELETE_USER)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if deleted.rows_affected() == 0 {
            return Ok(false);
        }
        let event =
            AuditEvent::of_instance(AuditKind::AccountDeleted, user_id, AuditDetails::none());
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }
}
