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

use async_trait::async_trait;
use hyper::header::AUTHORIZATION;
use serde::Deserialize;
use serde_json::{Value, json};

use super::coming_answer::{
    AnswerInParts, EventReader, OpenCall, StatedEnd, answer_stream, is_json_object,
};
use super::http_client::{ProviderHttpClient, refusal, secret_header};
use crate::features::assistant::provider::{
    AnswerStream, AskedProvider, AssistantMessage, AssistantProvider, AssistantRequest,
    AssistantTool, FailureKind, ProviderFailure, TokenUsage, ToolCall,
};

/// What comes after the provider's address.
const COMPLETIONS_PATH: &str = "/chat/completions";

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
        let mut headers = Vec::new();
        if let Some(provider_key) = &provider.provider_key {
            let bearer_token = format!("Bearer {}", provider_key.value());
            headers.push(secret_header(AUTHORIZATION, &bearer_token)?);
        }
        let json = request_body(provider, request).to_string().into_bytes();
        let body = self
            .http_client
            .post_for_events(&address, headers, json)
            .await?;
        Ok(answer_stream(body, CompletionReader::default()))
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
            AssistantMessage::Model {
                text, tool_calls, ..
            } => {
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

/// Whether the piece belongs to this call. Only a first piece has a name; a server may give every call
/// the same index, or none.
fn continues(call: &OpenCall, piece: &ToolCallPiece, id: &str, name: &str) -> bool {
    let is_other_call = !name.is_empty()
        && if id.is_empty() {
            piece.index.is_none()
        } else {
            !call.id.is_empty() && id != call.id
        };
    !is_other_call && (piece.index.is_none() || piece.index == call.index)
}

/// Reads the events of one answer.
#[derive(Default)]
struct CompletionReader {
    has_refused: bool,
}

impl EventReader for CompletionReader {
    fn take_event(&mut self, data: &str, answer: &mut AnswerInParts) {
        let Ok(chunk) = serde_json::from_str::<CompletionChunk>(data) else {
            answer.fail(FailureKind::NotUnderstood.into());
            return;
        };
        if let Some(error) = chunk.error {
            answer.fail(refusal(&error));
            return;
        }
        if let Some(usage) = chunk.usage {
            answer.usage = Some(TokenUsage {
                input_tokens: usage.prompt_tokens.unwrap_or_default(),
                output_tokens: usage.completion_tokens.unwrap_or_default(),
            });
        }
        // One answer is asked for, so there is one choice.
        let Some(choice) = chunk.choices.and_then(|choices| choices.into_iter().next()) else {
            return;
        };
        if let Some(delta) = choice.delta {
            self.take_delta(delta, answer);
        }
        if let Some(finish_reason) = choice.finish_reason {
            answer.stated_end = Some(match finish_reason.as_str() {
                "length" => StatedEnd::CutOff,
                "content_filter" => StatedEnd::Declined,
                _ if self.has_refused => StatedEnd::Declined,
                _ => StatedEnd::Whole,
            });
        }
    }
}

impl CompletionReader {
    fn take_delta(&mut self, delta: ChunkDelta, answer: &mut AnswerInParts) {
        answer.add_text(delta.content.unwrap_or_default());
        self.has_refused |= delta.refusal.is_some_and(|refusal| !refusal.is_empty());
        for piece in delta.tool_calls.unwrap_or_default() {
            take_tool_call_piece(piece, answer);
        }
    }
}

fn take_tool_call_piece(mut piece: ToolCallPiece, answer: &mut AnswerInParts) {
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
    let open_call = answer
        .open_calls()
        .find(|call| continues(call, &piece, &id, &name));
    if let Some(call) = open_call {
        let byte_count = id.len() + arguments.len();
        if call.id.is_empty() {
            call.id = id;
        }
        call.arguments.push_str(&arguments);
        answer.keep_bytes(byte_count);
    } else if !name.is_empty() {
        answer.open_call(OpenCall {
            index: piece.index,
            id,
            name,
            arguments,
        });
    }
}
