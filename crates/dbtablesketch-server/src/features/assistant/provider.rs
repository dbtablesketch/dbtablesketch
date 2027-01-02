//! The port to the provider that answers (AI-11, decision D32): instructions, messages and tools go
//! out, and text, tool calls and the reason of the end come back as a stream. The provider asked is a
//! value of each question, so nothing here or behind it reads the instance's settings.
//!
//! What is asked has no `Debug`, so that no message of a person can reach a log line by accident.

use std::fmt;
use std::pin::Pin;
use std::time::Duration;

use async_trait::async_trait;
use futures_util::Stream;
use serde_json::Value;

use super::settings::{AssistantSettings, DEFAULT_MAX_ANSWER_TOKENS, ProviderKey, ProviderServer};
use crate::config::SecretSetting;

/// The provider one question goes to, and its bounds.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AskedProvider {
    /// The API it speaks and its address.
    pub server: ProviderServer,
    /// The model that answers.
    pub model: String,
    /// The key, `None` for a server that asks for none.
    pub provider_key: Option<SecretSetting>,
    /// The longest answer in tokens.
    pub max_answer_tokens: u32,
    /// The reasoning effort, empty to send none.
    pub reasoning_effort: String,
}

impl AskedProvider {
    /// The instance's provider, `None` when its key must be entered again.
    pub fn of_instance(settings: &AssistantSettings) -> Option<Self> {
        let provider_key = match &settings.provider_key {
            ProviderKey::NotSet => None,
            ProviderKey::Set(provider_key) => Some(provider_key.clone()),
            ProviderKey::EnterAgain => return None,
        };
        Some(Self {
            server: settings.server.clone(),
            model: settings.model.clone(),
            provider_key,
            max_answer_tokens: settings.max_answer_tokens,
            reasoning_effort: settings.reasoning_effort.clone(),
        })
    }

    /// The provider a person chose, with their own key. Its bounds are the server's: the admin chose
    /// theirs for another model, which this one may refuse.
    pub fn of_person(server: ProviderServer, model: String, provider_key: SecretSetting) -> Self {
        Self {
            server,
            model,
            provider_key: Some(provider_key),
            max_answer_tokens: DEFAULT_MAX_ANSWER_TOKENS,
            reasoning_effort: String::new(),
        }
    }
}

/// What the model gets.
#[derive(Clone)]
pub struct AssistantRequest {
    /// What it is told before the conversation, the same in every request.
    pub instructions: String,
    /// The conversation, oldest first.
    pub messages: Vec<AssistantMessage>,
    /// The tools it may call.
    pub tools: Vec<AssistantTool>,
}

/// One turn of the conversation.
#[derive(Clone)]
pub enum AssistantMessage {
    /// What the person wrote, with what the server adds to it.
    Person(String),
    /// What the model answered.
    Model {
        /// Its text, empty when it only called tools.
        text: String,
        /// The tools it called.
        tool_calls: Vec<ToolCall>,
        /// What [`AnswerEvent::Turn`] gave, for the same provider, and then sent in place of the other
        /// two.
        answered_turn: Option<AnsweredTurn>,
    },
    /// The results of the calls of the turn before, all of them.
    ToolResults(Vec<ToolResult>),
}

/// A turn of the model in the provider's own form, with the thinking that must go back unchanged beside
/// the results of its calls. It holds only for the same instructions, tools and messages before it, so
/// it lives as long as one question and is never shown, stored or sent to a browser.
#[derive(Clone, PartialEq, Eq)]
pub struct AnsweredTurn(pub Value);

impl fmt::Debug for AnsweredTurn {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("AnsweredTurn(..)")
    }
}

/// A tool the model may call.
#[derive(Clone)]
pub struct AssistantTool {
    /// Its name: letters, digits, `_` and `-`, at most 64.
    pub name: String,
    /// When and how to call it.
    pub description: String,
    /// The JSON Schema of its arguments. A model may not keep to it.
    pub argument_schema: Value,
}

/// A call of a tool, whole.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ToolCall {
    /// The id its result names.
    pub id: String,
    /// The tool, which may be one that does not exist.
    pub name: String,
    /// The arguments as the model wrote them, which may not be JSON.
    pub arguments: String,
}

/// The result of a call.
#[derive(Clone)]
pub struct ToolResult {
    /// The [`ToolCall::id`].
    pub call_id: String,
    /// What the model reads.
    pub content: String,
}

/// A piece of an answer, in the order the model gives them.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum AnswerEvent {
    /// The next characters of the text.
    Text(String),
    /// A call. One that was cut off never comes.
    ToolCall(ToolCall),
    /// The whole turn, only when the provider needs it back with the results of the calls.
    Turn(AnsweredTurn),
    /// The tokens of the request, when the provider counts them.
    Usage(TokenUsage),
    /// The end. Nothing comes after it.
    Ended(AnswerEnd),
}

/// The tokens of one request.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct TokenUsage {
    /// What the model read.
    pub input_tokens: u64,
    /// What it wrote, its reasoning included.
    pub output_tokens: u64,
}

/// Why an answer ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AnswerEnd {
    /// The model said all it had to say.
    Finished,
    /// It waits for the results of its calls.
    ToolsCalled,
    /// The answer reached the longest one allowed.
    CutOff,
    /// The model or the provider refused to answer.
    Declined,
}

/// Where a request failed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FailureKind {
    /// No connection, also not in time.
    NotConnected,
    /// The certificate or the handshake was refused.
    TlsRefused,
    /// The provider pointed to another address, which is never followed.
    Redirected,
    /// The provider answered with an error, before the stream or in it.
    Refused,
    /// The provider was silent for too long.
    TimedOut,
    /// The connection ended before the answer did.
    BrokenOff,
    /// The answer is not one of this API, or is too large.
    NotUnderstood,
}

/// A request that failed. It holds nothing of the provider's text, which can have a piece of the key
/// in it.
#[derive(Clone, Debug, PartialEq, Eq, thiserror::Error)]
#[error("the assistant's provider failed ({kind:?}, status {status:?}, code {code:?})")]
pub struct ProviderFailure {
    /// Where it failed.
    pub kind: FailureKind,
    /// The HTTP status of the error, also when it came inside a stream and named one.
    pub status: Option<u16>,
    /// The provider's error code, else its error type, only when it looks like one.
    pub code: Option<String>,
    /// How long the provider asks to wait before the next request.
    pub retry_after: Option<Duration>,
}

impl From<FailureKind> for ProviderFailure {
    fn from(kind: FailureKind) -> Self {
        Self {
            kind,
            status: None,
            code: None,
            retry_after: None,
        }
    }
}

/// An answer as it comes. It ends after [`AnswerEvent::Ended`] or the first failure, and dropping it
/// closes the connection.
pub type AnswerStream = Pin<Box<dyn Stream<Item = Result<AnswerEvent, ProviderFailure>> + Send>>;

/// Asks a provider that speaks one kind of API.
#[async_trait]
pub trait AssistantProvider: Send + Sync {
    /// Sends one request, never a second time, and answers once the provider began to.
    async fn ask(
        &self,
        provider: &AskedProvider,
        request: &AssistantRequest,
    ) -> Result<AnswerStream, ProviderFailure>;
}
