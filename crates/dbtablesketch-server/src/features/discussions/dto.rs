//! The wire shapes of discussions. None is `Debug` that holds a text, so no text reaches a log line by
//! accident.

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use super::anchor::Anchor;
use super::repository::{Participant, StoredMessage, StoredThread};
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

/// Somebody in an answer: an id and a name, nothing else.
#[derive(Debug, Serialize)]
pub struct ParticipantBody {
    /// The account's id.
    pub id: String,
    /// The name the account has now.
    pub name: String,
}

impl From<Participant> for ParticipantBody {
    fn from(participant: Participant) -> Self {
        Self {
            id: participant.id,
            name: participant.name,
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
        })
    }
}

/// Whether a thread is open.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ThreadStatus {
    /// Nobody has resolved it, or it was opened again.
    Open,
    /// Somebody resolved it.
    Resolved,
}

/// A thread with messages of it.
#[derive(Serialize)]
pub struct ThreadBody {
    /// The thread's id.
    pub id: String,
    /// What it is about.
    pub anchor: Anchor,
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
    /// Messages of it in their order.
    pub messages: Vec<MessageBody>,
}

impl ThreadBody {
    /// The wire shape of a stored thread.
    pub fn from_stored(thread: StoredThread) -> Result<Self, AppError> {
        let status = if thread.resolved_at.is_some() {
            ThreadStatus::Resolved
        } else {
            ThreadStatus::Open
        };
        Ok(Self {
            id: thread.id,
            anchor: thread.anchor,
            status,
            started_by: thread.started_by.map(ParticipantBody::from),
            started_at: wire_time(thread.started_at)?,
            resolved_by: thread.resolved_by.map(ParticipantBody::from),
            resolved_at: optional_wire_time(thread.resolved_at)?,
            messages: thread
                .messages
                .into_iter()
                .map(MessageBody::from_stored)
                .collect::<Result<Vec<_>, AppError>>()?,
        })
    }
}

fn optional_wire_time(time: Option<OffsetDateTime>) -> Result<Option<String>, AppError> {
    time.map(wire_time).transpose()
}
