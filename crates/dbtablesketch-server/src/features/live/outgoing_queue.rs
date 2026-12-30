//! What waits to be written to one editor. Nobody waits for an editor that reads slowly: once too
//! much waits for it the connection ends, and it gets what it missed when it comes back (RT-04.10).
//!
//! What the other people do goes beside the queue (RT-02.7), and so does what they draw (RT-09): each is
//! written when nothing waits there, at most every [`PRESENCE_INTERVAL`] and as it is then, so it takes
//! no place that a batch needs.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use axum::extract::ws::Utf8Bytes;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};
use tokio::sync::watch;
use tokio::time::Instant;

use super::present_people::PresenceNews;
use super::repository::StoredBatch;
use super::shared_drawings::DrawingNews;

/// The most messages that may wait for one editor.
pub const MOST_WAITING_MESSAGES: usize = 1_000;

/// The most bytes that may wait for one editor. One message alone may be longer, or a large change
/// would reach nobody.
pub const MOST_WAITING_BYTES: usize = 16 * 1024 * 1024;

/// The shortest time between two messages about the other people, and between two about their drawings:
/// 20 a second of each.
pub const PRESENCE_INTERVAL: Duration = Duration::from_millis(50);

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

/// What goes beside the queue. What is new is looked up when it is told, so nothing of it waits.
pub(super) trait LatestNews: Clone {
    /// Completes when there is something to tell. Nothing is lost when the wait is given up.
    fn wait(&self) -> impl Future<Output = ()> + Send;

    /// The message with what is new, as it is now; `None` when nothing is.
    fn take_text(&self) -> Option<Utf8Bytes>;
}

/// The end that fills the queue.
#[derive(Debug)]
pub(super) struct OutgoingQueue {
    sender: UnboundedSender<OutgoingMessage>,
    waiting: Arc<Waiting>,
    presence: watch::Sender<Option<PresenceNews>>,
    drawings: watch::Sender<Option<DrawingNews>>,
}

/// The end that the messages are written from.
#[derive(Debug)]
pub(super) struct WaitingMessages {
    receiver: UnboundedReceiver<OutgoingMessage>,
    waiting: Arc<Waiting>,
    presence: BesideTheQueue<PresenceNews>,
    drawings: BesideTheQueue<DrawingNews>,
}

/// One kind of message that goes beside the queue.
#[derive(Debug)]
struct BesideTheQueue<News> {
    news: watch::Receiver<Option<News>>,
    /// When the last message was taken.
    taken_at: Option<Instant>,
}

pub(super) fn outgoing_queue() -> (OutgoingQueue, WaitingMessages) {
    let (sender, receiver) = unbounded_channel();
    let waiting = Arc::new(Waiting::default());
    let (presence_sender, presence) = watch::channel(None);
    let (drawings_sender, drawings) = watch::channel(None);
    let queue = OutgoingQueue {
        sender,
        waiting: waiting.clone(),
        presence: presence_sender,
        drawings: drawings_sender,
    };
    let waiting_messages = WaitingMessages {
        receiver,
        waiting,
        presence: BesideTheQueue::new(presence),
        drawings: BesideTheQueue::new(drawings),
    };
    (queue, waiting_messages)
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

    /// Tells the editor from now on what these other people do, behind what waits already.
    pub(super) fn follow_presence(&self, news: PresenceNews) {
        self.presence.send_replace(Some(news));
    }

    /// Tells the editor from now on what these other people draw, behind what waits already.
    pub(super) fn follow_drawings(&self, news: DrawingNews) {
        self.drawings.send_replace(Some(news));
    }

    /// Whether batches from before the editor joined still wait. They do not count, so an editor that
    /// joins again before it has read them could let any number wait.
    pub(super) fn has_missing_batches(&self) -> bool {
        self.waiting.missing_batches.load(Ordering::Relaxed) > 0
    }
}

