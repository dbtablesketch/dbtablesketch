//! How a list of `/v1` is asked for page by page (AP-02.2). A cursor is the position of the last diagram
//! of the page before. It is not signed: it says nothing its reader did not get, and each page is judged
//! anew (AP-02.4).

use std::borrow::Cow;

use axum::extract::Query;
use axum::extract::rejection::QueryRejection;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde::Deserialize;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::error::{AppError, FieldError};
use crate::features::audit::filter::CURSOR_INVALID;
use crate::features::diagrams::repository::DiagramPosition;

/// The most entries of one page.
const MOST_ENTRIES: usize = 100;

/// The entries of a page whose request does not say how many.
const DEFAULT_ENTRY_COUNT: usize = 50;

/// Between the time and the id in a cursor.
const SEPARATOR: char = '_';

const LIMIT_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("limit"),
    code: "limit_invalid",
    message: "Give a whole number from 1 to 100.",
};

/// What a query that cannot be read at all answers with, one that gives a field twice for example.
const QUERY_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("query"),
    code: "query_invalid",
    message: "Give limit and cursor once each.",
};

/// The query of a list, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct PageQuery {
    /// How many entries the page has at most.
    pub limit: Option<String>,
    /// The `next_cursor` of the page before.
    pub cursor: Option<String>,
}

/// Which page to read.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PageRequest {
    /// The position the page comes after, `None` for the first one.
    pub after: Option<DiagramPosition>,
    /// How many entries it has at most.
    pub entry_count: usize,
}

impl PageQuery {
    /// The page a query names; 422 `invalid_fields` with every field that cannot be read.
    pub fn read(query: Result<Query<Self>, QueryRejection>) -> Result<PageRequest, AppError> {
        let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![QUERY_INVALID]))?;
        query.page_request()
    }

    fn page_request(&self) -> Result<PageRequest, AppError> {
        let entry_count = match self.limit.as_deref() {
            None => Ok(DEFAULT_ENTRY_COUNT),
            Some(text) => read_limit(text).ok_or(LIMIT_INVALID),
        };
        let after = match self.cursor.as_deref() {
            None => Ok(None),
            Some(text) => read_cursor(text).map(Some).ok_or(CURSOR_INVALID),
        };
        match (entry_count, after) {
            (Ok(entry_count), Ok(after)) => Ok(PageRequest { after, entry_count }),
            (entry_count, after) => Err(AppError::InvalidFields(
                [entry_count.err(), after.err()]
                    .into_iter()
                    .flatten()
                    .collect(),
            )),
        }
    }
}

fn read_limit(text: &str) -> Option<usize> {
    let entry_count = text.parse().ok()?;
    (1..=MOST_ENTRIES)
        .contains(&entry_count)
        .then_some(entry_count)
}

/// The cursor of this position. A diagram's id may be any text, so both parts are encoded to go into an
/// address as they are.
pub fn cursor_text(position: &DiagramPosition) -> Result<String, AppError> {
    let created_at = position
        .created_at
        .format(&Rfc3339)
        .map_err(AppError::internal)?;
    Ok(URL_SAFE_NO_PAD.encode(format!("{created_at}{SEPARATOR}{}", position.id)))
}

/// The position a cursor names, `None` for a text [`cursor_text`] does not write. PostgreSQL takes no
/// zero byte in a text, so an id with one never reaches the database.
fn read_cursor(text: &str) -> Option<DiagramPosition> {
    let decoded = String::from_utf8(URL_SAFE_NO_PAD.decode(text).ok()?).ok()?;
    let (created_at, id) = decoded.split_once(SEPARATOR)?;
    let position = DiagramPosition {
        created_at: OffsetDateTime::parse(created_at, &Rfc3339).ok()?,
        id: id.to_owned(),
    };
    let is_written_by_the_server = position.created_at.offset().is_utc()
        && !id.contains('\0')
        && cursor_text(&position).ok()? == text;
    is_written_by_the_server.then_some(position)
}

#[cfg(test)]
mod tests {
    use time::Duration;

    use super::*;

    fn page_request(limit: Option<&str>, cursor: Option<&str>) -> Result<PageRequest, Vec<String>> {
        let query = PageQuery {
            limit: limit.map(str::to_owned),
            cursor: cursor.map(str::to_owned),
        };
        query.page_request().map_err(|error| match error {
            AppError::InvalidFields(field_errors) => field_errors
                .into_iter()
                .map(|field_error| field_error.field.into_owned())
                .collect(),
            other => panic!("{other:?} is no refusal of a field"),
        })
    }

    // AC: AP-02.2
    #[test]
    fn ap_02_2_a_limit_is_1_to_100_and_50_without_one() {
        for (limit, entry_count) in [(None, 50), (Some("1"), 1), (Some("100"), 100)] {
            let request = page_request(limit, None).expect("the query is read");
            assert_eq!(request.entry_count, entry_count);
            assert_eq!(request.after, None);
        }
        for limit in ["", "0", "101", "-1", "1.5", "ten", "99999999999999999999"] {
            assert_eq!(
                page_request(Some(limit), None),
                Err(vec!["limit".to_owned()])
            );
        }
        assert_eq!(
            page_request(Some("0"), Some("first")),
            Err(vec!["limit".to_owned(), "cursor".to_owned()])
        );
    }

    // AC: AP-02.2
    #[test]
    fn ap_02_2_a_cursor_reads_back_and_any_other_text_is_refused() {
        for id in [
            "0193b8a0-0000-7000-8000-000000000701",
            "a_b",
            "Shop & Söhne/1",
            "",
        ] {
            for nanoseconds in [0, 500_000_000, 1] {
                let position = DiagramPosition {
                    created_at: OffsetDateTime::UNIX_EPOCH + Duration::nanoseconds(nanoseconds),
                    id: id.to_owned(),
                };
                let text = cursor_text(&position).expect("a cursor has a text");
                assert!(
                    text.bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || b"-_".contains(&byte)),
                    "{text}"
                );
                let request = page_request(None, Some(&text)).expect("the cursor is read");
                assert_eq!(request.after, Some(position));
            }
        }
        let encoded = |text: &str| URL_SAFE_NO_PAD.encode(text);
        for cursor in [
            String::new(),
            "first".to_owned(),
            "1970-01-01T00:00:00Z_some-id".to_owned(),
            encoded("some-id"),
            encoded("yesterday_some-id"),
            encoded("1970-01-01T00:00:00Z"),
            encoded("1970-01-01T00:00:00.500Z_some-id"),
            encoded("1970-01-01T01:00:00+01:00_some-id"),
            encoded("1970-01-01T00:00:00Z_some\0id"),
            format!("{}=", encoded("1970-01-01T00:00:00Z_some-id")),
            URL_SAFE_NO_PAD.encode(b"1970-01-01T00:00:00Z_\xff"),
        ] {
            assert_eq!(
                page_request(None, Some(&cursor)),
                Err(vec!["cursor".to_owned()]),
                "{cursor}"
            );
        }
    }
}
