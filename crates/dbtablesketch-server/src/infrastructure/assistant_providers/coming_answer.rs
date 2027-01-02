//! An answer on its way, the same for every kind of API: the adapter's [`EventReader`] says what each
//! event means, and what is here puts the calls together and ends the answer the one way the port
//! promises.

use std::collections::VecDeque;

use futures_util::stream::unfold;
use serde_json::{Map, Value};
use uuid::Uuid;

use super::event_stream::EventStreamReader;
use super::http_client::EventBody;
use crate::features::assistant::provider::{
    AnswerEnd, AnswerEvent, AnswerStream, AnsweredTurn, FailureKind, ProviderFailure, TokenUsage,
    ToolCall,
};

/// The data of the last event in Chat Completions. Some servers write it after the other kind too.
const END_MARK: &str = "[DONE]";

/// The most memory the kept pieces of one answer may take.
const MAX_KEPT_BYTES: usize = 4 * 1024 * 1024;

/// Reads the events of one kind of API.
pub trait EventReader: Send + 'static {
    /// Takes the data of an event that is not the end mark.
    fn take_event(&mut self, data: &str, answer: &mut AnswerInParts);
}

/// The answer that comes in this body.
pub fn answer_stream(body: EventBody, event_reader: impl EventReader) -> AnswerStream {
    let answer = ComingAnswer {
        body,
        event_stream: EventStreamReader::default(),
        event_reader,
        parts: AnswerInParts::default(),
    };
    Box::pin(unfold(answer, ComingAnswer::next_event))
}

struct ComingAnswer<Reader> {
    body: EventBody,
    event_stream: EventStreamReader,
    event_reader: Reader,
    parts: AnswerInParts,
}

impl<Reader: EventReader> ComingAnswer<Reader> {
    /// The next piece, `None` after the last.
    async fn next_event(mut self) -> Option<(Result<AnswerEvent, ProviderFailure>, Self)> {
        loop {
            if let Some(event) = self.parts.ready.pop_front() {
                return Some((event, self));
            }
            if self.parts.is_over {
                return None;
            }
            match self.body.next_bytes().await {
                Ok(Some(bytes)) => match self.event_stream.read(&bytes) {
                    Ok(events) => {
                        for data in events {
                            self.take_event(&data);
                        }
                    }
                    Err(_) => self.parts.fail(FailureKind::NotUnderstood.into()),
                },
                Ok(None) => {
                    if let Some(data) = self.event_stream.finish() {
                        self.take_event(&data);
                    }
                    self.parts.end_without_mark(FailureKind::BrokenOff);
                }
                Err(kind) => self.parts.end_without_mark(kind),
            }
        }
    }

    fn take_event(&mut self, data: &str) {
        if self.parts.is_over {
            return;
        }
        if data.trim() == END_MARK {
            self.parts.end();
        } else {
            self.event_reader.take_event(data, &mut self.parts);
        }
    }
}

/// A call whose pieces still come.
pub struct OpenCall {
    /// Its place in the answer, when the server gives one.
    pub index: Option<u64>,
    /// Its id, empty when the server gave none.
    pub id: String,
    /// The tool.
    pub name: String,
    /// The arguments so far.
    pub arguments: String,
}

impl OpenCall {
    fn into_tool_call(self) -> ToolCall {
        ToolCall {
            id: if self.id.is_empty() {
                new_call_id()
            } else {
                self.id
            },
            name: self.name,
            arguments: if self.arguments.trim().is_empty() {
                "{}".to_owned()
            } else {
                self.arguments
            },
        }
    }
}

/// An id for a call that came without one.
pub fn new_call_id() -> String {
    format!("call_{}", Uuid::now_v7().simple())
}

/// Why the provider says the answer ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StatedEnd {
    /// It is whole, with calls or without.
    Whole,
    /// It reached a limit.
    CutOff,
    /// The model or the provider refused.
    Declined,
}

