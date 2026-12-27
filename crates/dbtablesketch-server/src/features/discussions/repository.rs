//! The port the discussions are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::anchor::Anchor;
use crate::error::AppError;
use crate::features::access::level::LevelCheck;

/// Somebody as an answer about a discussion names them: never an email, a level or a team.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Participant {
    /// The account's id.
    pub id: String,
    /// The name the account has now.
    pub name: String,
}

/// A message to store. Not `Debug`, so its text stays out of every log line.
#[derive(Clone)]
pub struct NewMessage {
    /// The id its sender gave it, a UUID v7.
    pub id: String,
    /// The text as typed, already checked.
    pub text: String,
    /// When it was sent.
    pub created_at: OffsetDateTime,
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
    /// Whether the diagram has the anchor's object. It is judged only after a thread sent again was
    /// looked for, which answers also when the object is gone meanwhile.
    pub is_anchor_in_diagram: bool,
    /// Its first message.
    pub first_message: NewMessage,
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
    /// Messages of it in their order.
    pub messages: Vec<StoredMessage>,
}

/// Where the discussions are stored. Each write judges the person's level in its own transaction,
/// refused as [`LevelCheck::judge`] does, and has the diagram's row locked from there on, so two writes
/// on one diagram come one after the other. It raises the diagram's `discussion_count` by one and
/// changes nothing else of the diagram.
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
    ) -> Result<StoredThread, AppError>;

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
    ) -> Result<StoredMessage, AppError>;
}
