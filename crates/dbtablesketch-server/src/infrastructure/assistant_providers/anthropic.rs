//! The adapter for the Messages API (AI-11, D32).
//!
//! Read on 2026-12-30, all below <https://platform.claude.com/docs/en/>:
//! - `api/messages/create` and `api/versioning`: the request and its version
//! - `build-with-claude/streaming`: the events, `ping` and unknown ones among them, an `error` after a
//!   200, and token counts that are totals
//! - `build-with-claude/handling-stop-reasons`: the reasons of the end
//! - `build-with-claude/prompt-caching`: a mark on the instructions covers the tools too
//! - `build-with-claude/thinking/reference/blocks`: with the results of tools, every thinking block of
//!   the turn goes back unchanged. Current models think without being asked.

use async_trait::async_trait;
use hyper::header::{HeaderName, HeaderValue};
use serde::Deserialize;
use serde_json::{Value, json};

use super::coming_answer::{
    AnswerInParts, EventReader, OpenCall, StatedEnd, answer_stream, is_json_object, new_call_id,
};
use super::http_client::{ProviderHttpClient, refusal, secret_header};
use crate::features::assistant::provider::{
    AnswerStream, AnsweredTurn, AskedProvider, AssistantMessage, AssistantProvider,
    AssistantRequest, AssistantTool, FailureKind, ProviderFailure, TokenUsage, ToolCall,
};

/// What comes after the provider's address, which ends in `/v1` as for the other kind.
const MESSAGES_PATH: &str = "/messages";

/// The header of the key.
const KEY_HEADER: HeaderName = HeaderName::from_static("x-api-key");

/// The header of the API's version, which every request needs.
const VERSION_HEADER: HeaderName = HeaderName::from_static("anthropic-version");
const API_VERSION: HeaderValue = HeaderValue::from_static("2026-10-21");

/// A provider that speaks the Messages API.
pub struct AnthropicProvider {
    http_client: ProviderHttpClient,
}

impl AnthropicProvider {
    /// The adapter on this client.
    pub fn new(http_client: ProviderHttpClient) -> Self {
        Self { http_client }
    }
}

#[async_trait]
impl AssistantProvider for AnthropicProvider {
    async fn ask(
        &self,
        provider: &AskedProvider,
        request: &AssistantRequest,
    ) -> Result<AnswerStream, ProviderFailure> {
        let address = format!("{}{MESSAGES_PATH}", provider.server.address);
        let mut headers = vec![(VERSION_HEADER, API_VERSION)];
        if let Some(provider_key) = &provider.provider_key {
            headers.push(secret_header(KEY_HEADER, provider_key.value())?);
        }
        let json = request_body(provider, request).to_string().into_bytes();
        let body = self
            .http_client
            .post_for_events(&address, headers, json)
            .await?;
        Ok(answer_stream(body, MessageReader::default()))
    }
}

/// The request as this API has it. The reasoning effort is a setting of the other kind only.
fn request_body(provider: &AskedProvider, request: &AssistantRequest) -> Value {
    let messages: Vec<Value> = request.messages.iter().filter_map(message_of).collect();
    let mut body = json!({
        "model": provider.model,
        "max_tokens": provider.max_answer_tokens,
        "stream": true,
        // The same in every request, and the tools before it too.
        "system": [{
            "type": "text",
            "text": request.instructions,
            "cache_control": {"type": "ephemeral"},
        }],
        "messages": messages,
    });
    if !request.tools.is_empty() {
        body["tools"] = request.tools.iter().map(tool_definition).collect();
    }
    body
}

/// One turn, `None` for one of the model without anything in it, which the API refuses.
fn message_of(message: &AssistantMessage) -> Option<Value> {
    match message {
        AssistantMessage::Person(text) => Some(json!({"role": "user", "content": text})),
        AssistantMessage::Model {
            answered_turn: Some(AnsweredTurn(content)),
            ..
        } => Some(json!({"role": "assistant", "content": content})),
        AssistantMessage::Model {
            text, tool_calls, ..
        } => {
            let content: Vec<Value> = text_block(text)
                .into_iter()
                .chain(tool_calls.iter().map(tool_use_block))
                .collect();
            (!content.is_empty()).then(|| json!({"role": "assistant", "content": content}))
        }
        AssistantMessage::ToolResults(results) => {
            let content: Vec<Value> = results
                .iter()
                .map(|result| {
                    json!({
                        "type": "tool_result",
                        "tool_use_id": result.call_id,
                        "content": result.content,
                    })
                })
                .collect();
            Some(json!({"role": "user", "content": content}))
        }
    }
}

/// A block of text, `None` for one the API refuses as empty.
fn text_block(text: &str) -> Option<Value> {
    (!text.trim().is_empty()).then(|| json!({"type": "text", "text": text}))
}

