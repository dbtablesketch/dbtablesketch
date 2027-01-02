//! The port the discussions are stored behind.

use async_trait::async_trait;
use serde::Serialize;
use time::OffsetDateTime;

use super::anchor::Anchor;
use super::pin::PinPlace;
use crate::error::AppError;
use crate::features::access::level::LevelCheck;

/// Somebody as an answer about a discussion names them: never an email, a level or a team.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Participant {
    /// The account's id.
    pub id: String,
    /// The name the account has now.
    pub name: String,
    /// The id of the photo the account has now, `None` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

/// A message to store. Not `Debug`, so its text stays out of every log line.
#[derive(Clone)]
pub struct NewMessage {
    /// The id its sender gave it, a UUID v7.
    pub id: String,
    /// The text as typed, already checked.
    pub text: String,
    /// Whom the text mentions, by their ids, each once.
    pub mentioned_user_ids: Vec<String>,
    /// When it was sent.
    pub created_at: OffsetDateTime,
}

/// The text a message gets in place of its own. Not `Debug`, so it stays out of every log line.
#[derive(Clone)]
pub struct NewText {
    /// The text as typed, already checked.
    pub text: String,
    /// Whom the text mentions, by their ids, each once.
    pub mentioned_user_ids: Vec<String>,
    /// When it was changed.
    pub changed_at: OffsetDateTime,
}

/// A thread to store with its first message. Not `Debug`, as the message is not.
#[derive(Clone)]
pub struct NewThread {
    /// The id its sender gave it, a UUID v7.
    pub id: String,
    /// The diagram it belongs to.
    pub diagram_id: String,
    /// What it is about.
    pub anchor: Anchor,
    /// Where its pin is; `None` makes it a discussion and not a canvas thread.
    pub pin: Option<PinPlace>,
    /// Whether the diagram has the anchor's object. It is judged only after a thread sent again was
    /// looked for, which answers also when the object is gone meanwhile.
    pub is_anchor_in_diagram: bool,
    /// Its first message.
    pub first_message: NewMessage,
}

/// What to attach a thread to.
#[derive(Clone, Debug)]
pub struct NewAnchor {
    /// What the thread is about from now on.
    pub anchor: Anchor,
    /// Where its pin is from now on, `None` for a discussion.
    pub pin: Option<PinPlace>,
    /// Whether the diagram has the anchor's object. It is judged only after the thread was looked for.
    pub is_in_diagram: bool,
}

/// A stored message. Not `Debug`, so its text stays out of every log line.
#[derive(Clone)]
pub struct StoredMessage {
    /// The message's id.
    pub id: String,
    /// Its place in the thread, never used again.
    pub number: i64,
    /// Who wrote it, `None` when the account is deleted.
    pub author: Option<Participant>,
    /// The text as typed, `None` for a deleted first message.
    pub text: Option<String>,
    /// When it was sent.
    pub created_at: OffsetDateTime,
    /// When its text was last changed, `None` for never.
    pub edited_at: Option<OffsetDateTime>,
    /// Whom the text mentions, in the order of their ids. A deleted account is not among them.
    pub mentions: Vec<Participant>,
}

/// A stored thread with messages of it. Not `Debug`, as the messages are not.
#[derive(Clone)]
pub struct StoredThread {
    /// The thread's id.
    pub id: String,
    /// What it is about.
    pub anchor: Anchor,
    /// Who started it, `None` when the account is deleted.
    pub started_by: Option<Participant>,
    /// When it was started.
    pub started_at: OffsetDateTime,
    /// When it was resolved, `None` while it is open.
    pub resolved_at: Option<OffsetDateTime>,
    /// Who resolved it, `None` while it is open and when the account is deleted.
    pub resolved_by: Option<Participant>,
    /// The name its object had when it was last deleted, `None` for never. It stays when the object
    /// comes back, so it says nothing while the document has the object.
    pub last_anchor_name: Option<String>,
    /// Where its pin is on its object or on the canvas, `None` for a discussion.
    pub pin: Option<PinPlace>,
    /// Where its pin was on the canvas when its object was last deleted, `None` for never. As
    /// `last_anchor_name` it says nothing while the document has the object.
    pub last_spot: Option<PinPlace>,
    /// Messages of it in their order.
    pub messages: Vec<StoredMessage>,
}

