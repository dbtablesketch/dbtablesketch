//! The adapter for Chat Completions, which most providers and local servers speak (AI-11, D32). It
//! sends only fields that OpenAI, Ollama, llama.cpp and vLLM all know, and reads what the last three
//! leave out or send another way.
//!
//! Read on 2026-12-30:
//! - <https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create>
//!   and its streaming events: OpenAI's reasoning models refuse `max_tokens`
//! - <https://docs.ollama.com/api/openai-compatibility>, with `openai/openai.go` and
//!   `middleware/openai.go` of its source: no `tool_choice`, a call comes whole, and arguments that are
//!   no JSON object are refused when they are sent back
//! - `tools/server/server-schema.cpp` of llama.cpp and `chat_completion/protocol.py` of vLLM: both know
//!   `max_completion_tokens` and `stream_options`

use std::collections::VecDeque;
use std::mem::size_of;

use async_trait::async_trait;
use futures_util::stream::unfold;
use hyper::header::{AUTHORIZATION, HeaderValue};
use serde::Deserialize;
use serde_json::{Map, Value, json};
use uuid::Uuid;

use super::event_stream::EventStreamReader;
use super::http_client::{EventBody, ProviderHttpClient, refusal};
use crate::features::assistant::provider::{
    AnswerEnd, AnswerEvent, AnswerStream, AskedProvider, AssistantMessage, AssistantProvider,
    AssistantRequest, AssistantTool, FailureKind, ProviderFailure, TokenUsage, ToolCall,
};

/// What comes after the provider's address.
const COMPLETIONS_PATH: &str = "/chat/completions";

/// The data of the last event.
const END_MARK: &str = "[DONE]";

/// The most memory the calls of one answer may take.
const MAX_TOOL_CALL_BYTES: usize = 4 * 1024 * 1024;

/// A provider that speaks Chat Completions.
pub struct OpenaiCompatibleProvider {
    http_client: ProviderHttpClient,
}

impl OpenaiCompatibleProvider {
    /// The adapter on this client.
    pub fn new(http_client: ProviderHttpClient) -> Self {
        Self { http_client }
    }
}

#[async_trait]
impl AssistantProvider for OpenaiCompatibleProvider {
    async fn ask(
        &self,
        provider: &AskedProvider,
        request: &AssistantRequest,
    ) -> Result<AnswerStream, ProviderFailure> {
        let address = format!("{}{COMPLETIONS_PATH}", provider.server.address);
        let key_header = match &provider.provider_key {
            Some(provider_key) => {
                let value = HeaderValue::from_str(&format!("Bearer {}", provider_key.value()))
                    .map_err(|_| FailureKind::NotConnected)?;
                Some((AUTHORIZATION, value))
            }
            None => None,
        };
        let json = request_body(provider, request).to_string().into_bytes();
        let body = self
            .http_client
            .post_for_events(&address, key_header, json)
            .await?;
        let answer = ComingAnswer {
            body,
            reader: EventStreamReader::default(),
            completion: Completion::default(),
        };
        Ok(Box::pin(unfold(answer, ComingAnswer::next_event)))
    }
}

/// The request as this API has it.
fn request_body(provider: &AskedProvider, request: &AssistantRequest) -> Value {
    let mut messages = vec![json!({"role": "system", "content": request.instructions})];
    for message in &request.messages {
        match message {
            AssistantMessage::Person(text) => {
                messages.push(json!({"role": "user", "content": text}));
            }
            AssistantMessage::Model { text, tool_calls } => {
                messages.push(model_message(text, tool_calls));
            }
            AssistantMessage::ToolResults(results) => {
                messages.extend(results.iter().map(|result| {
                    json!({"role": "tool", "tool_call_id": result.call_id, "content": result.content})
                }));
            }
        }
    }
    let mut body = json!({
        "model": provider.model,
        "messages": messages,
        "stream": true,
        "stream_options": {"include_usage": true},
        "max_completion_tokens": provider.max_answer_tokens,
    });
    // An empty list is refused by some servers.
    if !request.tools.is_empty() {
        body["tools"] = request.tools.iter().map(tool_definition).collect();
    }
    if !provider.reasoning_effort.is_empty() {
        body["reasoning_effort"] = json!(provider.reasoning_effort);
    }
    body
}

