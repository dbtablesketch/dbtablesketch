//! The statements of the discussions, the same on both databases, and their rows.

use super::{is_unique_violation, read_time};
use crate::error::AppError;
use crate::features::discussions::anchor::Anchor;
use crate::features::discussions::repository::{Participant, StoredMessage, StoredThread};

/// Counts one more write in the discussions of the diagram `$1`, whose row the transaction holds from
/// then on, and answers the new count. `revision` and `updated_at` stay.
pub(super) const RAISE_COUNT: &str = "UPDATE diagrams SET discussion_count = discussion_count + 1 \
     WHERE id = $1 RETURNING discussion_count";

/// The [`KnownThreadRow`] of the thread `$1` of any diagram.
pub(super) const SELECT_KNOWN_THREAD: &str =
    "SELECT diagram_id, started_by FROM discussion_threads WHERE id = $1";

/// The [`KnownMessageRow`] of the message `$1` of any thread.
pub(super) const SELECT_KNOWN_MESSAGE: &str =
    "SELECT thread_id, author_user_id, number FROM discussion_messages WHERE id = $1";

/// Stores the thread `$1` of the diagram `$2` about the object `$4` of the kind `$3`, started by `$5`
/// at `$6`, with one message, which is stored at the count `$7`.
pub(super) const INSERT_THREAD: &str = "INSERT INTO discussion_threads \
     (id, diagram_id, anchor_kind, anchor_id, started_by, created_at, last_message_number, \
     newest_stored_at_count) VALUES ($1, $2, $3, $4, $5, $6, 1, $7)";

/// Gives the next number to a message of the thread `$1`, stored at the count `$2`, and opens the
/// thread again if it was resolved. Answers the number.
pub(super) const TAKE_NEXT_NUMBER: &str = "UPDATE discussion_threads \
     SET last_message_number = last_message_number + 1, newest_stored_at_count = $2, \
     resolved_at = NULL, resolved_by = NULL WHERE id = $1 RETURNING last_message_number";

/// Stores the message `$1` of the thread `$2` as its number `$3`, written by `$4` with the text `$5`
/// at `$6`, at the count `$7`.
pub(super) const INSERT_MESSAGE: &str = "INSERT INTO discussion_messages \
     (id, thread_id, number, author_user_id, text, created_at, stored_at_count) \
     VALUES ($1, $2, $3, $4, $5, $6, $7)";

/// The [`ThreadRow`] of the thread `$1`.
pub(super) const SELECT_THREAD: &str = "SELECT discussion_threads.id, \
     discussion_threads.anchor_kind, discussion_threads.anchor_id, \
     discussion_threads.started_by, starter.name, discussion_threads.created_at, \
     discussion_threads.resolved_by, resolver.name, discussion_threads.resolved_at \
     FROM discussion_threads \
     LEFT JOIN users AS starter ON starter.id = discussion_threads.started_by \
     LEFT JOIN users AS resolver ON resolver.id = discussion_threads.resolved_by \
     WHERE discussion_threads.id = $1";

/// The [`MessageRow`] of the message `$1`.
pub(super) const SELECT_MESSAGE: &str = "SELECT discussion_messages.id, \
     discussion_messages.number, discussion_messages.author_user_id, author.name, \
     discussion_messages.text, discussion_messages.created_at, discussion_messages.edited_at \
     FROM discussion_messages \
     LEFT JOIN users AS author ON author.id = discussion_messages.author_user_id \
     WHERE discussion_messages.id = $1";

/// A thread's diagram and who started it.
pub(super) type KnownThreadRow = (String, Option<String>);

/// A message's thread, its author and its number.
pub(super) type KnownMessageRow = (String, Option<String>, i64);

/// A thread as [`SELECT_THREAD`] reads it: `id`, `anchor_kind`, `anchor_id`, the starter's id and
/// name, `created_at`, the resolver's id and name, and `resolved_at`.
pub(super) type ThreadRow = (
    String,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
);

/// A message as [`SELECT_MESSAGE`] reads it: `id`, `number`, the author's id and name, `text`,
/// `created_at` and `edited_at`.
pub(super) type MessageRow = (
    String,
    i64,
    Option<String>,
    Option<String>,
    Option<String>,
    String,
    Option<String>,
);

/// Whether a new thread with these two ids is the person's own, sent again; `IdTaken` when anything
/// else has one of them.
pub(super) fn is_thread_sent_again(
    known_thread: Option<KnownThreadRow>,
    known_message: Option<KnownMessageRow>,
    diagram_id: &str,
    thread_id: &str,
    user_id: &str,
) -> Result<bool, AppError> {
    match (known_thread, known_message) {
        (None, None) => Ok(false),
        (Some((known_diagram_id, started_by)), Some((message_thread_id, author_user_id, 1)))
            if known_diagram_id == diagram_id
                && started_by.as_deref() == Some(user_id)
                && message_thread_id == thread_id
                && author_user_id.as_deref() == Some(user_id) =>
        {
            Ok(true)
        }
        _ => Err(AppError::IdTaken),
    }
}

/// Whether a new message with this id is the person's own of this thread, sent again; `IdTaken` when
/// it is any other.
pub(super) fn is_message_sent_again(
    known_message: Option<KnownMessageRow>,
    thread_id: &str,
    user_id: &str,
) -> Result<bool, AppError> {
    match known_message {
        None => Ok(false),
        Some((known_thread_id, author_user_id, _))
            if known_thread_id == thread_id && author_user_id.as_deref() == Some(user_id) =>
        {
            Ok(true)
        }
        Some(_) => Err(AppError::IdTaken),
    }
}

/// The error of an insert: `IdTaken` when a write on another diagram, which this one does not wait
/// for, stored the same id a moment before.
pub(super) fn insert_error(error: sqlx::Error) -> AppError {
    if is_unique_violation(&error) {
        AppError::IdTaken
    } else {
        AppError::internal(error)
    }
}

/// The thread of a row with these messages.
pub(super) fn stored_thread(
    row: ThreadRow,
    messages: Vec<StoredMessage>,
) -> Result<StoredThread, AppError> {
    let (
        id,
        anchor_kind,
        anchor_id,
        starter_id,
        starter_name,
        started_at,
        resolver_id,
        resolver_name,
        resolved_at,
    ) = row;
    Ok(StoredThread {
        id,
        anchor: Anchor::from_parts(&anchor_kind, anchor_id)
            .ok_or_else(|| AppError::internal("a stored anchor is one of the four"))?,
        started_by: participant(starter_id, starter_name),
        started_at: read_time(&started_at)?,
        resolved_at: resolved_at.as_deref().map(read_time).transpose()?,
        resolved_by: participant(resolver_id, resolver_name),
        messages,
    })
}

/// The message of a row.
pub(super) fn stored_message(
    (id, number, author_id, author_name, text, created_at, edited_at): MessageRow,
) -> Result<StoredMessage, AppError> {
    Ok(StoredMessage {
        id,
        number,
        author: participant(author_id, author_name),
        text,
        created_at: read_time(&created_at)?,
        edited_at: edited_at.as_deref().map(read_time).transpose()?,
    })
}

fn participant(id: Option<String>, name: Option<String>) -> Option<Participant> {
    Some(Participant {
        id: id?,
        name: name?,
    })
}