/// Whether a thread is open, as the API writes it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ThreadStatus {
    /// Nobody has resolved it, or it was opened again.
    Open,
    /// Somebody resolved it.
    Resolved,
}

impl ThreadStatus {
    /// The status this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        match text {
            "open" => Some(Self::Open),
            "resolved" => Some(Self::Resolved),
            _ => None,
        }
    }
}

/// The two kinds of threads, each with a list and unread numbers of its own (D36). A thread is one or
/// the other from its start.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum ThreadKind {
    /// Without a pin.
    #[default]
    Discussion,
    /// With a pin.
    CanvasThread,
}

impl ThreadKind {
    /// The kind this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        match text {
            "discussion" => Some(Self::Discussion),
            "canvas_thread" => Some(Self::CanvasThread),
            _ => None,
        }
    }

    /// Whether threads of this kind have a pin.
    pub fn has_pin(self) -> bool {
        self == Self::CanvasThread
    }
}

/// Which threads of a diagram the list has.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ThreadFilter {
    /// Only those of this kind.
    pub kind: ThreadKind,
    /// Only those with this status.
    pub status: ThreadStatus,
    /// Only those about this object, which the document may lack; `None` for every thread.
    pub object: Option<Anchor>,
}

/// How far a person has read the discussions of a diagram.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ReadingPosition {
    /// The diagram's `discussion_count`.
    pub discussion_count: i64,
    /// Every message of a discussion stored at a count up to this one counts as read.
    pub read_before: i64,
    /// The same for the messages of canvas threads.
    pub canvas_threads_read_before: i64,
}

impl ReadingPosition {
    /// Up to which count the messages of this kind of threads count as read.
    pub fn read_before_of(&self, kind: ThreadKind) -> i64 {
        match kind {
            ThreadKind::Discussion => self.read_before,
            ThreadKind::CanvasThread => self.canvas_threads_read_before,
        }
    }
}

/// What a write answers, and where it stands among the writes of the diagram's discussions.
#[derive(Clone)]
pub struct StoredWrite<Answer> {
    /// What the write answers.
    pub answer: Answer,
    /// The diagram's `discussion_count` with this write, `None` when it changed nothing.
    pub discussion_count: Option<i64>,
}

/// What deleting a message left of it. Not `Debug`, as a message is not.
#[derive(Clone)]
pub enum DeletedMessage {
    /// Nothing: the message is gone.
    Gone,
    /// Its place, without its text: it is the first one and has answers.
    Emptied(StoredMessage),
    /// Nothing, and the thread is gone with it: no other message had a text.
    GoneWithThread,
}

/// Whose marks decide what is unread.
#[derive(Clone, Copy, Debug)]
pub struct Reader<'a> {
    /// The person.
    pub user_id: &'a str,
    /// Their [`ReadingPosition::read_before_of`] the threads that are read.
    pub read_before: i64,
}

/// Which entries of a list to read: the newest ones before a place.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PagePlace {
    /// Only entries whose place is below this one.
    pub before: i64,
    /// The most to read.
    pub most: i64,
}

/// A thread as the list shows it. Not `Debug`, as it holds the beginning of a text.
#[derive(Clone)]
pub struct ListedThread {
    /// The thread's id.
    pub id: String,
    /// What it is about.
    pub anchor: Anchor,
    /// As [`StoredThread::last_anchor_name`].
    pub last_anchor_name: Option<String>,
    /// As [`StoredThread::pin`].
    pub pin: Option<PinPlace>,
    /// As [`StoredThread::last_spot`].
    pub last_spot: Option<PinPlace>,
    /// The beginning of its first message, `None` when that one is deleted. No mention is cut in two.
    pub first_message_beginning: Option<String>,
    /// Whom that beginning mentions, as [`StoredMessage::mentions`].
    pub first_message_mentions: Vec<Participant>,
    /// How many messages came after the first.
    pub answer_count: i64,
    /// Who wrote its newest message, `None` when the account is deleted.
    pub newest_author: Option<Participant>,
    /// When its newest message was sent.
    pub newest_created_at: OffsetDateTime,
    /// Whether the reader has not seen a message of somebody else in it.
    pub is_unread: bool,
    /// The count its newest message was stored at, which is its place in the list.
    pub newest_stored_at_count: i64,
}

