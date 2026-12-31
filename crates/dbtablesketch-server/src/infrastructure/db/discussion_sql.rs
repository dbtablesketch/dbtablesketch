//! The statements of the discussions, the same on both databases, and their rows.

use std::collections::HashMap;

use super::{is_unique_violation, read_time};
use crate::error::AppError;
use crate::features::discussions::anchor::Anchor;
use crate::features::discussions::mentions::{mentioned_ids, without_cut_mention};
use crate::features::discussions::pin::PinPlace;
use crate::features::discussions::repository::{
    AnchorNumbers, ListedThread, Participant, PinnedThread, StoredMessage, StoredThread,
    ThreadFilter, ThreadKind, ThreadStatus,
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
/// at `$6`, with one message, which is stored at the count `$7`. Its pin is at `$8` and `$9`, NULL for a
/// discussion.
pub(super) const INSERT_THREAD: &str = "INSERT INTO discussion_threads \
     (id, diagram_id, anchor_kind, anchor_id, started_by, created_at, last_message_number, \
     newest_stored_at_count, pin_x, pin_y) VALUES ($1, $2, $3, $4, $5, $6, 1, $7, $8, $9)";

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

/// Attaches the thread `$1` to the object `$3` of the kind `$2`, with its pin at `$4` and `$5`, NULL for
/// a discussion. The name its old object had goes, and the spot the pin had with it.
pub(super) const ATTACH_THREAD: &str = "UPDATE discussion_threads \
     SET anchor_kind = $2, anchor_id = $3, pin_x = $4, pin_y = $5, last_anchor_name = NULL, \
     last_spot_x = NULL, last_spot_y = NULL WHERE id = $1";

/// The kind and the id of every object of the diagram `$1` that has a thread, open or resolved, also
/// of those that the document lacks.
pub(super) const SELECT_DISCUSSED_OBJECTS: &str = "SELECT DISTINCT anchor_kind, anchor_id \
     FROM discussion_threads WHERE diagram_id = $1 AND anchor_id IS NOT NULL";

/// Keeps the name `$4` for the threads of the object `$3` of the kind `$2` in the diagram `$1`, which
/// is being deleted, and for each pin on it the spot where the canvas showed it (DS-13.2): the object's
/// corner is at `$5` and `$6`, its width `$7` and its height `$8`, and a pin outside of that shows at
/// the nearest edge. Without a pin there is no spot. It is no write in the discussions, so no count goes
/// up.
pub(super) const KEEP_LAST_PLACE: &str = "UPDATE discussion_threads SET last_anchor_name = $4, \
     last_spot_x = $5 + CASE WHEN pin_x < 0 THEN 0 WHEN pin_x > $7 THEN $7 ELSE pin_x END, \
     last_spot_y = $6 + CASE WHEN pin_y < 0 THEN 0 WHEN pin_y > $8 THEN $8 ELSE pin_y END \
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

/// The [`PersonRow`] of everybody the person `$2` may mention in the diagram `$1` (DS-09.2): whoever
/// can open it, but not themself and nobody who is suspended. A guest, who is neither its owner nor in
/// its team, may mention only those who have written in its discussions.
pub(super) const SELECT_MENTIONABLE_PEOPLE: &str = concat!(
    "SELECT users.id, users.name, user_avatars.avatar_id FROM users \
     LEFT JOIN user_avatars ON user_avatars.user_id = users.id WHERE users.id IN (",
    people_with_level_sql!(),
    ") AND users.id <> $2 AND users.suspended_at IS NULL \
     AND (EXISTS (SELECT 1 FROM diagrams \
     LEFT JOIN team_members ON team_members.team_id = diagrams.team_id \
     AND team_members.user_id = $2 \
     WHERE diagrams.id = $1 \
     AND (diagrams.owner_user_id = $2 OR team_members.user_id IS NOT NULL)) \
     OR users.id IN (SELECT discussion_messages.author_user_id FROM discussion_messages \
     JOIN discussion_threads ON discussion_threads.id = discussion_messages.thread_id \
     WHERE discussion_threads.diagram_id = $1 \
     AND discussion_messages.author_user_id IS NOT NULL))"
);

/// Stores that the message `$1` mentions the person `$2` since the count `$3`.
pub(super) const INSERT_MENTION: &str = "INSERT INTO discussion_mentions \
     (message_id, user_id, stored_at_count) VALUES ($1, $2, $3)";

/// The message `$1` mentions the person `$2` no more.
pub(super) const DELETE_MENTION: &str =
    "DELETE FROM discussion_mentions WHERE message_id = $1 AND user_id = $2";

/// The message `$1`, whose text goes, mentions nobody any more.
pub(super) const DELETE_MENTIONS: &str = "DELETE FROM discussion_mentions WHERE message_id = $1";

/// The [`MentionRow`]s of the message `$1`, by the message's id.
pub(super) const SELECT_MENTIONS: &str = "SELECT discussion_mentions.message_id, users.id, users.name, \
     user_avatars.avatar_id \
     FROM discussion_mentions JOIN users ON users.id = discussion_mentions.user_id \
     LEFT JOIN user_avatars ON user_avatars.user_id = users.id \
     WHERE discussion_mentions.message_id = $1 ORDER BY users.id";

/// The [`MentionRow`]s of the messages of [`SELECT_MESSAGE_PAGE`], which takes the same values, by the
/// messages' ids.
pub(super) const SELECT_MENTIONS_OF_PAGE: &str = "SELECT discussion_mentions.message_id, users.id, \
     users.name, user_avatars.avatar_id \
     FROM discussion_mentions JOIN users ON users.id = discussion_mentions.user_id \
     LEFT JOIN user_avatars ON user_avatars.user_id = users.id \
     WHERE discussion_mentions.message_id IN (SELECT id FROM discussion_messages \
     WHERE thread_id = $1 AND number < $2 ORDER BY number DESC LIMIT $3) ORDER BY users.id";

/// The [`MentionRow`]s of the first messages of the diagram `$1`, by their threads' ids, for the
/// threads whose place in the list is from `$2` to `$3`.
pub(super) const SELECT_MENTIONS_OF_LIST: &str = "SELECT discussion_threads.id, users.id, users.name, \
     user_avatars.avatar_id \
     FROM discussion_threads JOIN discussion_messages \
     ON discussion_messages.thread_id = discussion_threads.id AND discussion_messages.number = 1 \
     JOIN discussion_mentions ON discussion_mentions.message_id = discussion_messages.id \
     JOIN users ON users.id = discussion_mentions.user_id \
     LEFT JOIN user_avatars ON user_avatars.user_id = users.id \
     WHERE discussion_threads.diagram_id = $1 \
     AND discussion_threads.newest_stored_at_count BETWEEN $2 AND $3 ORDER BY users.id";

/// The person `$2` has read what mentions them in the thread `$1` up to the message with the number `$3`.
pub(super) const MARK_MENTIONS_READ: &str = "UPDATE discussion_mentions SET is_read = TRUE \
     WHERE user_id = $2 AND NOT is_read AND message_id IN (SELECT id FROM discussion_messages \
     WHERE thread_id = $1 AND number <= $3)";

/// The person `$2` has read what mentioned them in the diagram `$1` up to the count `$3`, in its canvas
/// threads when `$4` is true and in its discussions when it is false.
pub(super) const MARK_ALL_MENTIONS_READ: &str = "UPDATE discussion_mentions SET is_read = TRUE \
     WHERE user_id = $2 AND NOT is_read AND stored_at_count <= $3 \
     AND message_id IN (SELECT discussion_messages.id FROM discussion_messages \
     JOIN discussion_threads ON discussion_threads.id = discussion_messages.thread_id \
     WHERE discussion_threads.diagram_id = $1 AND (discussion_threads.pin_x IS NOT NULL) = $4)";

/// The [`ThreadRow`] of the thread `$1`.
pub(super) const SELECT_THREAD: &str = "SELECT discussion_threads.id, \
     discussion_threads.anchor_kind, discussion_threads.anchor_id, \
     discussion_threads.started_by, starter.name, starter_avatar.avatar_id, \
     discussion_threads.created_at, \
     discussion_threads.resolved_by, resolver.name, resolver_avatar.avatar_id, \
     discussion_threads.resolved_at, \
     discussion_threads.last_anchor_name, discussion_threads.pin_x, discussion_threads.pin_y, \
     discussion_threads.last_spot_x, discussion_threads.last_spot_y FROM discussion_threads \
     LEFT JOIN users AS starter ON starter.id = discussion_threads.started_by \
     LEFT JOIN users AS resolver ON resolver.id = discussion_threads.resolved_by \
     LEFT JOIN user_avatars AS starter_avatar ON starter_avatar.user_id = starter.id \
     LEFT JOIN user_avatars AS resolver_avatar ON resolver_avatar.user_id = resolver.id \
     WHERE discussion_threads.id = $1";

/// The [`MessageRow`]s of the messages for which the condition holds.
macro_rules! select_messages_sql {
    ($condition:literal) => {
        concat!(
            "SELECT discussion_messages.id, discussion_messages.number, \
             discussion_messages.author_user_id, author.name, author_avatar.avatar_id, \
             discussion_messages.text, \
             discussion_messages.created_at, discussion_messages.edited_at \
             FROM discussion_messages \
             LEFT JOIN users AS author ON author.id = discussion_messages.author_user_id \
             LEFT JOIN user_avatars AS author_avatar ON author_avatar.user_id = author.id \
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

/// The [`ReadingPositionRow`] of the person `$2` in the diagram `$1`.
pub(super) const SELECT_READING_POSITION: &str = "SELECT diagrams.discussion_count, \
     diagram_discussion_reads.read_before, diagram_discussion_reads.canvas_threads_read_before \
     FROM diagrams \
     LEFT JOIN diagram_discussion_reads ON diagram_discussion_reads.diagram_id = diagrams.id \
     AND diagram_discussion_reads.user_id = $2 WHERE diagrams.id = $1";

/// Makes everything in the diagram `$1` count as read for the person `$2`, unless they have looked at
/// its discussions before.
pub(super) const INSERT_FIRST_LOOK: &str = "INSERT INTO diagram_discussion_reads \
     (diagram_id, user_id, read_before, canvas_threads_read_before) \
     SELECT id, $2, discussion_count, discussion_count FROM diagrams WHERE id = $1 \
     ON CONFLICT (diagram_id, user_id) DO NOTHING";

/// Makes everything stored in the threads of one kind in the diagram `$1` up to the count `$3`, or to
/// the diagram's own when that is smaller, count as read for the person `$2`, unless they have read
/// further. The mark of the other kind stays; before a first look it is what that would store.
macro_rules! mark_all_read_sql {
    ($marked:literal, $other:literal) => {
        concat!(
            "INSERT INTO diagram_discussion_reads (diagram_id, user_id, ",
            $marked,
            ", ",
            $other,
            ") SELECT id, $2, \
             CASE WHEN discussion_count < $3 THEN discussion_count ELSE $3 END, discussion_count \
             FROM diagrams WHERE id = $1 \
             ON CONFLICT (diagram_id, user_id) DO UPDATE SET ",
            $marked,
            " = excluded.",
            $marked,
            " WHERE diagram_discussion_reads.",
            $marked,
            " < excluded.",
            $marked
        )
    };
}

/// The statement of [`mark_all_read_sql`] for the threads of this kind.
pub(super) fn mark_all_read_statement(kind: ThreadKind) -> &'static str {
    match kind {
        ThreadKind::Discussion => mark_all_read_sql!("read_before", "canvas_threads_read_before"),
        ThreadKind::CanvasThread => {
            mark_all_read_sql!("canvas_threads_read_before", "read_before")
        }
    }
}

/// Marks the thread `$1` as read up to the number `$3` for the person `$2`, unless they have read
/// further.
pub(super) const MARK_THREAD_READ: &str = "INSERT INTO discussion_reads \
     (thread_id, user_id, last_read_number) VALUES ($1, $2, $3) \
     ON CONFLICT (thread_id, user_id) DO UPDATE SET last_read_number = excluded.last_read_number \
     WHERE discussion_reads.last_read_number < excluded.last_read_number";

/// Whom the message `$1` mentions since the write with the count `$2`.
pub(super) const SELECT_NEW_MENTIONS: &str = "SELECT user_id FROM discussion_mentions \
     WHERE message_id = $1 AND stored_at_count = $2 ORDER BY user_id";

/// Everybody who takes part in the thread `$1`, each once (DS-09.4).
pub(super) const SELECT_PARTICIPANTS: &str = "SELECT started_by FROM discussion_threads \
     WHERE id = $1 AND started_by IS NOT NULL \
     UNION SELECT author_user_id FROM discussion_messages \
     WHERE thread_id = $1 AND author_user_id IS NOT NULL \
     UNION SELECT discussion_mentions.user_id FROM discussion_mentions \
     JOIN discussion_messages ON discussion_messages.id = discussion_mentions.message_id \
     WHERE discussion_messages.thread_id = $1 \
     UNION SELECT diagrams.owner_user_id FROM diagrams \
     JOIN discussion_threads ON discussion_threads.diagram_id = diagrams.id \
     WHERE discussion_threads.id = $1 AND diagrams.owner_user_id IS NOT NULL";

/// How many unread mentions of the person `$2` the message `$1` has since the write with the count
/// `$3`: one or none.
pub(super) const COUNT_UNREAD_MENTION: &str = "SELECT COUNT(*) FROM discussion_mentions \
     WHERE message_id = $1 AND user_id = $2 AND stored_at_count = $3 AND NOT is_read";

/// Claims the thread of the message `$1` for a mail about it to the person `$2` (DS-09.6), when the
/// message has a text, does not mention them and is unread. An earlier claim holds as long as a message
/// up to the one it is for is unread, so reading ends it without a write of its own, and so does
/// deleting what was unread.
pub(super) const CLAIM_REPLY_MAIL: &str = "INSERT INTO discussion_reads \
     (thread_id, user_id, last_read_number, reply_mailed_number) \
     SELECT discussion_messages.thread_id, $2, 0, discussion_messages.number \
     FROM discussion_messages \
     JOIN discussion_threads ON discussion_threads.id = discussion_messages.thread_id \
     WHERE discussion_messages.id = $1 AND discussion_messages.text IS NOT NULL \
     AND discussion_messages.number > COALESCE(( \
     SELECT known_reads.last_read_number FROM discussion_reads AS known_reads \
     WHERE known_reads.thread_id = discussion_messages.thread_id \
     AND known_reads.user_id = $2), 0) \
     AND discussion_messages.stored_at_count > COALESCE(( \
     SELECT CASE WHEN discussion_threads.pin_x IS NULL THEN diagram_discussion_reads.read_before \
     ELSE diagram_discussion_reads.canvas_threads_read_before END FROM diagram_discussion_reads \
     WHERE diagram_discussion_reads.diagram_id = discussion_threads.diagram_id \
     AND diagram_discussion_reads.user_id = $2), 0) \
     AND NOT EXISTS (SELECT 1 FROM discussion_mentions \
     WHERE discussion_mentions.message_id = $1 AND discussion_mentions.user_id = $2) \
     ON CONFLICT (thread_id, user_id) DO UPDATE \
     SET reply_mailed_number = excluded.reply_mailed_number \
     WHERE discussion_reads.reply_mailed_number IS NULL \
     OR discussion_reads.reply_mailed_number = excluded.reply_mailed_number \
     OR NOT EXISTS (SELECT 1 FROM discussion_messages AS mailed_messages \
     JOIN discussion_threads AS mailed_threads ON mailed_threads.id = mailed_messages.thread_id \
     WHERE mailed_messages.thread_id = discussion_reads.thread_id \
     AND mailed_messages.number > discussion_reads.last_read_number \
     AND mailed_messages.number <= discussion_reads.reply_mailed_number \
     AND mailed_messages.text IS NOT NULL \
     AND (mailed_messages.author_user_id IS NULL OR mailed_messages.author_user_id <> $2) \
     AND mailed_messages.stored_at_count > COALESCE(( \
     SELECT CASE WHEN mailed_threads.pin_x IS NULL THEN mailed_reads.read_before \
     ELSE mailed_reads.canvas_threads_read_before END FROM diagram_discussion_reads AS mailed_reads \
     WHERE mailed_reads.diagram_id = mailed_threads.diagram_id \
     AND mailed_reads.user_id = $2), 0))";

/// Ends the claim of the person `$2` on the thread `$1` for the message with the number `$3`.
pub(super) const GIVE_BACK_REPLY_MAIL: &str = "UPDATE discussion_reads \
     SET reply_mailed_number = NULL \
     WHERE thread_id = $1 AND user_id = $2 AND reply_mailed_number = $3";

/// Whether the thread of the row has a message that the person `$2`, whose mark for its kind is `$3`, has
/// not read: by somebody else, whose account may be deleted, and not deleted itself. The thread's
/// newest message is looked at first, which settles most threads without reading any other. What mentions
/// the person has a mark of its own: it can be older than their first look or come with a change.
macro_rules! is_unread_sql {
    () => {
        "((discussion_threads.newest_stored_at_count > $3 AND EXISTS ( \
         SELECT 1 FROM discussion_messages \
         WHERE discussion_messages.thread_id = discussion_threads.id \
         AND discussion_messages.number > COALESCE(( \
         SELECT discussion_reads.last_read_number FROM discussion_reads \
         WHERE discussion_reads.thread_id = discussion_threads.id \
         AND discussion_reads.user_id = $2), 0) \
         AND discussion_messages.stored_at_count > $3 \
         AND discussion_messages.text IS NOT NULL \
         AND (discussion_messages.author_user_id IS NULL \
         OR discussion_messages.author_user_id <> $2))) \
         OR discussion_threads.id IN (SELECT mentioning_messages.thread_id \
         FROM discussion_mentions JOIN discussion_messages AS mentioning_messages \
         ON mentioning_messages.id = discussion_mentions.message_id \
         WHERE discussion_mentions.user_id = $2 AND NOT discussion_mentions.is_read))"
    };
}

/// The [`ListedThreadRow`]s of the diagram `$1` for the person of [`is_unread_sql`], whose newest
/// message was stored at a count below `$4`, the newest first and at most `$5`. The beginning is 300
/// characters (`BEGINNING_CHARACTER_COUNT`), which both databases count as code points. The first message is number 1 as long as the
/// thread is there. They are canvas threads when `$6` is true and discussions when it is false. With
/// `of one object` only those about the object `$8` of the kind `$7`.
macro_rules! list_threads_sql {
    ($status:literal) => {
        list_threads_sql!($status, "")
    };
    ($status:literal, of one object) => {
        list_threads_sql!(
            $status,
            " AND discussion_threads.anchor_kind = $7 AND discussion_threads.anchor_id = $8"
        )
    };
    ($status:literal, $condition:literal) => {
        concat!(
            "SELECT discussion_threads.id, discussion_threads.anchor_kind, \
             discussion_threads.anchor_id, SUBSTR(first_message.text, 1, 300), \
             (SELECT COUNT(*) FROM discussion_messages AS answers \
             WHERE answers.thread_id = discussion_threads.id AND answers.number > 1), \
             newest_message.author_user_id, author.name, author_avatar.avatar_id, \
             newest_message.created_at, ",
            is_unread_sql!(),
            ", discussion_threads.newest_stored_at_count, discussion_threads.last_anchor_name, \
             discussion_threads.pin_x, discussion_threads.pin_y, \
             discussion_threads.last_spot_x, discussion_threads.last_spot_y \
             FROM discussion_threads \
             JOIN discussion_messages AS first_message \
             ON first_message.thread_id = discussion_threads.id AND first_message.number = 1 \
             JOIN discussion_messages AS newest_message \
             ON newest_message.thread_id = discussion_threads.id \
             AND newest_message.stored_at_count = discussion_threads.newest_stored_at_count \
             LEFT JOIN users AS author ON author.id = newest_message.author_user_id \
             LEFT JOIN user_avatars AS author_avatar ON author_avatar.user_id = author.id \
             WHERE discussion_threads.diagram_id = $1 AND discussion_threads.resolved_at ",
            $status,
            $condition,
            " AND (discussion_threads.pin_x IS NOT NULL) = $6 \
             AND discussion_threads.newest_stored_at_count < $4 \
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

/// The [`AnchorNumbersRow`]s of the discussions of the diagram `$1` for the person of
/// [`is_unread_sql`].
pub(super) const COUNT_THREADS: &str = concat!(
    "SELECT anchor_kind, anchor_id, COUNT(CASE WHEN is_open THEN 1 END), \
     COUNT(CASE WHEN is_open AND is_unread THEN 1 END), COUNT(CASE WHEN is_unread THEN 1 END) \
     FROM (SELECT discussion_threads.anchor_kind, discussion_threads.anchor_id, \
     discussion_threads.resolved_at IS NULL AS is_open, ",
    is_unread_sql!(),
    " AS is_unread FROM discussion_threads WHERE discussion_threads.diagram_id = $1 \
     AND discussion_threads.pin_x IS NULL) \
     AS judged_threads GROUP BY anchor_kind, anchor_id ORDER BY anchor_kind, anchor_id"
);

/// The [`PinnedThreadRow`]s of the diagram `$1` for the person of [`is_unread_sql`], in the order they
/// were started: the ids are UUIDs v7.
pub(super) const LIST_PINNED_THREADS: &str = concat!(
    "SELECT discussion_threads.id, discussion_threads.anchor_kind, discussion_threads.anchor_id, \
     discussion_threads.last_anchor_name, discussion_threads.pin_x, discussion_threads.pin_y, \
     discussion_threads.last_spot_x, discussion_threads.last_spot_y, \
     discussion_threads.resolved_at IS NOT NULL, discussion_threads.started_by, starter.name, \
     starter_avatar.avatar_id, \
     (SELECT COUNT(*) FROM discussion_messages AS answers \
     WHERE answers.thread_id = discussion_threads.id AND answers.number > 1), ",
    is_unread_sql!(),
    " FROM discussion_threads \
     LEFT JOIN users AS starter ON starter.id = discussion_threads.started_by \
     LEFT JOIN user_avatars AS starter_avatar ON starter_avatar.user_id = starter.id \
     WHERE discussion_threads.diagram_id = $1 AND discussion_threads.pin_x IS NOT NULL \
     ORDER BY discussion_threads.id"
);

/// The diagram's `discussion_count`, and the person's `read_before` and `canvas_threads_read_before`, both
/// NULL before their first look.
pub(super) type ReadingPositionRow = (i64, Option<i64>, Option<i64>);

/// A thread's diagram and who started it.
pub(super) type KnownThreadRow = (String, Option<String>);

/// A message's thread, its author and its number.
pub(super) type KnownMessageRow = (String, Option<String>, i64);

/// A thread as [`SELECT_THREAD`] reads it: `id`, `anchor_kind`, `anchor_id`, the starter's id,
/// name and photo, `created_at`, the resolver's id, name and photo, `resolved_at`,
/// `last_anchor_name`, `pin_x`, `pin_y`, `last_spot_x` and `last_spot_y`. A row has at most 16
/// columns.
pub(super) type ThreadRow = (
    String,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<f64>,
    Option<f64>,
    Option<f64>,
    Option<f64>,
);

/// A message as [`SELECT_MESSAGE`] reads it: `id`, `number`, the author's id, name and photo,
/// `text`, `created_at` and `edited_at`.
pub(super) type MessageRow = (
    String,
    i64,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    String,
    Option<String>,
);

/// Somebody's id, their name and the id of their photo.
pub(super) type PersonRow = (String, String, Option<String>);

/// Somebody who is mentioned: the id of the message or the thread it is in, their id, their name and the
/// id of their photo.
pub(super) type MentionRow = (String, String, String, Option<String>);

/// A thread as [`list_threads_statement`] reads it: `id`, `anchor_kind`, `anchor_id`, the beginning of
/// its first message, the number of answers, the newest message's author's id, name and photo and
/// its `created_at`, whether it is unread, `newest_stored_at_count`, `last_anchor_name`, `pin_x`,
/// `pin_y`, `last_spot_x` and `last_spot_y`. A row has at most 16 columns.
pub(super) type ListedThreadRow = (
    String,
    String,
    Option<String>,
    Option<String>,
    i64,
    Option<String>,
    Option<String>,
    Option<String>,
    String,
    bool,
    i64,
    Option<String>,
    Option<f64>,
    Option<f64>,
    Option<f64>,
    Option<f64>,
);

/// A canvas thread as [`LIST_PINNED_THREADS`] reads it: `id`, `anchor_kind`, `anchor_id`,
/// `last_anchor_name`, `pin_x`, `pin_y`, `last_spot_x`, `last_spot_y`, whether it is resolved, the
/// starter's id, name and photo, the number of answers and whether it is unread.
pub(super) type PinnedThreadRow = (
    String,
    String,
    Option<String>,
    Option<String>,
    f64,
    f64,
    Option<f64>,
    Option<f64>,
    bool,
    Option<String>,
    Option<String>,
    Option<String>,
    i64,
    bool,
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

/// The error of storing a mention: `MentionNotAllowed` when the account was deleted a moment before.
pub(super) fn mention_error(error: sqlx::Error) -> AppError {
    let is_person_gone = error
        .as_database_error()
        .is_some_and(|database_error| database_error.is_foreign_key_violation());
    if is_person_gone {
        AppError::MentionNotAllowed
    } else {
        AppError::internal(error)
    }
}

/// Whether a claim was stored. It was not when the thread or the account was deleted a moment before.
pub(super) fn is_reply_mail_claimed(stored: Result<u64, sqlx::Error>) -> Result<bool, AppError> {
    match stored {
        Ok(row_count) => Ok(row_count > 0),
        Err(sqlx::Error::Database(error)) if error.is_foreign_key_violation() => Ok(false),
        Err(error) => Err(AppError::internal(error)),
    }
}

/// The mentioned people who are not among those the message mentioned already.
pub(super) fn new_mentions<'a>(
    mentioned_user_ids: &'a [String],
    known: &[Participant],
) -> Vec<&'a str> {
    mentioned_user_ids
        .iter()
        .map(String::as_str)
        .filter(|user_id| !known.iter().any(|person| person.id == *user_id))
        .collect()
}

/// Refuses with `MentionNotAllowed` when somebody is mentioned who is not among these people. It says
/// nothing of who it is or why.
pub(super) fn check_mentions(
    mentioned_user_ids: &[&str],
    mentionable_people: &[PersonRow],
) -> Result<(), AppError> {
    let is_allowed = mentioned_user_ids
        .iter()
        .all(|user_id| mentionable_people.iter().any(|(id, ..)| id == user_id));
    if is_allowed {
        Ok(())
    } else {
        Err(AppError::MentionNotAllowed)
    }
}

/// The people of rows of [`SELECT_MENTIONABLE_PEOPLE`] by their names.
pub(super) fn people_by_name(rows: Vec<PersonRow>) -> Vec<Participant> {
    let mut people: Vec<_> = rows
        .into_iter()
        .map(|(id, name, avatar_id)| Participant {
            id,
            name,
            avatar_id,
        })
        .collect();
    people.sort_by_cached_key(|person| (person.name.to_lowercase(), person.id.clone()));
    people
}

/// The mentioned people of the rows, by the id each row begins with.
fn mentions_by_id(rows: Vec<MentionRow>) -> HashMap<String, Vec<Participant>> {
    let mut mentions: HashMap<String, Vec<Participant>> = HashMap::new();
    for (place_id, id, name, avatar_id) in rows {
        let people = mentions.entry(place_id).or_default();
        people.push(Participant {
            id,
            name,
            avatar_id,
        });
    }
    mentions
}

/// The messages with the people they mention.
pub(super) fn with_mentions(
    mut messages: Vec<StoredMessage>,
    rows: Vec<MentionRow>,
) -> Vec<StoredMessage> {
    let mut mentions = mentions_by_id(rows);
    for message in &mut messages {
        message.mentions = mentions.remove(&message.id).unwrap_or_default();
    }
    messages
}

/// The lowest and the highest place of the threads in the list, `None` when the beginning of no first
/// message mentions anybody.
pub(super) fn places_with_mentions(threads: &[ListedThread]) -> Option<(i64, i64)> {
    let has_mention = threads.iter().any(|thread| {
        let beginning = thread.first_message_beginning.as_deref();
        beginning.is_some_and(|text| !mentioned_ids(text).is_empty())
    });
    if !has_mention {
        return None;
    }
    let places = threads.iter().map(|thread| thread.newest_stored_at_count);
    Some((places.clone().min()?, places.max()?))
}

/// The threads of the list with the people whom the beginnings of their first messages mention.
pub(super) fn with_first_mentions(
    mut threads: Vec<ListedThread>,
    rows: Vec<MentionRow>,
) -> Vec<ListedThread> {
    let mut mentions = mentions_by_id(rows);
    for thread in &mut threads {
        let beginning = thread.first_message_beginning.as_deref();
        let shown_ids = mentioned_ids(beginning.unwrap_or_default());
        let mut people = mentions.remove(&thread.id).unwrap_or_default();
        people.retain(|person| shown_ids.contains(&person.id));
        thread.first_message_mentions = people;
    }
    threads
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
        starter_avatar_id,
        started_at,
        resolver_id,
        resolver_name,
        resolver_avatar_id,
        resolved_at,
        last_anchor_name,
        pin_x,
        pin_y,
        last_spot_x,
        last_spot_y,
    ) = row;
    Ok(StoredThread {
        id,
        anchor: stored_anchor(&anchor_kind, anchor_id)?,
        started_by: participant(starter_id, starter_name, starter_avatar_id),
        started_at: read_time(&started_at)?,
        resolved_at: resolved_at.as_deref().map(read_time).transpose()?,
        resolved_by: participant(resolver_id, resolver_name, resolver_avatar_id),
        last_anchor_name,
        pin: pin_place(pin_x, pin_y),
        last_spot: pin_place(last_spot_x, last_spot_y),
        messages,
    })
}

/// The message of a row, without the people it mentions.
pub(super) fn stored_message(
    (id, number, author_id, author_name, author_avatar_id, text, created_at, edited_at): MessageRow,
) -> Result<StoredMessage, AppError> {
    Ok(StoredMessage {
        id,
        number,
        author: participant(author_id, author_name, author_avatar_id),
        text,
        created_at: read_time(&created_at)?,
        edited_at: edited_at.as_deref().map(read_time).transpose()?,
        mentions: Vec::new(),
    })
}

/// The thread of a row of the list, without the people its first message mentions.
pub(super) fn listed_thread(row: ListedThreadRow) -> Result<ListedThread, AppError> {
    let (
        id,
        anchor_kind,
        anchor_id,
        first_message_beginning,
        answer_count,
        author_id,
        author_name,
        author_avatar_id,
        newest_created_at,
        is_unread,
        newest_stored_at_count,
        last_anchor_name,
        pin_x,
        pin_y,
        last_spot_x,
        last_spot_y,
    ) = row;
    Ok(ListedThread {
        id,
        anchor: stored_anchor(&anchor_kind, anchor_id)?,
        last_anchor_name,
        pin: pin_place(pin_x, pin_y),
        last_spot: pin_place(last_spot_x, last_spot_y),
        first_message_beginning: first_message_beginning.map(without_cut_mention),
        first_message_mentions: Vec::new(),
        answer_count,
        newest_author: participant(author_id, author_name, author_avatar_id),
        newest_created_at: read_time(&newest_created_at)?,
        is_unread,
        newest_stored_at_count,
    })
}

/// The canvas thread of a row.
pub(super) fn pinned_thread(row: PinnedThreadRow) -> Result<PinnedThread, AppError> {
    let (
        id,
        anchor_kind,
        anchor_id,
        last_anchor_name,
        pin_x,
        pin_y,
        last_spot_x,
        last_spot_y,
        is_resolved,
        starter_id,
        starter_name,
        starter_avatar_id,
        answer_count,
        is_unread,
    ) = row;
    Ok(PinnedThread {
        id,
        anchor: stored_anchor(&anchor_kind, anchor_id)?,
        last_anchor_name,
        pin: PinPlace { x: pin_x, y: pin_y },
        last_spot: pin_place(last_spot_x, last_spot_y),
        status: if is_resolved {
            ThreadStatus::Resolved
        } else {
            ThreadStatus::Open
        },
        started_by: participant(starter_id, starter_name, starter_avatar_id),
        answer_count,
        is_unread,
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

fn pin_place(x: Option<f64>, y: Option<f64>) -> Option<PinPlace> {
    Some(PinPlace { x: x?, y: y? })
}

fn participant(
    id: Option<String>,
    name: Option<String>,
    avatar_id: Option<String>,
) -> Option<Participant> {
    Some(Participant {
        id: id?,
        name: name?,
        avatar_id,
    })
}
