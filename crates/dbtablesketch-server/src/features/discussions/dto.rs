//! The wire shapes of discussions. None is `Debug` that holds a text, so no text reaches a log line by
//! accident.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use serde_json::value::RawValue;
use time::OffsetDateTime;

use super::anchor::Anchor;
use super::pin::PinPlace;
use super::repository::{
    AnchorNumbers, ListedThread, Participant, PinnedThread, StoredMessage, StoredThread,
    ThreadStatus,
};
use super::service::{DiscussionSummary, ThreadListPage, ThreadPage};
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// `POST /api/diagrams/{diagram_id}/discussions`'s body (DS-01.1). A missing text counts as empty.
#[derive(Deserialize)]
pub struct StartThreadRequest {
    /// The id the browser made for the thread, a UUID v7.
    pub thread_id: String,
    /// The id the browser made for its first message, a UUID v7.
    pub message_id: String,
    /// What the thread is about.
    pub anchor: Anchor,
    /// Where its pin is (DS-11.3); without one it is a discussion. Any JSON value is read, so a wrong one
    /// has its own field error.
    #[serde(default)]
    pub pin: Option<Box<RawValue>>,
    /// The first message's text.
    #[serde(default)]
    pub text: String,
}

/// `POST .../discussions/{thread_id}/messages`'s body (DS-01.2). A missing text counts as empty.
#[derive(Deserialize)]
pub struct AddMessageRequest {
    /// The id the browser made for the message, a UUID v7.
    pub message_id: String,
    /// The message's text.
    #[serde(default)]
    pub text: String,
}

/// `PUT .../discussions/{thread_id}/messages/{message_id}`'s body (DS-01.6). A missing text counts as
/// empty.
#[derive(Deserialize)]
pub struct ChangeMessageRequest {
    /// The message's text from now on.
    #[serde(default)]
    pub text: String,
}

/// `PUT .../discussions/{thread_id}/read`'s body (DS-03.5).
#[derive(Debug, Deserialize)]
pub struct MarkReadRequest {
    /// The id of the last message the person has seen.
    pub message_id: String,
}

/// `PUT .../discussions/read`'s body (DS-03.6).
#[derive(Debug, Deserialize)]
pub struct MarkAllReadRequest {
    /// The `discussion_count` of the list or the summary the person has seen.
    pub discussion_count: i64,
    /// `discussion` or `canvas_thread` (DS-12.6), discussions without one.
    #[serde(default)]
    pub kind: Option<String>,
}

/// `PUT .../discussions/{thread_id}/status`'s body (DS-04.1).
#[derive(Debug, Deserialize)]
pub struct ThreadStatusRequest {
    /// `open` or `resolved`; any JSON value is read, so a wrong one has its own error code.
    #[serde(default)]
    pub status: Value,
}

/// `PUT .../discussions/{thread_id}/anchor`'s body (DS-05.3, DS-13.3).
#[derive(Debug, Deserialize)]
pub struct AttachThreadRequest {
    /// What the thread is about from now on.
    pub anchor: Anchor,
    /// Where the pin of a canvas thread is from now on, as in [`StartThreadRequest`].
    #[serde(default)]
    pub pin: Option<Box<RawValue>>,
}

/// Somebody in an answer: an id, a name and a photo's id, nothing else.
#[derive(Debug, Serialize)]
pub struct ParticipantBody {
    /// The account's id.
    pub id: String,
    /// The name the account has now.
    pub name: String,
    /// The id of their photo for `GET /api/avatars/{avatar_id}`, `null` without one (AC-07.6).
    pub avatar_id: Option<String>,
}

impl From<Participant> for ParticipantBody {
    fn from(participant: Participant) -> Self {
        Self {
            id: participant.id,
            name: participant.name,
            avatar_id: participant.avatar_id,
        }
    }
}

/// A message.
#[derive(Serialize)]
pub struct MessageBody {
    /// The message's id.
    pub id: String,
    /// Its place in the thread: the messages stand in the order of their numbers.
    pub number: i64,
    /// Who wrote it, `null` when the account was deleted.
    pub author: Option<ParticipantBody>,
    /// The text as typed, `null` for a deleted first message.
    pub text: Option<String>,
    /// When it was sent, as RFC 3339 text.
    pub created_at: String,
    /// When its text was last changed, `null` for never.
    pub edited_at: Option<String>,
    /// The people whose ids stand in the text as `@{<id>}`. A deleted account's id is not in the text
    /// any more: `@{deleted}` is in its place.
    pub mentions: Vec<ParticipantBody>,
}

impl MessageBody {
    /// The wire shape of a stored message.
    pub fn from_stored(message: StoredMessage) -> Result<Self, AppError> {
        Ok(Self {
            id: message.id,
            number: message.number,
            author: message.author.map(ParticipantBody::from),
            text: message.text,
            created_at: wire_time(message.created_at)?,
            edited_at: optional_wire_time(message.edited_at)?,
            mentions: participant_bodies(message.mentions),
        })
    }
}

