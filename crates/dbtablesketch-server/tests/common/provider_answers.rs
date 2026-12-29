//! What a provider of each kind says, event for event, so that one list of tests runs on every adapter
//! (AI-11.9). The shapes are copied from the documentation, read on 2026-12-30:
//! - Chat Completions: <https://developers.openai.com/api/reference/resources/chat/subresources/completions/streaming-events>
//! - Messages API: <https://platform.claude.com/docs/en/build-with-claude/streaming>

use dbtablesketch_server::features::assistant::provider::AnswerEnd;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use serde_json::{Value, json};

/// The last event of Chat Completions.
pub const DONE: &str = "data: [DONE]\n\n";

/// An event of Chat Completions with one choice.
pub fn completion_chunk(delta: Value, finish_reason: Option<&str>) -> String {
    let chunk = json!({
        "id": "chatcmpl-123",
        "object": "chat.completion.chunk",
        "created": 1_694_268_190,
        "model": "example-model",
        "system_fingerprint": "fp_44709d6fcb",
        "choices": [{
            "index": 0,
            "delta": delta,
            "logprobs": null,
            "finish_reason": finish_reason,
        }],
        "obfuscation": "r4N7vQ2m",
    });
    format!("data: {chunk}\n\n")
}

/// An event of the Messages API, which has its type as its name too.
pub fn message_event(event: Value) -> String {
    let event_type = event["type"].as_str().expect("an event has a type");
    format!("event: {event_type}\ndata: {event}\n\n")
}

/// The beginning of a block of the Messages API.
pub fn block_start(index: u64, content_block: Value) -> String {
    message_event(json!({
        "type": "content_block_start",
        "index": index,
        "content_block": content_block,
    }))
}

/// The next piece of a block of the Messages API.
pub fn block_delta(index: u64, delta: Value) -> String {
    message_event(json!({"type": "content_block_delta", "index": index, "delta": delta}))
}

/// The end of a block of the Messages API.
pub fn block_stop(index: u64) -> String {
    message_event(json!({"type": "content_block_stop", "index": index}))
}

/// Writes an answer in the events of its kind.
pub struct AnswerWriter {
    kind: ProviderKind,
    /// The events nobody has taken yet.
    events: String,
    /// The texts, calls and other blocks so far.
    block_count: u64,
    call_count: u64,
    /// Whether the last block of the Messages API is still open, and is a text.
    open_block_is_text: Option<bool>,
}

impl AnswerWriter {
    /// An answer that has begun and says nothing yet. The model read 1,117 tokens.
    pub fn new(kind: ProviderKind) -> Self {
        let events = match kind {
            ProviderKind::OpenaiCompatible => {
                completion_chunk(json!({"role": "assistant", "content": ""}), None)
            }
            ProviderKind::Anthropic => message_event(json!({
                "type": "message_start",
                "message": {
                    "id": "msg_1nZdL29xx5MUA1yADyHTEsnR8uuvGzszyY",
                    "type": "message",
                    "role": "assistant",
                    "content": [],
                    "model": "example-model",
                    "stop_reason": null,
                    "stop_sequence": null,
                    "usage": {"input_tokens": 1117, "output_tokens": 1},
                },
            })),
        };
        Self {
            kind,
            events,
            block_count: 0,
            call_count: 0,
            open_block_is_text: None,
        }
    }

    /// The next piece of the text.
    pub fn text(mut self, text: &str) -> Self {
        match self.kind {
            ProviderKind::OpenaiCompatible => {
                self.events += &completion_chunk(json!({"content": text}), None);
            }
            ProviderKind::Anthropic => {
                if self.open_block_is_text != Some(true) {
                    self = self.open_block(json!({"type": "text", "text": ""}), true);
                }
                let delta = json!({"type": "text_delta", "text": text});
                self.events += &block_delta(self.block_count - 1, delta);
            }
        }
        self
    }

