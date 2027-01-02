//! Moving a diagram to another place in PostgreSQL.

use sqlx::PgConnection;

use super::PostgresDatabase;
use super::audit_events::insert_audit_event;
use super::place_locks::PlaceLock;
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource, MoveDirection};
use crate::features::audit::kind::AuditKind;
use crate::features::diagrams::place::{MoveCheck, MoveDecision, MoveOutlook, MoverStanding};
use crate::features::diagrams::service::diagram_not_found;
use crate::infrastructure::db::diagram_move_sql::{
    self, MoverStandingRow, mover_standing, target_columns,
};
use crate::infrastructure::db::grant_sql;

/// What decides the move, read over the connection of its transaction, and whether the diagram is
/// public.
async fn read_mover_standing(
    connection: &mut PgConnection,
    move_check: MoveCheck<'_>,
    diagram_id: &str,
) -> Result<(MoverStanding, bool), AppError> {
    let row = sqlx::query_as::<_, MoverStandingRow>(diagram_move_sql::SELECT_MOVER_STANDING)
        .bind(diagram_id)
        .bind(move_check.user_id)
        .bind(move_check.target_team_id)
        .fetch_optional(&mut *connection)
        .await
        .map_err(AppError::internal)?
        .ok_or_else(diagram_not_found)?;
    let levels = sqlx::query_scalar::<_, String>(diagram_levels_sql!(""))
        .bind(diagram_id)
        .bind(move_check.user_id)
        .fetch_all(connection)
        .await
        .map_err(AppError::internal)?;
    mover_standing(row, levels)
}

impl PostgresDatabase {
    /// What the move would do, refused as [`MoveCheck::judge`] does.
    pub(super) async fn read_outlook_of_move(
        &self,
        move_check: MoveCheck<'_>,
        diagram_id: &str,
    ) -> Result<MoveOutlook, AppError> {
        // One snapshot for every query, so the people counted are those of the place that was judged.
        let mut transaction = self
            .pool
            .begin_with("BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY")
            .await
            .map_err(AppError::internal)?;
        let (standing, is_public) =
            read_mover_standing(&mut transaction, move_check, diagram_id).await?;
        let losing_access_count = match move_check.judge(&standing)? {
            MoveDecision::AlreadyThere => 0,
            MoveDecision::Move => {
                sqlx::query_scalar::<_, i64>(diagram_move_sql::COUNT_LOSING_ACCESS)
                    .bind(diagram_id)
                    .bind(move_check.user_id)
                    .bind(move_check.target_team_id)
                    .fetch_one(&mut *transaction)
                    .await
                    .map_err(AppError::internal)?
            }
        };
        let thread_count = sqlx::query_scalar::<_, i64>(diagram_move_sql::COUNT_THREADS)
            .bind(diagram_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        let canvas_thread_count =
            sqlx::query_scalar::<_, i64>(diagram_move_sql::COUNT_CANVAS_THREADS)
                .bind(diagram_id)
                .fetch_one(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        let proposal_count = sqlx::query_scalar::<_, i64>(diagram_move_sql::COUNT_PROPOSALS)
            .bind(diagram_id)
            .fetch_one(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        transaction.commit().await.map_err(AppError::internal)?;
        Ok(MoveOutlook {
            losing_access_count,
            is_public,
            thread_count,
            canvas_thread_count,
            proposal_count,
        })
    }

    /// Moves the diagram in one transaction (DM-06.6).
    pub(super) async fn move_diagram(
        &self,
        move_check: MoveCheck<'_>,
        diagram_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        // Both places are held alone: nobody comes into them, leaves them or changes a default level until
        // the diagram has what it gets there, and a save waits for the diagram.
        let place_lock = PlaceLock::BothPlaces {
            target_team_id: move_check.target_team_id,
        };
        let mut transaction = self.begin_in_place_of(place_lock, diagram_id).await?;
        let (standing, _) = read_mover_standing(&mut transaction, move_check, diagram_id).await?;
        if move_check.judge(&standing)? == MoveDecision::AlreadyThere {
            return Ok(());
        }
        for statement in diagram_move_sql::DELETE_ACCESS {
            sqlx::query(statement)
                .bind(diagram_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        let (team_id, owner_user_id) =
            target_columns(move_check.user_id, move_check.target_team_id);
        sqlx::query(diagram_move_sql::UPDATE_PLACE)
            .bind(diagram_id)
            .bind(team_id)
            .bind(owner_user_id)
            .execute(&mut *transaction)
            .await
            .map_err(AppError::internal)?;
        if let Some(team_id) = team_id {
            sqlx::query(grant_sql::INSERT_DEFAULT_GRANTS)
                .bind(diagram_id)
                .bind(team_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
            sqlx::query(grant_sql::INSERT_CREATOR_GRANT)
                .bind(diagram_id)
                .bind(move_check.user_id)
                .execute(&mut *transaction)
                .await
                .map_err(AppError::internal)?;
        }
        // One event for each team, which tells nothing about the other place (decision D5 of the
        // places-and-folders plan).
        for (event_team_id, direction) in [
            (standing.team_id.as_deref(), MoveDirection::OutOf),
            (team_id, MoveDirection::Into),
        ] {
            if let Some(event_team_id) = event_team_id {
                let event = AuditEvent::of_team(
                    AuditKind::DiagramMoved,
                    event_team_id,
                    diagram_id,
                    AuditDetails::moved(direction),
                );
                insert_audit_event(&mut transaction, audit_source, event).await?;
            }
        }
        transaction.commit().await.map_err(AppError::internal)
    }
}