/// A thread without its messages.
#[derive(Serialize)]
pub struct ThreadStateBody {
    /// The thread's id.
    pub id: String,
    /// What it is about.
    pub anchor: Anchor,
    /// The name its object had when it was last deleted, `null` for never. It stays when the object
    /// comes back, so it is only for an object that the document lacks.
    pub last_anchor_name: Option<String>,
    /// Where the pin of a canvas thread is: from the top left corner of its table or group, or on the
    /// canvas when it is about the whole diagram. `null` for a discussion.
    pub pin: Option<PinPlace>,
    /// Where on the canvas that pin was when its object was last deleted, `null` for never. As
    /// `last_anchor_name` it is only for an object that the document lacks.
    pub last_spot: Option<PinPlace>,
    /// Whether it is open.
    pub status: ThreadStatus,
    /// Who started it, `null` when the account was deleted.
    pub started_by: Option<ParticipantBody>,
    /// When it was started, as RFC 3339 text.
    pub started_at: String,
    /// Who resolved it, `null` while it is open and when the account was deleted.
    pub resolved_by: Option<ParticipantBody>,
    /// When it was resolved, `null` while it is open.
    pub resolved_at: Option<String>,
}

impl ThreadStateBody {
    /// The wire shape of a stored thread, whose messages are left out.
    pub fn from_stored(thread: StoredThread) -> Result<Self, AppError> {
        let status = if thread.resolved_at.is_some() {
            ThreadStatus::Resolved
        } else {
            ThreadStatus::Open
        };
        Ok(Self {
            id: thread.id,
            anchor: thread.anchor,
            last_anchor_name: thread.last_anchor_name,
            pin: thread.pin,
            last_spot: thread.last_spot,
            status,
            started_by: thread.started_by.map(ParticipantBody::from),
            started_at: wire_time(thread.started_at)?,
            resolved_by: thread.resolved_by.map(ParticipantBody::from),
            resolved_at: optional_wire_time(thread.resolved_at)?,
        })
    }
}

/// A thread with messages of it.
#[derive(Serialize)]
pub struct ThreadBody {
    /// The thread itself.
    #[serde(flatten)]
    pub state: ThreadStateBody,
    /// Messages of it in their order.
    pub messages: Vec<MessageBody>,
}

impl ThreadBody {
    /// The wire shape of a stored thread.
    pub fn from_stored(mut thread: StoredThread) -> Result<Self, AppError> {
        let messages = std::mem::take(&mut thread.messages);
        Ok(Self {
            state: ThreadStateBody::from_stored(thread)?,
            messages: messages
                .into_iter()
                .map(MessageBody::from_stored)
                .collect::<Result<Vec<_>, AppError>>()?,
        })
    }
}

/// A thread with one page of its messages.
#[derive(Serialize)]
pub struct ThreadPageBody {
    /// The thread, its messages in their order.
    #[serde(flatten)]
    pub thread: ThreadBody,
    /// What to send as `cursor` for the messages before these, `null` when there are none.
    pub next_cursor: Option<String>,
}

impl ThreadPageBody {
    /// The wire shape of a page.
    pub fn from_page(page: ThreadPage) -> Result<Self, AppError> {
        Ok(Self {
            thread: ThreadBody::from_stored(page.thread)?,
            next_cursor: page.next_cursor,
        })
    }
}

/// Who wrote the newest message of a thread, and when.
#[derive(Serialize)]
pub struct NewestMessageBody {
    /// Who wrote it, `null` when the account was deleted.
    pub author: Option<ParticipantBody>,
    /// When it was sent, as RFC 3339 text.
    pub created_at: String,
}

/// A thread in the list.
#[derive(Serialize)]
pub struct ListedThreadBody {
    /// The thread's id.
    pub id: String,
    /// What it is about.
    pub anchor: Anchor,
    /// The name its object had when it was last deleted, `null` for never. It stays when the object
    /// comes back, so it is only for an object that the document lacks.
    pub last_anchor_name: Option<String>,
    /// As in [`ThreadStateBody`].
    pub pin: Option<PinPlace>,
    /// As in [`ThreadStateBody`].
    pub last_spot: Option<PinPlace>,
    /// The beginning of its first message as typed, `null` when that one was deleted.
    pub first_message_beginning: Option<String>,
    /// The people that beginning mentions, as a message's `mentions`.
    pub first_message_mentions: Vec<ParticipantBody>,
    /// How many answers it has.
    pub answer_count: i64,
    /// Its newest message.
    pub newest_message: NewestMessageBody,
    /// Whether the person has not seen a message of somebody else in it.
    pub is_unread: bool,
}