    /// A call whose arguments come in these pieces. In the Messages API its block stays open until
    /// something follows.
    pub fn call(mut self, id: &str, name: &str, argument_pieces: &[&str]) -> Self {
        let call_index = self.call_count;
        self.call_count += 1;
        match self.kind {
            ProviderKind::OpenaiCompatible => {
                let first_piece = json!({
                    "index": call_index,
                    "id": id,
                    "type": "function",
                    "function": {"name": name, "arguments": ""},
                });
                self.events += &completion_chunk(json!({"tool_calls": [first_piece]}), None);
                for arguments in argument_pieces {
                    let piece = json!({"index": call_index, "function": {"arguments": arguments}});
                    self.events += &completion_chunk(json!({"tool_calls": [piece]}), None);
                }
            }
            ProviderKind::Anthropic => {
                let block = json!({"type": "tool_use", "id": id, "name": name, "input": {}});
                self = self.open_block(block, false);
                for arguments in argument_pieces {
                    let delta = json!({"type": "input_json_delta", "partial_json": arguments});
                    self.events += &block_delta(self.block_count - 1, delta);
                }
            }
        }
        self
    }

    /// These events, whatever they are.
    pub fn raw(mut self, events: &str) -> Self {
        self.events += events;
        self
    }

    /// The reason of the end, with the 46 tokens the model wrote where the kind has them.
    pub fn reason(mut self, reason: &str) -> Self {
        match self.kind {
            ProviderKind::OpenaiCompatible => {
                self.events += &completion_chunk(json!({}), Some(reason));
            }
            ProviderKind::Anthropic => {
                self = self.close_block();
                self.events += &message_event(json!({
                    "type": "message_delta",
                    "delta": {"stop_reason": reason, "stop_sequence": null},
                    "usage": {"output_tokens": 46},
                }));
            }
        }
        self
    }

    /// The last event.
    pub fn last_event(mut self) -> Self {
        self.events += &last_event(self.kind);
        self
    }

    /// The whole end of an answer that ended for this reason.
    pub fn end(self, end: AnswerEnd) -> Self {
        let reason = reason_of(self.kind, end);
        self.reason(reason).last_event()
    }

    /// The events since the last time.
    pub fn take(&mut self) -> String {
        std::mem::take(&mut self.events)
    }

    fn open_block(mut self, content_block: Value, is_text: bool) -> Self {
        self = self.close_block();
        self.events += &block_start(self.block_count, content_block);
        self.block_count += 1;
        self.open_block_is_text = Some(is_text);
        self
    }

    fn close_block(mut self) -> Self {
        if self.open_block_is_text.take().is_some() {
            self.events += &block_stop(self.block_count - 1);
        }
        self
    }
}

/// The last event of an answer.
pub fn last_event(kind: ProviderKind) -> String {
    match kind {
        ProviderKind::OpenaiCompatible => DONE.to_owned(),
        ProviderKind::Anthropic => message_event(json!({"type": "message_stop"})),
    }
}

/// The documented reason of this end.
pub fn reason_of(kind: ProviderKind, end: AnswerEnd) -> &'static str {
    match (kind, end) {
        (ProviderKind::OpenaiCompatible, AnswerEnd::Finished) => "stop",
        (ProviderKind::OpenaiCompatible, AnswerEnd::ToolsCalled) => "tool_calls",
        (ProviderKind::OpenaiCompatible, AnswerEnd::CutOff) => "length",
        (ProviderKind::OpenaiCompatible, AnswerEnd::Declined) => "content_filter",
        (ProviderKind::Anthropic, AnswerEnd::Finished) => "end_turn",
        (ProviderKind::Anthropic, AnswerEnd::ToolsCalled) => "tool_use",
        (ProviderKind::Anthropic, AnswerEnd::CutOff) => "max_tokens",
        (ProviderKind::Anthropic, AnswerEnd::Declined) => "refusal",
    }
}

/// An error in the form of its kind. `code` is the exact code, `None` for an error with a type alone.
pub fn error_body(
    kind: ProviderKind,
    error_type: &str,
    code: Option<&str>,
    message: &str,
) -> Value {
    match kind {
        ProviderKind::OpenaiCompatible => json!({
            "error": {"message": message, "type": error_type, "param": null, "code": code},
        }),
        // <https://platform.claude.com/docs/en/api/errors>, Error shapes and Error codes.
        ProviderKind::Anthropic => {
            let mut error = json!({"type": error_type, "message": message});
            if let Some(code) = code {
                error["details"] = json!({"error_code": code});
            }
            json!({"type": "error", "error": error, "request_id": "req_011CSHoEeqs5C35K2UUqR7Fy"})
        }
    }
}

/// The same error inside a stream.
pub fn error_event(kind: ProviderKind, body: &Value) -> String {
    match kind {
        ProviderKind::OpenaiCompatible => format!("data: {body}\n\n"),
        ProviderKind::Anthropic => message_event(body.clone()),
    }
}