/// Puts an answer together from what its events say.
#[derive(Default)]
pub struct AnswerInParts {
    /// What nobody has taken yet.
    ready: VecDeque<Result<AnswerEvent, ProviderFailure>>,
    is_over: bool,
    open_calls: Vec<OpenCall>,
    kept_bytes: usize,
    has_called_a_tool: bool,
    /// The tokens so far, `None` while the provider has told none.
    pub usage: Option<TokenUsage>,
    /// Said before the last event comes.
    pub stated_end: Option<StatedEnd>,
    /// The turn as the provider needs it back.
    pub answered_turn: Option<AnsweredTurn>,
}

impl AnswerInParts {
    /// The next characters of the text.
    pub fn add_text(&mut self, text: String) {
        if !text.is_empty() && !self.is_over {
            self.ready.push_back(Ok(AnswerEvent::Text(text)));
        }
    }

    /// Counts bytes that are kept until the answer ends, and ends one that is too large.
    pub fn keep_bytes(&mut self, byte_count: usize) {
        self.kept_bytes += byte_count;
        if self.kept_bytes > MAX_KEPT_BYTES && !self.is_over {
            self.fail(FailureKind::NotUnderstood.into());
        }
    }

    /// Begins a call. Those before it that are whole are given away.
    pub fn open_call(&mut self, call: OpenCall) {
        if self.is_over {
            return;
        }
        self.release_whole_calls();
        let byte_count =
            size_of::<OpenCall>() + call.id.len() + call.name.len() + call.arguments.len();
        self.open_calls.push(call);
        self.keep_bytes(byte_count);
    }

    /// The calls whose pieces still come, the newest first.
    pub fn open_calls(&mut self) -> impl Iterator<Item = &mut OpenCall> {
        self.open_calls.iter_mut().rev()
    }

    /// Gives away the calls that are whole, up to the first that is not.
    pub fn release_whole_calls(&mut self) {
        let whole_count = self
            .open_calls
            .iter()
            .take_while(|call| is_json_object(&call.arguments))
            .count();
        self.release_calls(whole_count);
    }

    fn release_calls(&mut self, call_count: usize) {
        for call in self.open_calls.drain(..call_count) {
            self.has_called_a_tool = true;
            self.ready
                .push_back(Ok(AnswerEvent::ToolCall(call.into_tool_call())));
        }
    }

    /// Ends the answer as the provider said. A call that was cut off is left out; one with broken
    /// arguments in a finished answer is the model's mistake, which it can be told.
    pub fn end(&mut self) {
        if self.is_over {
            return;
        }
        let stated_end = self.stated_end.unwrap_or(StatedEnd::Whole);
        if stated_end == StatedEnd::Whole {
            self.release_calls(self.open_calls.len());
        } else {
            self.release_whole_calls();
        }
        let end = match stated_end {
            StatedEnd::CutOff => AnswerEnd::CutOff,
            StatedEnd::Declined => AnswerEnd::Declined,
            // Not every server says that it waits for the results of its calls.
            StatedEnd::Whole if self.has_called_a_tool => AnswerEnd::ToolsCalled,
            StatedEnd::Whole => AnswerEnd::Finished,
        };
        if let Some(answered_turn) = self.answered_turn.take()
            && end != AnswerEnd::Declined
        {
            self.ready.push_back(Ok(AnswerEvent::Turn(answered_turn)));
        }
        self.ready
            .extend(self.usage.map(|usage| Ok(AnswerEvent::Usage(usage))));
        self.ready.push_back(Ok(AnswerEvent::Ended(end)));
        self.is_over = true;
    }

    /// Ends the answer when nothing more comes: whole when the provider gave the reason of its end.
    fn end_without_mark(&mut self, kind: FailureKind) {
        if self.is_over {
            return;
        }
        if self.stated_end.is_some() {
            self.end();
        } else {
            self.fail(kind.into());
        }
    }

    /// Ends the answer with a failure, after the calls that are whole.
    pub fn fail(&mut self, failure: ProviderFailure) {
        self.release_whole_calls();
        self.ready.push_back(Err(failure));
        self.is_over = true;
    }
}

/// Whether the text is a JSON object, as the arguments of a call are.
pub fn is_json_object(text: &str) -> bool {
    serde_json::from_str::<Map<String, Value>>(text).is_ok()
}