impl WaitingMessages {
    /// The next message, which does not wait any more; `None` when no more can come. Nothing is lost
    /// when the wait is given up.
    pub(super) async fn next(&mut self) -> Option<OutgoingMessage> {
        let message = tokio::select! {
            biased;
            message = self.receiver.recv() => message?,
            text = self.presence.next_text() => return Some(OutgoingMessage::Text(text)),
            text = self.drawings.next_text() => return Some(OutgoingMessage::Text(text)),
        };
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

impl<News: LatestNews> BesideTheQueue<News> {
    fn new(news: watch::Receiver<Option<News>>) -> Self {
        Self {
            news,
            taken_at: None,
        }
    }

    /// The next message, once there is news and the last one is long enough ago. Nothing is lost when
    /// the wait is given up.
    async fn next_text(&mut self) -> Utf8Bytes {
        loop {
            let news = self.news.borrow_and_update().clone();
            let taken_at = self.taken_at;
            let next_text = async {
                let Some(news) = news else {
                    return std::future::pending().await;
                };
                news.wait().await;
                if let Some(taken_at) = taken_at {
                    tokio::time::sleep_until(taken_at + PRESENCE_INTERVAL).await;
                }
                // Only now, so it is the newest.
                news.take_text()
            };
            tokio::select! {
                biased;
                // The editor joined again. Without a sender the connection ends.
                changed = self.news.changed() => {
                    if changed.is_err() {
                        return std::future::pending().await;
                    }
                }
                text = next_text => {
                    if let Some(text) = text {
                        self.taken_at = Some(Instant::now());
                        return text;
                    }
                }
            }
        }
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
    use crate::features::access::level::AccessLevel;
    use crate::features::live::messages::{CanvasPoint, PersonPosition, PresentPerson};
    use crate::features::live::present_people::PresentPeople;
    use crate::features::live::repository::BatchContent;

    fn person(name: &str) -> PresentPerson {
        PresentPerson {
            connection_id: name.to_owned(),
            user_id: name.to_owned(),
            name: name.to_owned(),
            access: AccessLevel::Edit,
            is_guest: false,
            avatar_id: None,
            position: PersonPosition::default(),
        }
    }

    fn at(x: f64) -> PersonPosition {
        PersonPosition {
            cursor: Some(CanvasPoint { x, y: 0.0 }),
            ..PersonPosition::default()
        }
    }

    async fn next_text(waiting: &mut WaitingMessages) -> String {
        match waiting.next().await {
            Some(OutgoingMessage::Text(text)) => text.to_string(),
            message => panic!("no text but {message:?}"),
        }
    }

    // AC: RT-02.7
    #[tokio::test]
    async fn rt_02_7_positions_go_behind_what_waits_at_most_every_50_ms_and_only_the_newest() {
        let people = Arc::new(PresentPeople::default());
        let (ada, _) = people.join(person("Ada"));
        let (grace, _) = people.join(person("Grace"));
        let (queue, mut waiting) = outgoing_queue();
        queue.follow_presence(ada.news());
        for _ in 0..MOST_WAITING_MESSAGES {
            grace.set_position(at(1.5));
            assert_eq!(queue.push(text(1)), Ok(()));
        }
        for _ in 0..MOST_WAITING_MESSAGES {
            assert_eq!(next_text(&mut waiting).await, "a");
        }
        assert!(next_text(&mut waiting).await.contains(r#""x":1.5"#));

        let first_taken_at = Instant::now();
        grace.set_position(at(2.5));
        // A batch does not wait for the time to pass, and giving the wait up for it loses nothing.
        assert_eq!(queue.push(text(1)), Ok(()));
        assert_eq!(next_text(&mut waiting).await, "a");
        grace.set_position(at(3.5));
        let second = next_text(&mut waiting).await;
        assert!(second.contains(r#""x":3.5"#), "{second}");
        // The clock was read a little after the first one was taken.
        let passed = first_taken_at.elapsed() + Duration::from_millis(10);
        assert!(passed >= PRESENCE_INTERVAL, "{passed:?}");
    }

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
