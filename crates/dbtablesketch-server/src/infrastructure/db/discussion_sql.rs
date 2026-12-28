//! The statements of the discussions, the same on both databases, and their rows.

use super::{is_unique_violation, read_time};
use crate::error::AppError;
use crate::features::discussions::anchor::Anchor;
use crate::features::discussions::repository::{
    AnchorNumbers, ListedThread, Participant, StoredMessage, StoredThread, ThreadFilter,
    ThreadStatus,
};

/// Counts one more write in the discussions of the diagram `$1`, whose row the transaction holds from
/// then on, and answers the new count. `revision` and `updated_at` stay.
pub(super) const RAISE_COUNT: &str = "UPDATE diagrams SET discussion_count = discussion_count + 1 \
     WHERE id = $1 RETURNING discussion_count";

/// The `discussion_count` of the diagram `$1`.
pub(super) const SELECT_COUNT: &str = "SELECT discussion_count FROM diagrams WHERE id = $1";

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

/// Resolves the thread `$1` at `$2` by the person `$3`, unless it is resolved already.
pub(super) const RESOLVE_THREAD: &str = "UPDATE discussion_threads \
     SET resolved_at = $2, resolved_by = $3 WHERE id = $1 AND resolved_at IS NULL";

/// Opens the thread `$1` again, unless it is open already.
pub(super) const REOPEN_THREAD: &str = "UPDATE discussion_threads \
     SET resolved_at = NULL, resolved_by = NULL WHERE id = $1 AND resolved_at IS NOT NULL";

/// Attaches the thread `$1` to the object `$3` of the kind `$2`. The name its old object had goes.
pub(super) const ATTACH_THREAD: &str = "UPDATE discussion_threads \
     SET anchor_kind = $2, anchor_id = $3, last_anchor_name = NULL WHERE id = $1";

/// The kind and the id of every object of the diagram `$1` that has a thread, open or resolved, also
/// of those that the document lacks.
pub(super) const SELECT_DISCUSSED_OBJECTS: &str = "SELECT DISTINCT anchor_kind, anchor_id \
     FROM discussion_threads WHERE diagram_id = $1 AND anchor_id IS NOT NULL";

/// Keeps the name `$4` for the threads of the object `$3` of the kind `$2` in the diagram `$1`, which
/// is being deleted. It is no write in the discussions, so no count goes up.
pub(super) const KEEP_LAST_NAME: &str = "UPDATE discussion_threads SET last_anchor_name = $4 \
     WHERE diagram_id = $1 AND anchor_kind = $2 AND anchor_id = $3";

/// Gives the message `$1` the text `$2`, changed at `$3`.
pub(super) const CHANGE_TEXT: &str =
    "UPDATE discussion_messages SET text = $2, edited_at = $3 WHERE id = $1";

/// How many messages with a text the thread `$1` has beside the message `$2`.
pub(super) const COUNT_OTHER_TEXTS: &str = "SELECT COUNT(*) FROM discussion_messages \
     WHERE thread_id = $1 AND id <> $2 AND text IS NOT NULL";

/// Takes the text out of the message `$1`, whose row stays.
pub(super) const CLEAR_TEXT: &str =
    "UPDATE discussion_messages SET text = NULL, edited_at = NULL WHERE id = $1";

/// Gives the thread `$1` its place in the list without the message `$2`, which is deleted right after:
/// whoever changes both rows takes the thread's first, as an answer and a deleted account do.
pub(super) const PLACE_WITHOUT_MESSAGE: &str = "UPDATE discussion_threads \
     SET newest_stored_at_count = (SELECT MAX(discussion_messages.stored_at_count) \
     FROM discussion_messages WHERE discussion_messages.thread_id = $1 \
     AND discussion_messages.id <> $2) WHERE id = $1";

/// Deletes the message `$1`.
pub(super) const DELETE_MESSAGE: &str = "DELETE FROM discussion_messages WHERE id = $1";

/// How many messages of the thread `$1` are not by the person `$2`. One of a deleted account is
/// somebody else's.
pub(super) const COUNT_MESSAGES_OF_OTHERS: &str = "SELECT COUNT(*) FROM discussion_messages \
     WHERE thread_id = $1 AND (author_user_id IS NULL OR author_user_id <> $2)";

