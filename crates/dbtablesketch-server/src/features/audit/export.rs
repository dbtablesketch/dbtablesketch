//! The export of the audit log as a file (SV-12.8). It is read page by page as the browser takes it,
//! never as one open read, which in SQLite would hold back the clean-up of the write-ahead log.

use std::sync::Arc;

use futures_util::stream::{Stream, try_unfold};
use serde::Serialize;
use time::OffsetDateTime;

use super::dto::{AuditEventBody, AuditPersonBody};
use super::filter::AuditFilter;
use super::repository::{AuditLog, AuditRepository};
use crate::error::AppError;

/// How many events are read and sent at a time.
pub const EXPORT_EVENT_COUNT: u32 = 500;

/// What a file shows as the name of a person whose account is deleted (SV-12.6).
pub const DELETED_ACCOUNT_NAME: &str = "Deleted account";

/// The first line of a CSV file.
const CSV_COLUMNS: [&str; 13] = [
    "id",
    "at",
    "kind",
    "person_id",
    "person_name",
    "subject_type",
    "subject_id",
    "subject_name",
    "concerned_person_id",
    "concerned_person_name",
    "invited_email",
    "details",
    "client_address",
];

/// With what a spreadsheet takes a cell for a formula.
const FORMULA_STARTS: [char; 6] = ['=', '+', '-', '@', '\t', '\r'];

/// The kinds of files.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ExportFormat {
    /// Comma-separated values, one line for each event.
    Csv,
    /// One array of events, each as the list answers it.
    Json,
}

impl ExportFormat {
    /// The format this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Csv, Self::Json]
            .into_iter()
            .find(|format| format.file_extension() == text)
    }

    /// The format's name in the API and at the end of a file's name.
    pub fn file_extension(self) -> &'static str {
        match self {
            Self::Csv => "csv",
            Self::Json => "json",
        }
    }

    /// The content type of the file.
    pub fn content_type(self) -> &'static str {
        match self {
            Self::Csv => "text/csv; charset=utf-8",
            Self::Json => "application/json",
        }
    }
}

/// An export under way.
pub struct AuditExport {
    audit: Arc<dyn AuditRepository>,
    /// `None` for the log of the instance.
    team_id: Option<String>,
    /// Ends before the last event that was read.
    filter: AuditFilter,
    format: ExportFormat,
    started_at: OffsetDateTime,
    has_started: bool,
    has_ended: bool,
}

impl AuditExport {
    /// An export of the events that fit the filter, of which nothing is read yet.
    pub fn new(
        audit: Arc<dyn AuditRepository>,
        log: AuditLog<'_>,
        filter: AuditFilter,
        format: ExportFormat,
        started_at: OffsetDateTime,
    ) -> Self {
        Self {
            audit,
            team_id: match log {
                AuditLog::Team(team_id) => Some(team_id.to_owned()),
                AuditLog::Instance => None,
            },
            filter,
            format,
            started_at,
            has_started: false,
            has_ended: false,
        }
    }

    /// The kind of file.
    pub fn format(&self) -> ExportFormat {
        self.format
    }

    /// The file's name, with the day the export started in UTC.
    pub fn file_name(&self) -> String {
        format!(
            "audit-log-{}.{}",
            self.started_at.date(),
            self.format.file_extension()
        )
    }