/// A canvas thread as its pin shows it.
#[derive(Clone, Debug, PartialEq)]
pub struct PinnedThread {
    /// The thread's id.
    pub id: String,
    /// What it is about: a connected pin is on this table or group.
    pub anchor: Anchor,
    /// As [`StoredThread::last_anchor_name`].
    pub last_anchor_name: Option<String>,
    /// As [`StoredThread::pin`].
    pub pin: PinPlace,
    /// As [`StoredThread::last_spot`].
    pub last_spot: Option<PinPlace>,
    /// Whether it is open.
    pub status: ThreadStatus,
    /// Who started it, `None` when the account is deleted.
    pub started_by: Option<Participant>,
    /// How many messages came after the first.
    pub answer_count: i64,
    /// Whether the reader has not seen a message of somebody else in it.
    pub is_unread: bool,
}

/// How many discussions one anchor has.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AnchorNumbers {
    /// The anchor.
    pub anchor: Anchor,
    /// Its open discussions.
    pub open_count: i64,
    /// Those of them the reader has not read to the end.
    pub unread_open_count: i64,
    /// Its unread discussions, open or resolved.
    pub unread_count: i64,
}

/// Where the discussions are stored. Each write judges the person's level in its own transaction,
/// refused as [`LevelCheck::judge`] does, and has the diagram's row locked from there on, so two writes
/// on one diagram come one after the other. A write that changes a thread or a message raises the
/// diagram's `discussion_count` by one and answers the new count, and one that finds nothing to change
/// does neither; what a person has read is theirs alone and raises nothing. Neither changes anything
/// else of the diagram. The reads judge no level: whoever calls them has asked.
///
/// A write with a text judges in the same transaction whom it newly mentions, and answers
/// `MentionNotAllowed` for anybody whom [`DiscussionRepository::list_mentionable_people`] does not have.
#[async_trait]
pub trait DiscussionRepository: Send + Sync {
    /// Stores the thread and its first message by the person of `level_check`, and answers it. When it
    /// is that person's own, sent again with the same two ids, it answers the stored one with its
    /// first message and stores nothing. `IdTaken` when anything else has one of the ids, then
    /// `AnchorNotFound` when the diagram lacks the object.
    async fn start_thread(
        &self,
        level_check: LevelCheck<'_>,
        new_thread: NewThread,
    ) -> Result<StoredWrite<StoredThread>, AppError>;

    /// Stores a message by the person of `level_check` at the end of the thread and answers it; a
    /// resolved thread is open again with it (DS-04.2). When it is that person's own of this thread,
    /// sent again, it answers the stored one and stores nothing. `NotFound` when the diagram has no
    /// such thread, `IdTaken` when another message has the id.
    async fn add_message(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        new_message: NewMessage,
    ) -> Result<StoredWrite<StoredMessage>, AppError>;

    /// Resolves the thread for the person of `level_check` at this time, or opens it again, and answers
    /// it without its messages. One that has the status already stays as it is, with the person and the
    /// time that resolved it first (DS-04.3). Its place in the list and what anybody has read stay.
    /// `NotFound` when the diagram has no such thread.
    async fn set_thread_status(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        status: ThreadStatus,
        changed_at: OffsetDateTime,
    ) -> Result<StoredWrite<StoredThread>, AppError>;

    /// Attaches the thread to the anchor, with its pin there, and answers it without its messages. Its
    /// status, its place in the list and what anybody has read stay (DS-05.4), and the last name and
    /// the last spot of its old object go. `NotFound` when the diagram has no such thread,
    /// `InvalidFields` when a canvas thread gets no pin or a discussion one (DS-13.3), then
    /// `AnchorNotFound` when the diagram lacks the object.
    async fn attach_thread(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        new_anchor: NewAnchor,
    ) -> Result<StoredWrite<StoredThread>, AppError>;

    /// Gives the message another text for the person of `level_check`, who has to be its author, and
    /// answers it. The earlier text is kept nowhere, and the text it has already changes nothing.
    /// `NotFound` when the diagram has no such thread or the thread no such message, or a deleted one,
    /// then `Forbidden` when somebody else wrote it.
    async fn change_message(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
        new_text: NewText,
    ) -> Result<StoredWrite<StoredMessage>, AppError>;

    /// Deletes the message for the person of `level_check`; somebody else's needs the level edit, which
    /// is judged in the same transaction. A first message with answers stays without its text, and the
    /// last message that has a text takes the thread along (DS-06.5). The thread's status stays.
    /// `NotFound` as in [`DiscussionRepository::change_message`].
    async fn delete_message(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
    ) -> Result<StoredWrite<DeletedMessage>, AppError>;

