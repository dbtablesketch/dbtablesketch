//! Writing an event of the audit log in SQLite.

use sqlx::SqliteConnection;

use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::kind::AuditKind;
use crate::infrastructure::db::audit_sql::{AuditEventRow, INSERT_EVENT};
use crate::infrastructure::db::grant_sql;

/// Stores an event over the connection of the change's own transaction, so neither exists without the
/// other (SV-12.4).
pub(super) async fn insert_audit_event(
    connection: &mut SqliteConnection,
    source: AuditSource<'_>,
    event: AuditEvent<'_>,
) -> Result<(), AppError> {
    let row = AuditEventRow::new(source, &event)?;
    sqlx::query(INSERT_EVENT)
        .bind(row.id)
        .bind(row.at)
        .bind(row.actor_user_id)
        .bind(row.kind)
        .bind(row.subject_type)
        .bind(row.subject_id)
        .bind(row.details)
        .bind(row.team_id)
        .bind(row.client_address)
        .execute(connection)
        .await
        .map_err(AppError::internal)?;
    Ok(())
}

/// Stores an event about a diagram in the log of its team, before the diagram itself is deleted. A
/// change to a personal diagram writes none (decision D25).
pub(super) async fn insert_diagram_event(
    connection: &mut SqliteConnection,
    source: AuditSource<'_>,
    kind: AuditKind,
    diagram_id: &str,
    details: AuditDetails,
) -> Result<(), AppError> {
    let team_id = sqlx::query_scalar::<_, Option<String>>(grant_sql::SELECT_DIAGRAM_TEAM)
        .bind(diagram_id)
        .fetch_one(&mut *connection)
        .await
        .map_err(AppError::internal)?;
    let Some(team_id) = team_id else {
        return Ok(());
    };
    let event = AuditEvent::of_team(kind, &team_id, diagram_id, details);
    insert_audit_event(connection, source, event).await
}
