//! What the people who have a diagram open are told of its discussions (RT-03): each stored write, with
//! what its REST answer holds, and to one person alone what they have read in another tab.

use std::fmt;

use serde::Serialize;

use super::dto::{MessageBody, ThreadBody, ThreadStateBody};

/// Something new in the discussions of a diagram.
pub enum DiscussionNews {
    /// A stored write, for everybody.
    Event(Box<ToldDiscussionEvent>),
    /// What a person has read, for that person alone.
    Read(ToldReadMark),
}

/// A `discussion` message: one stored write. It names people as the REST answers do, never by an email
/// or a team.
#[derive(Serialize)]
pub struct ToldDiscussionEvent {
    /// The diagram's count with this write.
    pub discussion_count: i64,
    /// The thread it is about.
    pub thread_id: String,
    /// Who did it.
    pub user_id: String,
    /// Their name.
    pub user_name: String,
    /// What happened.
    #[serde(flatten)]
    pub change: DiscussionChange,
}

/// What happened, with the thread or the message as the REST answer has it.
#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum DiscussionChange {
    /// A new thread.
    ThreadStarted {
        /// The thread with its first message.
        thread: ThreadBody,
    },
    /// An answer, which also opens a resolved thread again.
    MessageAdded {
        /// The answer.
        message: MessageBody,
    },
    /// Another text.
    MessageChanged {
        /// The message with it.
        message: MessageBody,
    },
    /// A message is deleted, and its thread is still there.
    MessageDeleted {
        /// The message's id.
        message_id: String,
        /// The message as the thread has it from now on, without its text; `null` when it is gone.
        message: Option<MessageBody>,
    },
    /// The thread was resolved or opened again.
    StatusChanged {
        /// The thread without its messages.
        thread: ThreadStateBody,
    },
    /// The thread is about something else.
    AnchorChanged {
        /// The thread without its messages.
        thread: ThreadStateBody,
    },
    /// The thread is gone, by itself or with its last message.
    ThreadDeleted,
}

/// It holds the text of a message, which must reach no log line.
impl fmt::Debug for ToldDiscussionEvent {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ToldDiscussionEvent")
            .field("discussion_count", &self.discussion_count)
            .field("thread_id", &self.thread_id)
            .finish_non_exhaustive()
    }
}

/// How far a person has read, once their mark was moved.
#[derive(Debug)]
pub struct ToldReadMark {
    /// The person.
    pub user_id: String,
    /// The thread and the number of the last message read in it; `None` after Mark all as read.
    pub thread_mark: Option<(String, i64)>,
}
