//! Which events of a log a request asks for (SV-12.7, SV-12.8).

use std::borrow::Cow;

use serde::Deserialize;
use time::format_description::well_known::Rfc3339;
use time::{OffsetDateTime, UtcOffset};
use uuid::Uuid;

use super::cursor::AuditCursor;
use super::export::ExportFormat;
use super::kind::{AuditKind, AuditScope};
use crate::error::{AppError, FieldError};

const PERSON_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("person_id"),
    code: "person_id_invalid",
    message: "Give the id of a person.",
};

const KIND_UNKNOWN: FieldError = FieldError {
    field: Cow::Borrowed("kind"),
    code: "audit_kind_unknown",
    message: "This log has no events of this kind.",
};

const FROM_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("from"),
    code: "moment_invalid",
    message: "Give a moment such as 2026-12-13T09:30:00Z.",
};

const TO_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("to"),
    ..FROM_INVALID
};

/// What a cursor of a list that is none answers with.
pub const CURSOR_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("cursor"),
    code: "cursor_invalid",
    message: "Give the next_cursor of an earlier answer.",
};

const FORMAT_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("format"),
    code: "export_format_invalid",
    message: "Choose csv or json.",
};

/// What a query that cannot be read at all answers with, one that gives a field twice for example.
pub const QUERY_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("query"),
    code: "query_invalid",
    message: "Give each filter once.",
};

/// The query of the list and the export, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct AuditQuery {
    /// Only events this person did or that are about them.
    pub person_id: Option<String>,
    /// Only events of this kind.
    pub kind: Option<String>,
    /// Only events at or after this moment.
    pub from: Option<String>,
    /// Only events before this moment.
    pub to: Option<String>,
    /// Where the page before ended. Only the list reads it.
    pub cursor: Option<String>,
    /// The kind of file, CSV without one. Only the export reads it.
    pub format: Option<String>,
}

/// The query of the people to filter by.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct AuditPeopleQuery {
    /// A part of the name, compared without case.
    pub search: Option<String>,
}

/// Which events to read, checked.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct AuditFilter {
    /// The person who did it or whom it is about.
    pub person_id: Option<String>,
    /// The kind.
    pub kind: Option<AuditKind>,
    /// The first moment.
    pub from: Option<OffsetDateTime>,
    /// Only events that come after this place in the log, so older ones.
    pub before: Option<AuditCursor>,
}

impl AuditFilter {
    /// The same with nothing at or newer than this place.
    pub fn ending_before(mut self, place: AuditCursor) -> Self {
        self.before = Some(match self.before {
            Some(before) => before.min(place),
            None => place,
        });
        self
    }
}

impl AuditQuery {
    /// The filter of one page of the list; 422 `invalid_fields` with every field that cannot be read.
    pub fn page_filter(&self, scope: AuditScope) -> Result<AuditFilter, AppError> {
        let mut field_errors = Vec::new();
        let filter = self.filter(scope, &mut field_errors);
        let cursor = read_field(
            self.cursor.as_deref(),
            AuditCursor::parse,
            CURSOR_INVALID,
            &mut field_errors,
        );
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }
        Ok(match cursor {
            Some(cursor) => filter.ending_before(cursor),
            None => filter,
        })
    }

    /// The filter and the kind of file of an export, refused as [`AuditQuery::page_filter`] does.
    pub fn export_filter(
        &self,
        scope: AuditScope,
    ) -> Result<(AuditFilter, ExportFormat), AppError> {
        let mut field_errors = Vec::new();
        let filter = self.filter(scope, &mut field_errors);
        let format = read_field(
            self.format.as_deref(),
            ExportFormat::parse,
            FORMAT_INVALID,
            &mut field_errors,
        );
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }
        Ok((filter, format.unwrap_or(ExportFormat::Csv)))
    }

    fn filter(&self, scope: AuditScope, field_errors: &mut Vec<FieldError>) -> AuditFilter {
        AuditFilter {
            person_id: read_field(
                self.person_id.as_deref(),
                |text| Some(Uuid::parse_str(text).ok()?.to_string()),
                PERSON_INVALID,
                field_errors,
            ),
            kind: read_field(
                self.kind.as_deref(),
                |text| AuditKind::parse(text, scope),
                KIND_UNKNOWN,
                field_errors,
            ),
            from: read_field(
                self.from.as_deref(),
                read_moment,
                FROM_INVALID,
                field_errors,
            ),
            before: read_field(self.to.as_deref(), read_moment, TO_INVALID, field_errors)
                .map(AuditCursor::at_moment),
        }
    }
}