/// Deletes the thread `$1`; its messages and read marks go by `ON DELETE CASCADE`.
pub(super) const DELETE_THREAD: &str = "DELETE FROM discussion_threads WHERE id = $1";

/// The [`ThreadRow`] of the thread `$1`.
pub(super) const SELECT_THREAD: &str = "SELECT discussion_threads.id, \
     discussion_threads.anchor_kind, discussion_threads.anchor_id, \
     discussion_threads.started_by, starter.name, discussion_threads.created_at, \
     discussion_threads.resolved_by, resolver.name, discussion_threads.resolved_at, \
     discussion_threads.last_anchor_name FROM discussion_threads \
     LEFT JOIN users AS starter ON starter.id = discussion_threads.started_by \
     LEFT JOIN users AS resolver ON resolver.id = discussion_threads.resolved_by \
     WHERE discussion_threads.id = $1";

/// The [`MessageRow`]s of the messages for which the condition holds.
macro_rules! select_messages_sql {
    ($condition:literal) => {
        concat!(
            "SELECT discussion_messages.id, discussion_messages.number, \
             discussion_messages.author_user_id, author.name, discussion_messages.text, \
             discussion_messages.created_at, discussion_messages.edited_at \
             FROM discussion_messages \
             LEFT JOIN users AS author ON author.id = discussion_messages.author_user_id \
             WHERE ",
            $condition
        )
    };
}

/// The [`MessageRow`] of the message `$1`.
pub(super) const SELECT_MESSAGE: &str = select_messages_sql!("discussion_messages.id = $1");

/// The [`MessageRow`]s of the thread `$1` with a number below `$2`, the newest first and at most `$3`.
pub(super) const SELECT_MESSAGE_PAGE: &str = select_messages_sql!(
    "discussion_messages.thread_id = $1 AND discussion_messages.number < $2 \
     ORDER BY discussion_messages.number DESC LIMIT $3"
);

/// The `discussion_count` of the diagram `$1`, and `read_before` of the person `$2` in it, NULL before
/// their first look.
pub(super) const SELECT_READING_POSITION: &str = "SELECT diagrams.discussion_count, \
     diagram_discussion_reads.read_before FROM diagrams \
     LEFT JOIN diagram_discussion_reads ON diagram_discussion_reads.diagram_id = diagrams.id \
     AND diagram_discussion_reads.user_id = $2 WHERE diagrams.id = $1";

/// Makes everything in the diagram `$1` count as read for the person `$2`, unless they have looked at
/// its discussions before.
pub(super) const INSERT_FIRST_LOOK: &str = "INSERT INTO diagram_discussion_reads \
     (diagram_id, user_id, read_before) SELECT id, $2, discussion_count FROM diagrams WHERE id = $1 \
     ON CONFLICT (diagram_id, user_id) DO NOTHING";

/// Makes everything stored in the diagram `$1` up to the count `$3`, or to the diagram's own when that
/// is smaller, count as read for the person `$2`, unless they have read further.
pub(super) const MARK_ALL_READ: &str = "INSERT INTO diagram_discussion_reads \
     (diagram_id, user_id, read_before) SELECT id, $2, \
     CASE WHEN discussion_count < $3 THEN discussion_count ELSE $3 END FROM diagrams WHERE id = $1 \
     ON CONFLICT (diagram_id, user_id) DO UPDATE SET read_before = excluded.read_before \
     WHERE diagram_discussion_reads.read_before < excluded.read_before";

/// Marks the thread `$1` as read up to the number `$3` for the person `$2`, unless they have read
/// further.
pub(super) const MARK_THREAD_READ: &str = "INSERT INTO discussion_reads \
     (thread_id, user_id, last_read_number) VALUES ($1, $2, $3) \
     ON CONFLICT (thread_id, user_id) DO UPDATE SET last_read_number = excluded.last_read_number \
     WHERE discussion_reads.last_read_number < excluded.last_read_number";

