//! What the two lists of discussions are asked for: which threads, and where a page begins. A cursor
//! is the place of the last entry of the page before, a count or a number that nothing else ever gets,
//! so what is written between two pages neither repeats an entry nor moves one (DS-02.6).

use std::borrow::Cow;

use serde::Deserialize;

use super::repository::{PagePlace, ThreadStatus};
use crate::error::{AppError, FieldError};
use crate::features::audit::filter::CURSOR_INVALID;

const STATUS_UNKNOWN: FieldError = FieldError {
    field: Cow::Borrowed("status"),
    code: "status_unknown",
    message: "Choose open or resolved.",
};

/// The query of the list of threads, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct ThreadListQuery {
    /// `open` or `resolved`, open without one.
    pub status: Option<String>,
    /// Where the page before ended.
    pub cursor: Option<String>,
}

/// The query of one thread, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct ThreadQuery {
    /// Where the page before ended.
    pub cursor: Option<String>,
}

impl ThreadListQuery {
    /// Which threads to read, one more than `page_entry_count`; 422 `invalid_fields` with every field
    /// that cannot be read.
    pub fn read(&self, page_entry_count: usize) -> Result<(ThreadStatus, PagePlace), AppError> {
        let status = match self.status.as_deref() {
            None => Ok(ThreadStatus::Open),
            Some(text) => ThreadStatus::parse(text).ok_or(STATUS_UNKNOWN),
        };
        let place = read_place(self.cursor.as_deref(), page_entry_count);
        match (status, place) {
            (Ok(status), Ok(place)) => Ok((status, place)),
            (status, place) => Err(AppError::InvalidFields(
                [status.err(), place.err()].into_iter().flatten().collect(),
            )),
        }
    }
}

impl ThreadQuery {
    /// Which messages to read, one more than `page_entry_count`; 422 `invalid_fields` for a cursor that
    /// is none.
    pub fn read(&self, page_entry_count: usize) -> Result<PagePlace, AppError> {
        read_place(self.cursor.as_deref(), page_entry_count)
            .map_err(|field_error| AppError::InvalidFields(vec![field_error]))
    }
}

/// The place a cursor names, the newest entry without one.
fn read_place(cursor: Option<&str>, page_entry_count: usize) -> Result<PagePlace, FieldError> {
    let before = match cursor {
        None => i64::MAX,
        Some(text) => text
            .parse::<i64>()
            .ok()
            .filter(|place| *place > 0)
            .ok_or(CURSOR_INVALID)?,
    };
    Ok(PagePlace {
        before,
        most: i64::try_from(page_entry_count + 1).unwrap_or(i64::MAX),
    })
}

/// Cuts what was read down to one page. Answers the cursor of the next one, `None` on the last.
pub fn end_page<Entry>(
    entries: &mut Vec<Entry>,
    page_entry_count: usize,
    place_of: impl FnOnce(&Entry) -> i64,
) -> Option<String> {
    let has_next_page = entries.len() > page_entry_count;
    entries.truncate(page_entry_count);
    entries
        .last()
        .filter(|_| has_next_page)
        .map(|entry| place_of(entry).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn refused_fields<Answer>(answer: Result<Answer, AppError>) -> Vec<String> {
        match answer {
            Err(AppError::InvalidFields(field_errors)) => field_errors
                .into_iter()
                .map(|field_error| field_error.field.into_owned())
                .collect(),
            _ => Vec::new(),
        }
    }

    // AC: DS-02.6
    #[test]
    fn ds_02_6_a_query_names_the_threads_and_the_place_and_any_other_is_refused() {
        let query = |status: Option<&str>, cursor: Option<&str>| ThreadListQuery {
            status: status.map(str::to_owned),
            cursor: cursor.map(str::to_owned),
        };
        let place = |before: i64| PagePlace { before, most: 51 };
        for (asked, expected) in [
            (query(None, None), (ThreadStatus::Open, place(i64::MAX))),
            (
                query(Some("open"), Some("7")),
                (ThreadStatus::Open, place(7)),
            ),
            (
                query(Some("resolved"), None),
                (ThreadStatus::Resolved, place(i64::MAX)),
            ),
        ] {
            assert_eq!(asked.read(50).expect("the query is read"), expected);
        }
        assert_eq!(
            refused_fields(query(Some("closed"), Some("first")).read(50)),
            ["status", "cursor"]
        );
        for refused_cursor in ["", "0", "-1", "1.5", "9223372036854775808"] {
            let asked = ThreadQuery {
                cursor: Some(refused_cursor.to_owned()),
            };
            assert_eq!(refused_fields(asked.read(100)), ["cursor"]);
        }
    }

    // AC: DS-02.6
    #[test]
    fn ds_02_6_only_a_page_with_more_behind_it_has_a_cursor() {
        let mut entries = vec![9, 7, 4];
        assert_eq!(end_page(&mut entries, 3, |place| *place), None);
        assert_eq!(
            end_page(&mut entries, 2, |place| *place),
            Some("7".to_owned())
        );
        assert_eq!(entries, [9, 7]);
        assert_eq!(end_page(&mut Vec::new(), 2, |place: &i64| *place), None);
    }
}