/// A turn of the model, with `null` for a text it did not write.
fn model_message(text: &str, tool_calls: &[ToolCall]) -> Value {
    let content = if text.is_empty() && !tool_calls.is_empty() {
        Value::Null
    } else {
        json!(text)
    };
    let mut message = json!({"role": "assistant", "content": content});
    if !tool_calls.is_empty() {
        message["tool_calls"] = tool_calls
            .iter()
            .map(|call| {
                // Some servers refuse the whole request for arguments that are no object; the result of
                // the call tells the model what was wrong with them.
                let arguments = if is_json_object(&call.arguments) {
                    &call.arguments
                } else {
                    "{}"
                };
                json!({
                    "id": call.id,
                    "type": "function",
                    "function": {"name": call.name, "arguments": arguments},
                })
            })
            .collect();
    }
    message
}

fn tool_definition(tool: &AssistantTool) -> Value {
    json!({
        "type": "function",
        "function": {
            "name": tool.name,
            "description": tool.description,
            "parameters": tool.argument_schema,
        },
    })
}

fn is_json_object(text: &str) -> bool {
    serde_json::from_str::<Map<String, Value>>(text).is_ok()
}

/// The fields read of an event. Everything may be missing or `null`, and what is unknown is left out.
#[derive(Deserialize)]
struct CompletionChunk {
    choices: Option<Vec<ChunkChoice>>,
    usage: Option<ChunkUsage>,
    error: Option<Value>,
}

#[derive(Deserialize)]
struct ChunkChoice {
    delta: Option<ChunkDelta>,
    finish_reason: Option<String>,
}

#[derive(Deserialize)]
struct ChunkDelta {
    content: Option<String>,
    refusal: Option<String>,
    tool_calls: Option<Vec<ToolCallPiece>>,
}

#[derive(Deserialize)]
struct ToolCallPiece {
    index: Option<u64>,
    id: Option<String>,
    function: Option<FunctionPiece>,
}

#[derive(Deserialize)]
struct FunctionPiece {
    name: Option<String>,
    /// A text, or the object itself from some servers.
    arguments: Option<Value>,
}

#[derive(Deserialize)]
struct ChunkUsage {
    prompt_tokens: Option<u64>,
    completion_tokens: Option<u64>,
}

/// An answer on its way.
struct ComingAnswer {
    body: EventBody,
    reader: EventStreamReader,
    completion: Completion,
}

impl ComingAnswer {
    /// The next piece, `None` after the last.
    async fn next_event(mut self) -> Option<(Result<AnswerEvent, ProviderFailure>, Self)> {
        loop {
            if let Some(event) = self.completion.ready.pop_front() {
                return Some((event, self));
            }
            if self.completion.is_over {
                return None;
            }
            match self.body.next_bytes().await {
                Ok(Some(bytes)) => match self.reader.read(&bytes) {
                    Ok(events) => {
                        for data in events {
                            self.completion.take_event(&data);
                        }
                    }
                    Err(_) => self.completion.fail(FailureKind::NotUnderstood.into()),
                },
                Ok(None) => {
                    if let Some(data) = self.reader.finish() {
                        self.completion.take_event(&data);
                    }
                    self.completion.end_without_mark(FailureKind::BrokenOff);
                }
                Err(kind) => self.completion.end_without_mark(kind),
            }
        }
    }
}

/// A call whose pieces still come.
struct OpenCall {
    index: Option<u64>,
    id: String,
    name: String,
    arguments: String,
}

impl OpenCall {
    /// Whether the piece belongs to this call. Only a first piece has a name; a server may give every
    /// call the same index, or none.
    fn continues_with(&self, piece: &ToolCallPiece, id: &str, name: &str) -> bool {
        let is_other_call = !name.is_empty()
            && if id.is_empty() {
                piece.index.is_none()
            } else {
                !self.id.is_empty() && id != self.id
            };
        !is_other_call && (piece.index.is_none() || piece.index == self.index)
    }

