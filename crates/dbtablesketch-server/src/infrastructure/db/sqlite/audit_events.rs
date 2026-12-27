//! Writing an event of the audit log in SQLite.

use sqlx::SqliteConnection;

use crate::error::AppError;
use crate::features::audit::event::{AuditEvent, AuditSource};
use crate::infrastructure::db::audit_sql::{AuditEventRow, INSERT_EVENT};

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