/// Whether the thread of the row has a message that the person `$2`, whose `read_before` is `$3`, has
/// not read: by somebody else, whose account may be deleted, and not deleted itself. The thread's
/// newest message is looked at first, which settles most threads without reading any other.
macro_rules! is_unread_sql {
    () => {
        "(discussion_threads.newest_stored_at_count > $3 AND EXISTS ( \
         SELECT 1 FROM discussion_messages \
         WHERE discussion_messages.thread_id = discussion_threads.id \
         AND discussion_messages.number > COALESCE(( \
         SELECT discussion_reads.last_read_number FROM discussion_reads \
         WHERE discussion_reads.thread_id = discussion_threads.id \
         AND discussion_reads.user_id = $2), 0) \
         AND discussion_messages.stored_at_count > $3 \
         AND discussion_messages.text IS NOT NULL \
         AND (discussion_messages.author_user_id IS NULL \
         OR discussion_messages.author_user_id <> $2)))"
    };
}

/// The [`ListedThreadRow`]s of the diagram `$1` for the person of [`is_unread_sql`], whose newest
/// message was stored at a count below `$4`, the newest first and at most `$5`. The beginning is 300
/// characters, which both databases count as code points. The first message is number 1 as long as the
/// thread is there. With `of one object` only those about the object `$7` of the kind `$6`.
macro_rules! list_threads_sql {
    ($status:literal) => {
        list_threads_sql!($status, "")
    };
    ($status:literal, of one object) => {
        list_threads_sql!(
            $status,
            " AND discussion_threads.anchor_kind = $6 AND discussion_threads.anchor_id = $7"
        )
    };
    ($status:literal, $condition:literal) => {
        concat!(
            "SELECT discussion_threads.id, discussion_threads.anchor_kind, \
             discussion_threads.anchor_id, SUBSTR(first_message.text, 1, 300), \
             (SELECT COUNT(*) FROM discussion_messages AS answers \
             WHERE answers.thread_id = discussion_threads.id AND answers.number > 1), \
             newest_message.author_user_id, author.name, newest_message.created_at, ",
            is_unread_sql!(),
            ", discussion_threads.newest_stored_at_count, discussion_threads.last_anchor_name \
             FROM discussion_threads \
             JOIN discussion_messages AS first_message \
             ON first_message.thread_id = discussion_threads.id AND first_message.number = 1 \
             JOIN discussion_messages AS newest_message \
             ON newest_message.thread_id = discussion_threads.id \
             AND newest_message.stored_at_count = discussion_threads.newest_stored_at_count \
             LEFT JOIN users AS author ON author.id = newest_message.author_user_id \
             WHERE discussion_threads.diagram_id = $1 AND discussion_threads.resolved_at ",
            $status,
            $condition,
            " AND discussion_threads.newest_stored_at_count < $4 \
             ORDER BY discussion_threads.newest_stored_at_count DESC LIMIT $5"
        )
    };
}

const LIST_OPEN_THREADS: &str = list_threads_sql!("IS NULL");
const LIST_RESOLVED_THREADS: &str = list_threads_sql!("IS NOT NULL");
const LIST_OPEN_THREADS_OF_OBJECT: &str = list_threads_sql!("IS NULL", of one object);
const LIST_RESOLVED_THREADS_OF_OBJECT: &str = list_threads_sql!("IS NOT NULL", of one object);

/// The list of the threads of this filter, whose object is bound last when it has one. Each has its
/// own statement, so each finds its index.
pub(super) fn list_threads_statement(filter: &ThreadFilter) -> &'static str {
    match (filter.status, &filter.object) {
        (ThreadStatus::Open, None) => LIST_OPEN_THREADS,
        (ThreadStatus::Resolved, None) => LIST_RESOLVED_THREADS,
        (ThreadStatus::Open, Some(_)) => LIST_OPEN_THREADS_OF_OBJECT,
        (ThreadStatus::Resolved, Some(_)) => LIST_RESOLVED_THREADS_OF_OBJECT,
    }
}

