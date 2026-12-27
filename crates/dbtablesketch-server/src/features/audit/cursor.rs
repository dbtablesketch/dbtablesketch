//! Where a page of the audit log ends: the time and the id of its last event, so an event written
//! meanwhile neither repeats nor hides another one (SV-12.7).

use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use uuid::Uuid;

use super::filter::read_moment;
use crate::error::AppError;

/// Between the time and the id in the text of a cursor.
const SEPARATOR: char = '_';

/// A place in the log. The newest event comes first, and of two at the same time the one with the
/// higher id.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct AuditCursor {
    /// The time of an event.
    pub at: OffsetDateTime,
    /// Its id.
    pub id: String,
}

impl AuditCursor {
    /// The place that has every event before this moment behind it, and none of the moment itself.
    pub fn at_moment(at: OffsetDateTime) -> Self {
        Self {
            at,
            id: String::new(),
        }
    }

    /// The cursor as the API writes it.
    pub fn to_text(&self) -> Result<String, AppError> {
        let at = self.at.format(&Rfc3339).map_err(AppError::internal)?;
        Ok(format!("{at}{SEPARATOR}{}", self.id))
    }

    /// The cursor this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        let (at, id) = text.split_once(SEPARATOR)?;
        Some(Self {
            at: read_moment(at)?,
            id: Uuid::parse_str(id).ok()?.to_string(),
        })
    }
}

#[cfg(test)]
mod tests {
    use time::Duration;

    use super::*;

    const FIRST_ID: &str = "0193b8a0-0000-7000-8000-000000000001";
    const SECOND_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

    fn cursor(microseconds: i64, id: &str) -> AuditCursor {
        AuditCursor {
            at: OffsetDateTime::UNIX_EPOCH + Duration::microseconds(microseconds),
            id: id.to_owned(),
        }
    }

    // AC: SV-12.7
    #[test]
    fn sv_12_7_a_cursor_reads_back_and_any_other_text_is_none() {
        let written = cursor(1_500_000, FIRST_ID);
        let text = written.to_text().expect("a cursor has a text");
        assert_eq!(AuditCursor::parse(&text), Some(written));
        for text in [
            "",
            "_",
            "1970-01-01T00:00:01Z",
            "1970-01-01T00:00:01Z_",
            "1970-01-01T00:00:01Z_first",
            &format!("yesterday_{FIRST_ID}"),
        ] {
            assert_eq!(AuditCursor::parse(text), None, "{text}");
        }
    }

    // AC: SV-12.7
    #[test]
    fn sv_12_7_cursors_are_in_the_order_of_time_and_then_of_id() {
        let places = [
            AuditCursor::at_moment(OffsetDateTime::UNIX_EPOCH),
            cursor(0, FIRST_ID),
            cursor(0, SECOND_ID),
            cursor(1, FIRST_ID),
        ];
        assert!(places.is_sorted());
    }
}