    /// The file, a piece for each [`EXPORT_EVENT_COUNT`] events, which are read when the piece before
    /// is taken. A failure ends it without the rest, so the download fails instead of looking whole.
    pub fn into_pieces(self) -> impl Stream<Item = Result<String, AppError>> + Send + 'static {
        try_unfold(self, |mut export| async move {
            match export.next_piece().await {
                Ok(piece) => Ok(piece.map(|piece| (piece, export))),
                Err(error) => {
                    tracing::error!(%error, "an export of the audit log stopped before its end");
                    Err(error)
                }
            }
        })
    }

    async fn next_piece(&mut self) -> Result<Option<String>, AppError> {
        if self.has_ended {
            return Ok(None);
        }
        let log = match &self.team_id {
            Some(team_id) => AuditLog::Team(team_id),
            None => AuditLog::Instance,
        };
        let events = self
            .audit
            .read_events(log, &self.filter, EXPORT_EVENT_COUNT, self.started_at)
            .await?;
        self.has_ended = events.len() < EXPORT_EVENT_COUNT as usize;
        if let Some(last_event) = events.last() {
            self.filter.before = Some(last_event.cursor());
        }
        let mut piece = String::new();
        if !self.has_started && self.format == ExportFormat::Csv {
            push_csv_line(&mut piece, CSV_COLUMNS);
        }
        for event in events {
            let event = AuditEventBody::from_event(event)?;
            match self.format {
                ExportFormat::Csv => push_csv_event(&mut piece, &event),
                ExportFormat::Json => {
                    piece.push_str(if self.has_started { ",\n" } else { "[\n" });
                    piece.push_str(&serde_json::to_string(&event).map_err(AppError::internal)?);
                }
            }
            self.has_started = true;
        }
        if self.has_ended && self.format == ExportFormat::Json {
            piece.push_str(if self.has_started { "\n]\n" } else { "[]\n" });
        }
        self.has_started = true;
        // An empty piece says nothing; the export ends with it.
        Ok(Some(piece).filter(|piece| !piece.is_empty()))
    }
}

fn push_csv_event(piece: &mut String, event: &AuditEventBody) {
    let (person_id, person_name) = person_cells(event.person.as_ref());
    let (concerned_id, concerned_name) = person_cells(event.concerned_person.as_ref());
    let subject = &event.subject;
    let subject_name = match &subject.name {
        Some(name) => name,
        None if subject.subject_type == "user" => DELETED_ACCOUNT_NAME,
        None => "",
    };
    push_csv_line(
        piece,
        [
            &event.id,
            &event.at,
            &event.kind,
            person_id,
            person_name,
            &subject.subject_type,
            &subject.id,
            subject_name,
            concerned_id,
            concerned_name,
            event.invited_email.as_deref().unwrap_or(""),
            event.details.get(),
            event.client_address.as_deref().unwrap_or(""),
        ],
    );
}

/// A person's id and name, both empty without one.
fn person_cells(person: Option<&AuditPersonBody>) -> (&str, &str) {
    match person {
        Some(person) => (
            &person.id,
            person.name.as_deref().unwrap_or(DELETED_ACCOUNT_NAME),
        ),
        None => ("", ""),
    }
}

/// A line as RFC 4180 writes it.
fn push_csv_line(piece: &mut String, cells: [&str; CSV_COLUMNS.len()]) {
    for (index, cell) in cells.into_iter().enumerate() {
        if index > 0 {
            piece.push(',');
        }
        push_csv_cell(piece, cell);
    }
    piece.push_str("\r\n");
}

/// A cell no spreadsheet takes for a formula: one that starts like one gets a `'` in front. A cell
/// with a comma, a quote or a line break is quoted.
fn push_csv_cell(piece: &mut String, cell: &str) {
    let guard = if cell.starts_with(FORMULA_STARTS) {
        "'"
    } else {
        ""
    };
    if cell.contains([',', '"', '\r', '\n']) {
        piece.push('"');
        piece.push_str(guard);
        piece.push_str(&cell.replace('"', "\"\""));
        piece.push('"');
    } else {
        piece.push_str(guard);
        piece.push_str(cell);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: SV-12.8
    #[test]
    fn sv_12_8_no_cell_starts_a_formula_and_each_is_escaped() {
        for (cell, expected) in [
            ("", ""),
            ("Shop", "Shop"),
            ("a=1", "a=1"),
            ("=1+1", "'=1+1"),
            ("+1", "'+1"),
            ("-1", "'-1"),
            ("@SUM(A1)", "'@SUM(A1)"),
            ("\t=1", "'\t=1"),
            ("\r=1", "\"'\r=1\""),
            ("Shop, Berlin", "\"Shop, Berlin\""),
            ("the \"Shop\"", "\"the \"\"Shop\"\"\""),
            ("two\nlines", "\"two\nlines\""),
            ("=HYPERLINK(\"x\",1)", "\"'=HYPERLINK(\"\"x\"\",1)\""),
        ] {
            let mut written = String::new();
            push_csv_cell(&mut written, cell);
            assert_eq!(written, expected, "{cell:?}");
        }
    }
}