impl ListedThreadBody {
    fn from_listed(thread: ListedThread) -> Result<Self, AppError> {
        Ok(Self {
            id: thread.id,
            anchor: thread.anchor,
            last_anchor_name: thread.last_anchor_name,
            pin: thread.pin,
            last_spot: thread.last_spot,
            first_message_beginning: thread.first_message_beginning,
            first_message_mentions: participant_bodies(thread.first_message_mentions),
            answer_count: thread.answer_count,
            newest_message: NewestMessageBody {
                author: thread.newest_author.map(ParticipantBody::from),
                created_at: wire_time(thread.newest_created_at)?,
            },
            is_unread: thread.is_unread,
        })
    }
}

/// One page of the list of threads.
#[derive(Serialize)]
pub struct ThreadListBody {
    /// The threads by their newest message, the newest first.
    pub threads: Vec<ListedThreadBody>,
    /// What to send as `cursor` for the next page, `null` on the last one.
    pub next_cursor: Option<String>,
    /// The diagram's count of what happened in its discussions, from before the threads were read.
    pub discussion_count: i64,
}

impl ThreadListBody {
    /// The wire shape of a page.
    pub fn from_page(page: ThreadListPage) -> Result<Self, AppError> {
        Ok(Self {
            threads: page
                .threads
                .into_iter()
                .map(ListedThreadBody::from_listed)
                .collect::<Result<Vec<_>, AppError>>()?,
            next_cursor: page.next_cursor,
            discussion_count: page.discussion_count,
        })
    }
}

/// The numbers of one anchor with an open discussion.
#[derive(Debug, Serialize)]
pub struct AnchorNumbersBody {
    /// The anchor.
    pub anchor: Anchor,
    /// Its open discussions.
    pub open_count: i64,
    /// Those of them that are unread.
    pub unread_count: i64,
}

impl From<AnchorNumbers> for AnchorNumbersBody {
    fn from(numbers: AnchorNumbers) -> Self {
        Self {
            anchor: numbers.anchor,
            open_count: numbers.open_count,
            unread_count: numbers.unread_open_count,
        }
    }
}

/// A canvas thread as its pin shows it (DS-13.6).
#[derive(Debug, Serialize)]
pub struct PinnedThreadBody {
    /// The thread's id.
    pub id: String,
    /// What it is about.
    pub anchor: Anchor,
    /// As in [`ThreadStateBody`].
    pub last_anchor_name: Option<String>,
    /// As in [`ThreadStateBody`].
    pub pin: PinPlace,
    /// As in [`ThreadStateBody`].
    pub last_spot: Option<PinPlace>,
    /// Whether it is open.
    pub status: ThreadStatus,
    /// Who started it, `null` when the account was deleted.
    pub started_by: Option<ParticipantBody>,
    /// How many answers it has.
    pub answer_count: i64,
    /// Whether the person has not seen a message of somebody else in it.
    pub is_unread: bool,
}

impl From<PinnedThread> for PinnedThreadBody {
    fn from(thread: PinnedThread) -> Self {
        Self {
            id: thread.id,
            anchor: thread.anchor,
            last_anchor_name: thread.last_anchor_name,
            pin: thread.pin,
            last_spot: thread.last_spot,
            status: thread.status,
            started_by: thread.started_by.map(ParticipantBody::from),
            answer_count: thread.answer_count,
            is_unread: thread.is_unread,
        }
    }
}

/// What the badges, the pins and the panel's two tabs show.
#[derive(Debug, Serialize)]
pub struct DiscussionSummaryBody {
    /// Every anchor with an open discussion, the whole diagram among them.
    pub anchors: Vec<AnchorNumbersBody>,
    /// Every canvas thread, open or resolved, in the order they were started.
    pub canvas_threads: Vec<PinnedThreadBody>,
    /// The unread ones of the canvas threads.
    pub unread_canvas_thread_count: i64,
    /// All unread discussions of the diagram. A resolved one counts too, when its last answers are
    /// unread.
    pub unread_count: i64,
    /// The diagram's count of what happened in its discussions, from before the threads were
    /// counted.
    pub discussion_count: i64,
}

impl From<DiscussionSummary> for DiscussionSummaryBody {
    fn from(summary: DiscussionSummary) -> Self {
        Self {
            anchors: summary
                .open_anchors
                .into_iter()
                .map(AnchorNumbersBody::from)
                .collect(),
            canvas_threads: summary
                .pinned_threads
                .into_iter()
                .map(PinnedThreadBody::from)
                .collect(),
            unread_canvas_thread_count: summary.unread_pinned_count,
            unread_count: summary.unread_count,
            discussion_count: summary.discussion_count,
        }
    }
}

/// The people in the order they are given.
pub fn participant_bodies(people: Vec<Participant>) -> Vec<ParticipantBody> {
    people.into_iter().map(ParticipantBody::from).collect()
}

fn optional_wire_time(time: Option<OffsetDateTime>) -> Result<Option<String>, AppError> {
    time.map(wire_time).transpose()
}
