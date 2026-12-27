//! Writing, reading and deleting the events of the audit log in SQLite.

use async_trait::async_trait;
use sqlx::SqliteConnection;
use time::OffsetDateTime;

use super::SqliteDatabase;
use crate::error::AppError;
use crate::features::audit::event::{AuditDetails, AuditEvent, AuditSource};
use crate::features::audit::export::ExportFormat;
use crate::features::audit::filter::AuditFilter;
use crate::features::audit::kind::{AuditKind, AuditSubject};
use crate::features::audit::repository::{AuditLog, AuditRepository, RecordedEvent};
use crate::features::teams::role::RoleCheck;
use crate::infrastructure::db::audit_sql::{
    AuditEventRow, DELETE_EVENTS_BEFORE, FilterValues, INSERT_EVENT, RecordedEventRow,
    SELECT_PEOPLE_OF_INSTANCE, SELECT_PEOPLE_OF_TEAM, recorded_events, select_events_sql,
    select_instance_events_sql, select_team_events_sql, sortable_time,
};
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
        .bind(row.concerned_user_id)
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

#[async_trait]
impl AuditRepository for SqliteDatabase {
    async fn read_events(
        &self,
        log: AuditLog<'_>,
        filter: &AuditFilter,
        count: u32,
        now: OffsetDateTime,
    ) -> Result<Vec<RecordedEvent>, AppError> {
        let query = match log {
            AuditLog::Team(_) => sqlx::query_as(select_team_events_sql!("page.details")),
            AuditLog::Instance => sqlx::query_as(select_instance_events_sql!("page.details")),
        };
        let values = FilterValues::new(filter);
        let mut query = query
            .bind(values.before_at)
            .bind(values.before_id)
            .bind(values.from)
            .bind(values.kind)
            .bind(values.person_id)
            .bind(i64::from(count));
        if let AuditLog::Team(team_id) = log {
            query = query.bind(team_id);
        }
        let rows: Vec<RecordedEventRow> = query
            .fetch_all(&self.readers)
            .await
            .map_err(AppError::internal)?;
        recorded_events(rows, now)
    }

    async fn list_people(&self, log: AuditLog<'_>) -> Result<Vec<(String, String)>, AppError> {
        let query = match log {
            AuditLog::Team(team_id) => sqlx::query_as(SELECT_PEOPLE_OF_TEAM).bind(team_id),
            AuditLog::Instance => sqlx::query_as(SELECT_PEOPLE_OF_INSTANCE),
        };
        query
            .fetch_all(&self.readers)
            .await
            .map_err(AppError::internal)
    }

    async fn record_instance_export(
        &self,
        format: ExportFormat,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let event = AuditEvent::of_instance(
            AuditKind::InstanceLogExported,
            AuditSubject::Instance.as_str(),
            AuditDetails::export_format(format),
        );
        let mut connection = self.writer.acquire().await.map_err(AppError::internal)?;
        insert_audit_event(&mut connection, audit_source, event).await
    }

    async fn record_team_export(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        format: ExportFormat,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError> {
        let (mut transaction, _) = self.begin_checked_team_write(role_check, team_id).await?;
        let details = AuditDetails::export_format(format);
        let event = AuditEvent::of_team(AuditKind::TeamLogExported, team_id, team_id, details);
        insert_audit_event(&mut transaction, audit_source, event).await?;
        transaction.commit().await.map_err(AppError::internal)
    }

    async fn delete_events_before(
        &self,
        moment: OffsetDateTime,
        count: u32,
    ) -> Result<u64, AppError> {
        let deleted = sqlx::query(DELETE_EVENTS_BEFORE)
            .bind(sortable_time(moment))
            .bind(i64::from(count))
            .execute(&self.writer)
            .await
            .map_err(AppError::internal)?;
        Ok(deleted.rows_affected())
    }
}