/// The value of a field, `None` without one; a text that is no value adds the field's error.
fn read_field<Value>(
    text: Option<&str>,
    read: impl FnOnce(&str) -> Option<Value>,
    field_error: FieldError,
    field_errors: &mut Vec<FieldError>,
) -> Option<Value> {
    let value = read(text?);
    if value.is_none() {
        field_errors.push(field_error);
    }
    value
}

/// An RFC 3339 moment in UTC, `None` for any other text and for one outside the years that can be
/// stored.
pub(super) fn read_moment(text: &str) -> Option<OffsetDateTime> {
    OffsetDateTime::parse(text, &Rfc3339)
        .ok()?
        .checked_to_offset(UtcOffset::UTC)
        .filter(|moment| moment.year() >= 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PERSON_ID: &str = "0193b8a0-0000-7000-8000-000000000001";

    fn refused_fields(answer: Result<AuditFilter, AppError>) -> Vec<String> {
        match answer {
            Err(AppError::InvalidFields(field_errors)) => field_errors
                .into_iter()
                .map(|field_error| field_error.field.into_owned())
                .collect(),
            other => panic!("the query is refused, not {other:?}"),
        }
    }

    // AC: SV-12.7
    #[test]
    fn sv_12_7_every_field_that_cannot_be_read_is_named() {
        let query = AuditQuery {
            person_id: Some("mary".to_owned()),
            kind: Some("signed_in".to_owned()),
            from: Some("yesterday".to_owned()),
            to: Some("9999-12-31T23:59:59-01:00".to_owned()),
            cursor: Some("first".to_owned()),
            format: Some("xlsx".to_owned()),
        };
        assert_eq!(
            refused_fields(query.page_filter(AuditScope::Team)),
            ["person_id", "kind", "from", "to", "cursor"]
        );
        assert_eq!(
            refused_fields(
                query
                    .export_filter(AuditScope::Instance)
                    .map(|(filter, _)| filter)
            ),
            ["person_id", "from", "to", "format"]
        );
    }

    // AC: SV-12.7
    #[test]
    fn sv_12_7_a_page_ends_at_the_earlier_of_its_cursor_and_the_last_moment() {
        let cursor_text = |second: u8| format!("2026-12-13T09:30:{second:02}Z_{PERSON_ID}");
        for (second, expected) in [
            (10, AuditCursor::parse(&cursor_text(10))),
            (
                50,
                read_moment("2026-12-13T09:30:30Z").map(AuditCursor::at_moment),
            ),
        ] {
            let query = AuditQuery {
                to: Some("2026-12-13T10:30:30+01:00".to_owned()),
                cursor: Some(cursor_text(second)),
                ..AuditQuery::default()
            };
            let filter = query
                .page_filter(AuditScope::Team)
                .expect("the query is read");
            assert!(expected.is_some());
            assert_eq!(filter.before, expected, "{second}");
        }
    }

    // AC: SV-12.8
    #[test]
    fn sv_12_8_an_export_is_csv_unless_the_query_says_json() {
        for (format, expected) in [
            (None, ExportFormat::Csv),
            (Some("csv"), ExportFormat::Csv),
            (Some("json"), ExportFormat::Json),
        ] {
            let query = AuditQuery {
                format: format.map(str::to_owned),
                ..AuditQuery::default()
            };
            let (filter, read_format) = query
                .export_filter(AuditScope::Team)
                .expect("the query is read");
            assert_eq!(filter, AuditFilter::default());
            assert_eq!(read_format, expected);
        }
    }
}