/// The [`AnchorNumbersRow`]s of the diagram `$1` for the person of [`is_unread_sql`].
pub(super) const COUNT_THREADS: &str = concat!(
    "SELECT anchor_kind, anchor_id, COUNT(CASE WHEN is_open THEN 1 END), \
     COUNT(CASE WHEN is_open AND is_unread THEN 1 END), COUNT(CASE WHEN is_unread THEN 1 END) \
     FROM (SELECT discussion_threads.anchor_kind, discussion_threads.anchor_id, \
     discussion_threads.resolved_at IS NULL AS is_open, ",
    is_unread_sql!(),
    " AS is_unread FROM discussion_threads WHERE discussion_threads.diagram_id = $1) \
     AS judged_threads GROUP BY anchor_kind, anchor_id ORDER BY anchor_kind, anchor_id"
);

/// A thread's diagram and who started it.
pub(super) type KnownThreadRow = (String, Option<String>);

/// A message's thread, its author and its number.
pub(super) type KnownMessageRow = (String, Option<String>, i64);

/// A thread as [`SELECT_THREAD`] reads it: `id`, `anchor_kind`, `anchor_id`, the starter's id and
/// name, `created_at`, the resolver's id and name, `resolved_at` and `last_anchor_name`.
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

/// A thread as [`list_threads_statement`] reads it: `id`, `anchor_kind`, `anchor_id`, the beginning of
/// its first message, the number of answers, the newest message's author's id and name and its
/// `created_at`, whether it is unread, `newest_stored_at_count` and `last_anchor_name`.
pub(super) type ListedThreadRow = (
    String,
    String,
    Option<String>,
    Option<String>,
    i64,
    Option<String>,
    Option<String>,
    String,
    bool,
    i64,
    Option<String>,
);

/// An anchor as [`COUNT_THREADS`] reads it: `anchor_kind`, `anchor_id`, its open threads, the unread
/// ones of these, and all its unread ones.
pub(super) type AnchorNumbersRow = (String, Option<String>, i64, i64, i64);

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

/// Whether the person wrote it. What a deleted account wrote is by nobody who is there.
pub(super) fn is_by(author: Option<&Participant>, user_id: &str) -> bool {
    author.is_some_and(|author| author.id == user_id)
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
        last_anchor_name,
    ) = row;
    Ok(StoredThread {
        id,
        anchor: stored_anchor(&anchor_kind, anchor_id)?,
        started_by: participant(starter_id, starter_name),
        started_at: read_time(&started_at)?,
        resolved_at: resolved_at.as_deref().map(read_time).transpose()?,
        resolved_by: participant(resolver_id, resolver_name),
        last_anchor_name,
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

/// The thread of a row of the list.
pub(super) fn listed_thread(row: ListedThreadRow) -> Result<ListedThread, AppError> {
    let (
        id,
        anchor_kind,
        anchor_id,
        first_message_beginning,
        answer_count,
        author_id,
        author_name,
        newest_created_at,
        is_unread,
        newest_stored_at_count,
        last_anchor_name,
    ) = row;
    Ok(ListedThread {
        id,
        anchor: stored_anchor(&anchor_kind, anchor_id)?,
        last_anchor_name,
        first_message_beginning,
        answer_count,
        newest_author: participant(author_id, author_name),
        newest_created_at: read_time(&newest_created_at)?,
        is_unread,
        newest_stored_at_count,
    })
}

/// The numbers of a row.
pub(super) fn anchor_numbers(
    (anchor_kind, anchor_id, open_count, unread_open_count, unread_count): AnchorNumbersRow,
) -> Result<AnchorNumbers, AppError> {
    Ok(AnchorNumbers {
        anchor: stored_anchor(&anchor_kind, anchor_id)?,
        open_count,
        unread_open_count,
        unread_count,
    })
}

pub(super) fn stored_anchor(
    anchor_kind: &str,
    anchor_id: Option<String>,
) -> Result<Anchor, AppError> {
    Anchor::from_parts(anchor_kind, anchor_id)
        .ok_or_else(|| AppError::internal("a stored anchor is one of the four"))
}

fn participant(id: Option<String>, name: Option<String>) -> Option<Participant> {
    Some(Participant {
        id: id?,
        name: name?,
    })
}
