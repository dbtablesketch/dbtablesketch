//! Deleting an account with what belongs to it in SQLite.

use super::SqliteDatabase;
use crate::error::AppError;
use crate::features::teams::account_deletion::judge_account_deletion;
use crate::infrastructure::db::account_deletion_sql::{self, TeamOfPersonRow, team_of_person};
use crate::infrastructure::db::team_sql;

impl SqliteDatabase {
    /// Deletes the person in one transaction (AC-02.3, TM-01.9), `false` when there is none. The one
    /// writer connection belongs to it until it ends, so nobody joins or leaves a team in between.
    pub(super) async fn delete_account_with_teams(&self, user_id: &str) -> Result<bool, AppError> {
        let mut transaction = self.writer.begin().await.map_err(AppError::internal)?;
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
        for statement in account_deletion_sql::DELETE_OWN_ROWS {
            sqlx::query(statement)
                .bind(user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        for team_id in &outcome.left_team_ids {
            for statement in team_sql::END_MEMBERSHIP {
                sqlx::query(statement)
                    .bind(team_id)
                    .bind(user_id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
        }
        for team_id in &outcome.deleted_team_ids {
            for statement in team_sql::DELETE_TEAM {
                sqlx::query(statement)
                    .bind(team_id)
                    .execute(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?;
            }
        }
        let deleted = sqlx::query(account_deletion_sql::DELETE_USER)
            .bind(user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if deleted.rows_affected() == 0 {
            return Ok(false);
        }
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(true)
    }
}
