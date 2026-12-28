//! What waits to be written to one editor. Nobody waits for an editor that reads slowly: once too
//! much waits for it the connection ends, and it gets what it missed when it comes back (RT-04.10).

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use axum::extract::ws::Utf8Bytes;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};

use super::repository::StoredBatch;

/// The most messages that may wait for one editor.
pub const MOST_WAITING_MESSAGES: usize = 1_000;

/// The most bytes that may wait for one editor. One message alone may be longer, or a large change
/// would reach nobody.
pub const MOST_WAITING_BYTES: usize = 16 * 1024 * 1024;

/// What is written to the editor, in order.
#[derive(Debug)]
pub(super) enum OutgoingMessage {
    /// A message; that of a batch is one text for everybody who receives it.
    Text(Utf8Bytes),
    /// A batch from before the editor joined. It does not count: an editor that was away for long
    /// may miss more than may wait, and would never get past it.
    Missing(Arc<StoredBatch>),
    /// Asks whether the editor is still there.
    Ping,
    /// The last thing the editor is told, after all that waits.
    Close(u16),
}

/// Why a message cannot wait.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum QueueFailure {
    /// Nothing is written any more.
    WriterGone,
    /// Too much waits already.
    TooSlow,
}

/// How much waits.
#[derive(Debug, Default)]
struct Waiting {
    messages: AtomicUsize,
    bytes: AtomicUsize,
    missing_batches: AtomicUsize,
}

/// The end that fills the queue.
#[derive(Debug)]
pub(super) struct OutgoingQueue {
    sender: UnboundedSender<OutgoingMessage>,
    waiting: Arc<Waiting>,
}

/// The end that the messages are written from.
#[derive(Debug)]
pub(super) struct WaitingMessages {
    receiver: UnboundedReceiver<OutgoingMessage>,
    waiting: Arc<Waiting>,
}

pub(super) fn outgoing_queue() -> (OutgoingQueue, WaitingMessages) {
    let (sender, receiver) = unbounded_channel();
    let waiting = Arc::new(Waiting::default());
    let queue = OutgoingQueue {
        sender,
        waiting: waiting.clone(),
    };
    (queue, WaitingMessages { receiver, waiting })
}

impl OutgoingQueue {
    /// Lets a message wait behind the others.
    pub(super) fn push(&self, message: OutgoingMessage) -> Result<(), QueueFailure> {
        match &message {
            OutgoingMessage::Text(_) | OutgoingMessage::Ping => {
                let length = counted_bytes(&message);
                let messages = self.waiting.messages.fetch_add(1, Ordering::Relaxed) + 1;
                let bytes = self.waiting.bytes.fetch_add(length, Ordering::Relaxed) + length;
                let is_too_long = bytes > MOST_WAITING_BYTES && messages > 1;
                if messages > MOST_WAITING_MESSAGES || is_too_long {
                    return Err(QueueFailure::TooSlow);
                }
            }
            OutgoingMessage::Missing(_) => {
                self.waiting.missing_batches.fetch_add(1, Ordering::Relaxed);
            }
            OutgoingMessage::Close(_) => {}
        }
        self.sender
            .send(message)
            .map_err(|_| QueueFailure::WriterGone)
    }

    /// Whether batches from before the editor joined still wait. They do not count, so an editor that
    /// joins again before it has read them could let any number wait.
    pub(super) fn has_missing_batches(&self) -> bool {
        self.waiting.missing_batches.load(Ordering::Relaxed) > 0
    }
}

impl WaitingMessages {
    /// The next message, which does not wait any more; `None` when no more can come.
    pub(super) async fn next(&mut self) -> Option<OutgoingMessage> {
        let message = self.receiver.recv().await?;
        match &message {
            OutgoingMessage::Text(_) | OutgoingMessage::Ping => {
                let length = counted_bytes(&message);
                self.waiting.messages.fetch_sub(1, Ordering::Relaxed);
                self.waiting.bytes.fetch_sub(length, Ordering::Relaxed);
            }
            OutgoingMessage::Missing(_) => {
                self.waiting.missing_batches.fetch_sub(1, Ordering::Relaxed);
            }
            OutgoingMessage::Close(_) => {}
        }
        Some(message)
    }
}

fn counted_bytes(message: &OutgoingMessage) -> usize {
    match message {
        OutgoingMessage::Text(text) => text.len(),
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use dbtablesketch_core::live::WrittenFields;
    use serde_json::value::RawValue;

    use super::*;
    use crate::features::live::repository::BatchContent;

    fn text(length: usize) -> OutgoingMessage {
        OutgoingMessage::Text("a".repeat(length).into())
    }

    fn missing_batch() -> OutgoingMessage {
        OutgoingMessage::Missing(Arc::new(StoredBatch {
            revision: 2,
            batch_id: "batch".to_owned(),
            user_id: None,
            user_name: None,
            content: BatchContent {
                operations: Some(RawValue::from_string("[]".to_owned()).expect("JSON")),
                schema_change: None,
                code_changes: None,
                is_code_written_again: false,
                first_text: None,
                created_ids: Vec::new(),
                updated_at: String::new(),
                connection_id: None,
                replaced: Vec::new(),
            },
            written: WrittenFields::default(),
        }))
    }

    // AC: RT-04.10
    #[tokio::test]
    async fn rt_04_10_a_thousand_messages_may_wait_and_no_more() {
        let (queue, mut waiting) = outgoing_queue();
        for _ in 0..MOST_WAITING_MESSAGES {
            assert_eq!(queue.push(text(1)), Ok(()));
        }
        // One that is written makes room for one.
        assert!(waiting.next().await.is_some());
        assert_eq!(queue.push(OutgoingMessage::Ping), Ok(()));
        assert_eq!(queue.push(text(1)), Err(QueueFailure::TooSlow));
    }

    // AC: RT-04.10
    #[tokio::test]
    async fn rt_04_10_sixteen_mebibytes_may_wait_and_no_more_but_for_one_long_message() {
        let (queue, mut waiting) = outgoing_queue();
        assert_eq!(queue.push(text(MOST_WAITING_BYTES - 1)), Ok(()));
        assert_eq!(queue.push(text(1)), Ok(()));
        assert_eq!(queue.push(text(1)), Err(QueueFailure::TooSlow));

        let (queue, mut waiting_long) = outgoing_queue();
        assert_eq!(queue.push(text(MOST_WAITING_BYTES + 1)), Ok(()));
        assert!(waiting_long.next().await.is_some());
        assert_eq!(queue.push(text(1)), Ok(()));
        assert!(waiting.next().await.is_some());
    }

    #[tokio::test]
    async fn batches_from_before_the_editor_joined_do_not_count() {
        let (queue, mut waiting) = outgoing_queue();
        for _ in 0..=MOST_WAITING_MESSAGES {
            assert_eq!(queue.push(missing_batch()), Ok(()));
        }
        assert_eq!(queue.push(text(1)), Ok(()));
        assert!(queue.has_missing_batches());
        for _ in 0..=MOST_WAITING_MESSAGES {
            assert!(waiting.next().await.is_some());
        }
        assert!(!queue.has_missing_batches());
    }

    #[test]
    fn nothing_waits_for_a_writer_that_is_gone() {
        let (queue, waiting) = outgoing_queue();
        drop(waiting);
        assert_eq!(queue.push(text(1)), Err(QueueFailure::WriterGone));
    }
}