/// A call with its arguments as the object the API asks for. When they are none, the result of the call
/// tells the model what was wrong with them.
fn tool_use_block(call: &ToolCall) -> Value {
    let arguments = serde_json::from_str::<Value>(&call.arguments)
        .ok()
        .filter(Value::is_object)
        .unwrap_or_else(|| json!({}));
    json!({"type": "tool_use", "id": call.id, "name": call.name, "input": arguments})
}

fn tool_definition(tool: &AssistantTool) -> Value {
    json!({
        "name": tool.name,
        "description": tool.description,
        "input_schema": tool.argument_schema,
    })
}

/// An event, with the fields that are read of it.
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum MessageEvent {
    MessageStart {
        message: Option<StartedMessage>,
    },
    ContentBlockStart {
        index: Option<u64>,
        content_block: Value,
    },
    ContentBlockDelta {
        index: Option<u64>,
        delta: EventDelta,
    },
    ContentBlockStop,
    MessageDelta {
        delta: Option<EventDelta>,
        usage: Option<EventUsage>,
    },
    MessageStop,
    /// `ping`, and what a later version adds.
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
struct StartedMessage {
    usage: Option<EventUsage>,
}

/// The change of a block or of the message.
#[derive(Deserialize)]
struct EventDelta {
    text: Option<String>,
    partial_json: Option<String>,
    thinking: Option<String>,
    signature: Option<String>,
    stop_reason: Option<String>,
}

/// Totals so far, not what is new.
#[derive(Default, Deserialize)]
struct EventUsage {
    input_tokens: Option<u64>,
    cache_creation_input_tokens: Option<u64>,
    cache_read_input_tokens: Option<u64>,
    output_tokens: Option<u64>,
}

/// A block of the answer, kept to send the turn back.
enum AnsweredBlock {
    Text(String),
    ToolUse(ToolCall),
    Thinking {
        thinking: String,
        signature: String,
    },
    /// Thinking that came whole and encrypted.
    RedactedThinking(Value),
}

/// Reads the events of one answer.
#[derive(Default)]
struct MessageReader {
    /// By the index their pieces name.
    blocks: Vec<(Option<u64>, AnsweredBlock)>,
    usage: EventUsage,
}

impl EventReader for MessageReader {
    fn take_event(&mut self, data: &str, answer: &mut AnswerInParts) {
        let Ok(event) = serde_json::from_str::<Value>(data) else {
            answer.fail(FailureKind::NotUnderstood.into());
            return;
        };
        if event.get("error").is_some_and(|error| !error.is_null()) {
            answer.fail(refusal(&event));
            return;
        }
        let Ok(event) = serde_json::from_value::<MessageEvent>(event) else {
            answer.fail(FailureKind::NotUnderstood.into());
            return;
        };
        match event {
            MessageEvent::MessageStart { message } => {
                self.take_usage(message.and_then(|message| message.usage), answer);
            }
            MessageEvent::ContentBlockStart {
                index,
                content_block,
            } => self.begin_block(index, content_block, answer),
            MessageEvent::ContentBlockDelta { index, delta } => {
                self.continue_block(index, delta, answer);
            }
            MessageEvent::ContentBlockStop => answer.release_whole_calls(),
            MessageEvent::MessageDelta { delta, usage } => {
                self.take_usage(usage, answer);
                if let Some(stop_reason) = delta.and_then(|delta| delta.stop_reason) {
                    let stated_end = stated_end(&stop_reason);
                    answer.stated_end = Some(stated_end);
                    answer.answered_turn = self.answered_turn(stated_end);
                }
            }
            MessageEvent::MessageStop => answer.end(),
            MessageEvent::Other => {}
        }
    }
}

fn stated_end(stop_reason: &str) -> StatedEnd {
    match stop_reason {
        "max_tokens" | "model_context_window_exceeded" => StatedEnd::CutOff,
        "refusal" => StatedEnd::Declined,
        _ => StatedEnd::Whole,
    }
}

impl MessageReader {
    fn begin_block(&mut self, index: Option<u64>, block: Value, answer: &mut AnswerInParts) {
        let text_of = |field: &str| {
            let text = block.get(field).and_then(Value::as_str);
            text.unwrap_or_default().to_owned()
        };
        let answered_block = match block.get("type").and_then(Value::as_str) {
            Some("text") => {
                let text = text_of("text");
                answer.add_text(text.clone());
                AnsweredBlock::Text(text)
            }
            Some("tool_use") => {
                let id = Some(text_of("id"))
                    .filter(|id| !id.is_empty())
                    .unwrap_or_else(new_call_id);
                // Empty here, with the arguments in the pieces, but for a server that sends them whole.
                let arguments = block
                    .get("input")
                    .filter(|input| input.as_object().is_some_and(|input| !input.is_empty()))
                    .map(Value::to_string)
                    .unwrap_or_default();
                let call = ToolCall {
                    id,
                    name: text_of("name"),
                    arguments,
                };
                answer.open_call(OpenCall {
                    index,
                    id: call.id.clone(),
                    name: call.name.clone(),
                    arguments: call.arguments.clone(),
                });
                AnsweredBlock::ToolUse(call)
            }
            Some("thinking") => AnsweredBlock::Thinking {
                thinking: text_of("thinking"),
                signature: text_of("signature"),
            },
            Some("redacted_thinking") => AnsweredBlock::RedactedThinking(block),
            _ => return,
        };
        answer.keep_bytes(size_of::<AnsweredBlock>() + answered_block.byte_count());
        self.blocks.push((index, answered_block));
    }

    fn continue_block(
        &mut self,
        index: Option<u64>,
        delta: EventDelta,
        answer: &mut AnswerInParts,
    ) {
        let block = self
            .blocks
            .iter_mut()
            .rev()
            .find(|(block_index, _)| *block_index == index);
        let Some((_, block)) = block else {
            return;
        };
        let byte_count_before = block.byte_count();
        match block {
            AnsweredBlock::Text(text) => {
                let new_text = delta.text.unwrap_or_default();
                text.push_str(&new_text);
                answer.add_text(new_text);
            }
            AnsweredBlock::ToolUse(call) => {
                let new_arguments = delta.partial_json.unwrap_or_default();
                call.arguments.push_str(&new_arguments);
                if let Some(open_call) = answer.open_calls().find(|open| open.id == call.id) {
                    open_call.arguments.push_str(&new_arguments);
                }
            }
            AnsweredBlock::Thinking {
                thinking,
                signature,
            } => {
                thinking.push_str(&delta.thinking.unwrap_or_default());
                signature.push_str(&delta.signature.unwrap_or_default());
            }
            AnsweredBlock::RedactedThinking(_) => {}
        }
        answer.keep_bytes(block.byte_count() - byte_count_before);
    }

    fn take_usage(&mut self, usage: Option<EventUsage>, answer: &mut AnswerInParts) {
        let Some(usage) = usage else {
            return;
        };
        let total = &mut self.usage;
        for (new_count, count) in [
            (usage.input_tokens, &mut total.input_tokens),
            (
                usage.cache_creation_input_tokens,
                &mut total.cache_creation_input_tokens,
            ),
            (
                usage.cache_read_input_tokens,
                &mut total.cache_read_input_tokens,
            ),
            (usage.output_tokens, &mut total.output_tokens),
        ] {
            *count = new_count.or(*count);
        }
        // `input_tokens` leaves out what went through the cache.
        let input_tokens = [
            total.input_tokens,
            total.cache_creation_input_tokens,
            total.cache_read_input_tokens,
        ]
        .into_iter()
        .flatten()
        .fold(0, u64::saturating_add);
        answer.usage = Some(TokenUsage {
            input_tokens,
            output_tokens: total.output_tokens.unwrap_or_default(),
        });
    }

    /// The turn as it goes back, `None` without thinking, since text and calls alone can be written
    /// again. An answer that is not whole ends before its first call that is not, as the calls given
    /// away do: each call that goes back needs a result.
    fn answered_turn(&self, stated_end: StatedEnd) -> Option<AnsweredTurn> {
        let has_thinking = self.blocks.iter().any(|(_, block)| {
            matches!(
                block,
                AnsweredBlock::Thinking { .. } | AnsweredBlock::RedactedThinking(_)
            )
        });
        if !has_thinking {
            return None;
        }
        let content: Vec<Value> = self
            .blocks
            .iter()
            .map(|(_, block)| block)
            .take_while(|block| match block {
                AnsweredBlock::ToolUse(call) => {
                    stated_end == StatedEnd::Whole || is_json_object(&call.arguments)
                }
                _ => true,
            })
            .filter_map(AnsweredBlock::sent_back)
            .collect();
        (!content.is_empty()).then(|| AnsweredTurn(content.into()))
    }
}

impl AnsweredBlock {
    /// The block in a request, `None` for one the API would refuse: a text without a character, or
    /// thinking that was cut off before its signature.
    fn sent_back(&self) -> Option<Value> {
        match self {
            Self::Text(text) => text_block(text),
            Self::ToolUse(call) => Some(tool_use_block(call)),
            Self::Thinking {
                thinking,
                signature,
            } => (!signature.is_empty())
                .then(|| json!({"type": "thinking", "thinking": thinking, "signature": signature})),
            Self::RedactedThinking(block) => Some(block.clone()),
        }
    }

    /// The bytes of its texts.
    fn byte_count(&self) -> usize {
        match self {
            Self::Text(text) => text.len(),
            Self::ToolUse(call) => call.id.len() + call.name.len() + call.arguments.len(),
            Self::Thinking {
                thinking,
                signature,
            } => thinking.len() + signature.len(),
            Self::RedactedThinking(block) => {
                let data = block.get("data").and_then(Value::as_str);
                data.map_or(0, str::len)
            }
        }
    }
}