    fn into_tool_call(self) -> ToolCall {
        ToolCall {
            id: if self.id.is_empty() {
                format!("call_{}", Uuid::now_v7().simple())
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

/// Puts an answer together from its events.
#[derive(Default)]
struct Completion {
    /// What nobody has taken yet.
    ready: VecDeque<Result<AnswerEvent, ProviderFailure>>,
    is_over: bool,
    open_calls: Vec<OpenCall>,
    tool_call_bytes: usize,
    has_called_a_tool: bool,
    is_refused: bool,
    usage: Option<TokenUsage>,
    /// Said before the usage and [`END_MARK`] come.
    finish_reason: Option<String>,
}

impl Completion {
    fn take_event(&mut self, data: &str) {
        if self.is_over {
            return;
        }
        if data.trim() == END_MARK {
            self.end();
            return;
        }
        let Ok(chunk) = serde_json::from_str::<CompletionChunk>(data) else {
            self.fail(FailureKind::NotUnderstood.into());
            return;
        };
        if let Some(error) = chunk.error {
            self.fail(refusal(&error));
            return;
        }
        if let Some(usage) = chunk.usage {
            self.usage = Some(TokenUsage {
                input_tokens: usage.prompt_tokens.unwrap_or_default(),
                output_tokens: usage.completion_tokens.unwrap_or_default(),
            });
        }
        // One answer is asked for, so there is one choice.
        let Some(choice) = chunk.choices.and_then(|choices| choices.into_iter().next()) else {
            return;
        };
        if let Some(delta) = choice.delta {
            self.take_delta(delta);
        }
        if choice.finish_reason.is_some() {
            self.finish_reason = choice.finish_reason;
        }
    }

    fn take_delta(&mut self, delta: ChunkDelta) {
        if let Some(text) = delta.content.filter(|text| !text.is_empty()) {
            self.ready.push_back(Ok(AnswerEvent::Text(text)));
        }
        self.is_refused |= delta.refusal.is_some_and(|refusal| !refusal.is_empty());
        for piece in delta.tool_calls.unwrap_or_default() {
            self.take_tool_call_piece(piece);
            if self.tool_call_bytes > MAX_TOOL_CALL_BYTES {
                self.fail(FailureKind::NotUnderstood.into());
                return;
            }
        }
    }

    fn take_tool_call_piece(&mut self, mut piece: ToolCallPiece) {
        let id = piece.id.take().unwrap_or_default();
        let (name, arguments) = match piece.function.take() {
            Some(function) => (function.name.unwrap_or_default(), function.arguments),
            None => (String::new(), None),
        };
        let arguments = match arguments {
            None => String::new(),
            Some(Value::String(text)) => text,
            Some(arguments) => arguments.to_string(),
        };
        self.tool_call_bytes += id.len() + name.len() + arguments.len();
        let open_call = self
            .open_calls
            .iter_mut()
            .rev()
            .find(|call| call.continues_with(&piece, &id, &name));
        if let Some(call) = open_call {
            if call.id.is_empty() {
                call.id = id;
            }
            call.arguments.push_str(&arguments);
        } else if !name.is_empty() {
            self.tool_call_bytes += size_of::<OpenCall>();
            self.release_whole_calls();
            self.open_calls.push(OpenCall {
                index: piece.index,
                id,
                name,
                arguments,
            });
        }
    }

    /// Gives away the calls that are whole, up to the first that is not.
    fn release_whole_calls(&mut self) {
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
    fn end(&mut self) {
        let end = match self.finish_reason.as_deref() {
            Some("length") => Some(AnswerEnd::CutOff),
            Some("content_filter") => Some(AnswerEnd::Declined),
            _ if self.is_refused => Some(AnswerEnd::Declined),
            _ => None,
        };
        if end.is_some() {
            self.release_whole_calls();
        } else {
            self.release_calls(self.open_calls.len());
        }
        // Not every server says `tool_calls` after a call.
        let end = end.unwrap_or(if self.has_called_a_tool {
            AnswerEnd::ToolsCalled
        } else {
            AnswerEnd::Finished
        });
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
        if self.finish_reason.is_some() {
            self.end();
        } else {
            self.fail(kind.into());
        }
    }

    /// Ends the answer with a failure, after the calls that are whole.
    fn fail(&mut self, failure: ProviderFailure) {
        self.release_whole_calls();
        self.ready.push_back(Err(failure));
        self.is_over = true;
    }
}