    /// Deletes the thread with its messages and everybody's marks for the person of `level_check`. It
    /// needs the level edit unless they started it and every message in it is theirs, both judged in the
    /// same transaction; a message of a deleted account is somebody else's (DS-06.4). `NotFound` when
    /// the diagram has no such thread.
    async fn delete_thread(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
    ) -> Result<StoredWrite<()>, AppError>;

    /// Everybody whom this person may mention in the diagram, by name (DS-09.2): whoever can open it,
    /// without the person themself and without suspended accounts. For a guest only those of them who
    /// have written in its discussions.
    async fn list_mentionable_people(
        &self,
        diagram_id: &str,
        user_id: &str,
    ) -> Result<Vec<Participant>, AppError>;

    /// The diagram's `discussion_count`. `NotFound` when there is no such diagram.
    async fn find_discussion_count(&self, diagram_id: &str) -> Result<i64, AppError>;

    /// How far the person of `level_check` has read in the diagram. The first time they ask, everything
    /// there counts as read from then on, which is stored (DS-03.6), but for what mentions them.
    async fn find_reading_position(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
    ) -> Result<ReadingPosition, AppError>;

    /// The diagram's threads of this filter by their newest message, the newest first. A thread's
    /// place is its `newest_stored_at_count`.
    async fn list_threads(
        &self,
        diagram_id: &str,
        reader: Reader<'_>,
        filter: &ThreadFilter,
        place: PagePlace,
    ) -> Result<Vec<ListedThread>, AppError>;

    /// The thread with the newest messages before the place, which is a message's number, the newest
    /// first. `None` when the diagram has no such thread.
    async fn find_thread(
        &self,
        diagram_id: &str,
        thread_id: &str,
        place: PagePlace,
    ) -> Result<Option<StoredThread>, AppError>;

    /// The numbers of every anchor of the diagram that has a discussion.
    async fn count_threads(
        &self,
        diagram_id: &str,
        reader: Reader<'_>,
    ) -> Result<Vec<AnchorNumbers>, AppError>;

    /// Every canvas thread of the diagram, open or resolved, in the order they were started.
    async fn list_pinned_threads(
        &self,
        diagram_id: &str,
        reader: Reader<'_>,
    ) -> Result<Vec<PinnedThread>, AppError>;

    /// Marks the thread, and what mentions them in it, as read up to this message for the person of
    /// `level_check`, and answers the message's number. `None` when both were read as far already.
    /// `NotFound` when the diagram has no such thread or the thread no such message.
    async fn mark_thread_read(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        thread_id: &str,
        message_id: &str,
    ) -> Result<Option<i64>, AppError>;

    /// Marks every message and every mention in the threads of this kind that was stored up to this
    /// count as read for the person of `level_check`, and none after the diagram's own count. Answers whether that moved their mark: one that is as far already
    /// stays.
    async fn mark_all_read(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        kind: ThreadKind,
        seen_count: i64,
    ) -> Result<bool, AppError>;

    /// The ids of the people whom the message mentions since the write with this count (DS-09.4).
    async fn find_new_mentions(
        &self,
        message_id: &str,
        stored_at_count: i64,
    ) -> Result<Vec<String>, AppError>;

    /// The ids of the people who take part in the thread, each once: who started it, wrote in it or is
    /// mentioned in it, and the owner of a personal diagram (DS-09.4).
    async fn find_participants(&self, thread_id: &str) -> Result<Vec<String>, AppError>;

    /// Whether the message mentions the person since the write with this count and they have not read
    /// it. A deleted message mentions nobody.
    async fn has_unread_mention(
        &self,
        message_id: &str,
        user_id: &str,
        stored_at_count: i64,
    ) -> Result<bool, AppError>;

    /// Claims the message's thread for a mail about this message to the person, and answers whether it
    /// is theirs to send (DS-09.6). It is not when the message is deleted, read or mentions the person,
    /// and while they have not read the thread up to the message that claimed it before. Claiming again
    /// for the same message works.
    async fn claim_reply_mail(&self, message_id: &str, user_id: &str) -> Result<bool, AppError>;

    /// Ends the claim of the message with this number, if the thread is claimed for it.
    async fn give_back_reply_mail(
        &self,
        thread_id: &str,
        user_id: &str,
        message_number: i64,
    ) -> Result<(), AppError>;
}
