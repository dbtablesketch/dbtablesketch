//! What the browser is told while a question is answered, as a stream of events over the `POST` itself.
//! Each event is one line of JSON with its `type`; `docs/plans/13-assistant-answers.md` describes them
//! for the browser.
//!
//! Nothing here has a `Debug`, so that no answer can reach a log line by accident.

use std::convert::Infallible;

use axum::body::Bytes;
use futures_util::Stream;
use futures_util::stream::unfold;
use serde::Serialize;
use serde_json::Value;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};
use tokio::task::AbortHandle;

use super::findings::{Finding, LayoutSuggestion};
use crate::error::AppError;

/// The media type of the stream.
pub const EVENT_STREAM: &str = "text/event-stream";

/// A comment, which every reader of events passes over.
const SIGN_OF_LIFE: &[u8] = b":\n\n";

/// One event.
#[derive(Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum AnswerMessage<'answer> {
    /// The next characters of the text.
    Text {
        /// They follow the ones before without anything between.
        text: &'answer str,
    },
    /// One more part of the suggestion fits. The browser keeps it for an answer that never comes to its
    /// end, as when the person stops it.
    Part {
        /// The operations of this part alone, with the ids that the model gave.
        ops: &'answer [Value],
        /// How many parts there are by now.
        part_count: usize,
        /// How many tables they add together.
        added_table_count: usize,
    },
    /// Findings of a review, beside those that came before.
    Findings {
        /// The new ones.
        findings: &'answer [Finding],
    },
    /// What to arrange, in place of an earlier one.
    Layout(&'answer LayoutSuggestion),
    /// All parts together, checked, once at the end.
    Suggestion {
        /// The operations in order, with the ids of what they make.
        ops: &'answer [Value],
        /// How many tables they add.
        added_table_count: usize,
        /// The revision of the diagram they were checked on.
        revision: i64,
    },
    /// Parts that did not fit the diagram.
    LeftOut {
        /// Why, one for each part.
        reasons: Vec<&'answer str>,
    },
    /// The answer reached its longest length. What came before counts.
    CutOff {},
    /// The answer failed. What came before counts.
    Failed {
        /// The code, one of those a refused request has.
        code: &'answer str,
        /// The sentence for the person.
        message: &'answer str,
    },
    /// The last event. A stream that ends without it broke off.
    Ended {
        /// How many messages the person has left today, `None` without a limit.
        messages_left: Option<u32>,
    },
}

/// The server's end of a stream. It never waits for the browser: what one answer can hold is bounded,
/// and one who reads slowly keeps no place.
#[derive(Clone)]
pub struct AnswerSender(UnboundedSender<Bytes>);

impl AnswerSender {
    /// Sends an event. Nobody hears it once the browser is gone.
    pub fn send(&self, message: &AnswerMessage<'_>) -> Result<(), AppError> {
        let json = serde_json::to_string(message).map_err(AppError::internal)?;
        let _ = self.0.send(Bytes::from(format!("data: {json}\n\n")));
        Ok(())
    }

    /// Sends something that is no event, so that a proxy keeps the connection.
    pub fn send_sign_of_life(&self) {
        let _ = self.0.send(Bytes::from_static(SIGN_OF_LIFE));
    }
}

/// What the browser reads, before anybody answers.
pub struct AnswerReceiver(UnboundedReceiver<Bytes>);

/// Both ends of a new stream.
pub fn answer_channel() -> (AnswerSender, AnswerReceiver) {
    let (sender, receiver) = unbounded_channel();
    (AnswerSender(sender), AnswerReceiver(receiver))
}

impl AnswerReceiver {
    /// The body of the response. When the browser goes away it is dropped, and the task that answers
    /// ends with it, and with that the request to the provider.
    pub fn into_body_of(
        self,
        answering: AbortHandle,
    ) -> impl Stream<Item = Result<Bytes, Infallible>> + Send + 'static {
        let reading = (self.0, EndsWhenDropped(answering));
        unfold(reading, |(mut receiver, answering)| async move {
            let bytes = receiver.recv().await?;
            Some((Ok(bytes), (receiver, answering)))
        })
    }
}

struct EndsWhenDropped(AbortHandle);

impl Drop for EndsWhenDropped {
    fn drop(&mut self) {
        self.0.abort();
    }
}
