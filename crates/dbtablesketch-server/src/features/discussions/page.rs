//! What the two lists of discussions are asked for: which threads, and where a page begins. A cursor
//! is the place of the last entry of the page before, a count or a number that nothing else ever gets,
//! so what is written between two pages neither repeats an entry nor moves one (DS-02.6).

use std::borrow::Cow;

use serde::Deserialize;

use super::anchor::Anchor;
use super::repository::{PagePlace, ThreadFilter, ThreadKind, ThreadStatus};
use crate::error::{AppError, FieldError};
use crate::features::audit::filter::CURSOR_INVALID;

const STATUS_UNKNOWN: FieldError = FieldError {
    field: Cow::Borrowed("status"),
    code: "status_unknown",
    message: "Choose open or resolved.",
};

const KIND_UNKNOWN: FieldError = FieldError {
    field: Cow::Borrowed("kind"),
    code: "kind_unknown",
    message: "Choose discussion or canvas_thread.",
};

const ANCHOR_KIND_UNKNOWN: FieldError = FieldError {
    field: Cow::Borrowed("anchor_kind"),
    code: "anchor_kind_unknown",
    message: "Choose table, group or note.",
};

const ANCHOR_KIND_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("anchor_kind"),
    code: "anchor_kind_required",
    message: "Say what kind of object it is.",
};

const ANCHOR_ID_REQUIRED: FieldError = FieldError {
    field: Cow::Borrowed("anchor_id"),
    code: "anchor_id_required",
    message: "Say which object it is.",
};

/// The query of the list of threads, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct ThreadListQuery {
    /// `open` or `resolved`, open without one.
    pub status: Option<String>,
    /// `discussion` or `canvas_thread`, discussions without one.
    pub kind: Option<String>,
    /// `table`, `group` or `note` for the threads of one object, only with `anchor_id`.
    pub anchor_kind: Option<String>,
    /// That object's id, only with `anchor_kind`.
    pub anchor_id: Option<String>,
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
    pub fn read(&self, page_entry_count: usize) -> Result<(ThreadFilter, PagePlace), AppError> {
        let status = match self.status.as_deref() {
            None => Ok(ThreadStatus::Open),
            Some(text) => ThreadStatus::parse(text).ok_or(STATUS_UNKNOWN),
        };
        let kind = read_kind(self.kind.as_deref());
        let place = read_place(self.cursor.as_deref(), page_entry_count);
        match (status, kind, self.read_object(), place) {
            (Ok(status), Ok(kind), Ok(object), Ok(place)) => {
                let filter = ThreadFilter {
                    kind,
                    status,
                    object,
                };
                Ok((filter, place))
            }
            (status, kind, object, place) => Err(AppError::InvalidFields(
                [status.err(), kind.err(), object.err(), place.err()]
                    .into_iter()
                    .flatten()
                    .collect(),
            )),
        }
    }

    /// The one object whose threads are asked for, `None` for those of the whole diagram.
    fn read_object(&self) -> Result<Option<Anchor>, FieldError> {
        match (self.anchor_kind.as_deref(), &self.anchor_id) {
            (None, None) => Ok(None),
            (None, Some(_)) => Err(ANCHOR_KIND_REQUIRED),
            (Some(_), None) => Err(ANCHOR_ID_REQUIRED),
            (Some(kind), Some(id)) => Anchor::from_parts(kind, Some(id.clone()))
                .map(Some)
                .ok_or(ANCHOR_KIND_UNKNOWN),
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

/// The kind of threads a request names, discussions without one: a tab from before there were canvas
/// threads knows nothing else.
pub fn read_kind(kind: Option<&str>) -> Result<ThreadKind, FieldError> {
    kind.map_or(Ok(ThreadKind::default()), |text| {
        ThreadKind::parse(text).ok_or(KIND_UNKNOWN)
    })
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
            ..ThreadListQuery::default()
        };
        let every_thread = |status: ThreadStatus| ThreadFilter {
            kind: ThreadKind::Discussion,
            status,
            object: None,
        };
        let place = |before: i64| PagePlace { before, most: 51 };
        for (asked, expected) in [
            (
                query(None, None),
                (every_thread(ThreadStatus::Open), place(i64::MAX)),
            ),
            (
                query(Some("open"), Some("7")),
                (every_thread(ThreadStatus::Open), place(7)),
            ),
            (
                query(Some("resolved"), None),
                (every_thread(ThreadStatus::Resolved), place(i64::MAX)),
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

    #[test]
    fn the_threads_of_one_object_are_asked_for_by_its_kind_and_id_together() {
        let query = |anchor_kind: Option<&str>, anchor_id: Option<&str>| ThreadListQuery {
            anchor_kind: anchor_kind.map(str::to_owned),
            anchor_id: anchor_id.map(str::to_owned),
            ..ThreadListQuery::default()
        };
        let (filter, _) = query(Some("note"), Some("some-id"))
            .read(50)
            .expect("the query is read");
        let id = "some-id".to_owned();
        assert_eq!(filter.object, Some(Anchor::Note { id }));
        for (anchor_kind, anchor_id, refused_field) in [
            (Some("table"), None, "anchor_id"),
            (None, Some("some-id"), "anchor_kind"),
            (Some("column"), Some("some-id"), "anchor_kind"),
            (Some("diagram"), Some("some-id"), "anchor_kind"),
            (Some("diagram"), None, "anchor_id"),
        ] {
            let refused = query(anchor_kind, anchor_id).read(50);
            assert_eq!(refused_fields(refused), [refused_field]);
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
