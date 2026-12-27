//! Deleting an account with what belongs to it in PostgreSQL.

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::features::teams::account_deletion::judge_account_deletion;
use crate::infrastructure::db::account_deletion_sql::{self, TeamOfPersonRow, team_of_person};
use crate::infrastructure::db::team_sql;

/// Locks every team of the person `$1`, in the order of the ids, so two deletions never wait for
/// each other in a circle.
const LOCK_TEAMS_OF_PERSON: &str = "SELECT teams.id FROM teams \
     JOIN team_members ON team_members.team_id = teams.id \
     WHERE team_members.user_id = $1 ORDER BY teams.id FOR UPDATE OF teams";

/// Locks the diagrams of the person `$1` and those they made in teams.
const LOCK_OWN_DIAGRAMS: &str = "SELECT id FROM diagrams \
     WHERE owner_user_id = $1 OR creator_user_id = $1 ORDER BY id FOR UPDATE";

/// Locks the diagrams of the team `$1`.
const LOCK_TEAM_DIAGRAMS: &str =
    "SELECT id FROM diagrams WHERE team_id = $1 ORDER BY id FOR UPDATE";

/// How often a deletion starts again because the person came into a team meanwhile.
const DELETION_TRIES: usize = 5;

impl PostgresDatabase {
    /// Deletes the person in one transaction (AC-02.3, TM-01.9), `false` when there is none.
    pub(super) async fn delete_account_with_teams(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError> {
        for _ in 0..DELETION_TRIES {
            if let Some(is_deleted) = self.try_to_delete_account(user_id, audit_source).await? {
                return Ok(is_deleted);
            }
        }
        Err(AppError::internal(
            "the person came into another team at every try to delete their account",
        ))
    }

    /// One try, `None` when the person made or joined a team after their teams were locked; nothing
    /// changed then. The locks are taken as every other request takes them: the teams, the diagrams,
    /// the rows that give a level, and the person last, since a request that holds one of the others
    /// can still have to store a row that names the person.
    async fn try_to_delete_account(
        &self,
        user_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<Option<bool>, AppError> {
        let mut transaction = self.pool.begin().await.map_err(AppError::internal)?;
        let locked_team_ids = sqlx::query_scalar::<_, String>(LOCK_TEAMS_OF_PERSON)
            .bind(user_id)
            .fetch_all(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        // A statement of its own, so it counts the members as they are now that the teams are locked.
        let team_rows =
            sqlx::query_as::<_, TeamOfPersonRow>(account_deletion_sql::SELECT_TEAMS_OF_PERSON)
                .bind(user_id)
                .fetch_all(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        let teams = team_rows
            .into_iter()
            .filter(|(team_id, ..)| locked_team_ids.contains(team_id))
            .map(team_of_person)
            .collect::<Result<Vec<_>, AppError>>()?;
        let outcome = judge_account_deletion(teams)?;
        sqlx::query(LOCK_OWN_DIAGRAMS)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        for team_id in &outcome.deleted_team_ids {
            sqlx::query(LOCK_TEAM_DIAGRAMS)
                .bind(team_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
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
        // From here on nobody can store a membership of the person. One that is there now came after
        // the teams were locked, and nothing judged it.
        let is_stored =
            sqlx::query_scalar::<_, String>("SELECT id FROM users WHERE id = $1 FOR UPDATE")
                .bind(user_id)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(AppError::internal)?
                .is_some();
        if !is_stored {
            return Ok(Some(false));
        }
        let new_membership_count =
            sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM team_members WHERE user_id = $1")
                .bind(user_id)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        if new_membership_count > 0 {
            return Ok(None);
        }
        sqlx::query(account_deletion_sql::DELETE_USER)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(Some(true))
    }
}
