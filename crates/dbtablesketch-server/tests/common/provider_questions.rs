//! Asks a provider of either kind and reads what comes back.

use std::time::Duration;

use dbtablesketch_server::config::SecretSetting;
use dbtablesketch_server::features::assistant::provider::{
    AnswerEnd, AnswerEvent, AnswerStream, AskedProvider, AssistantMessage, AssistantProvider,
    AssistantRequest, FailureKind, ProviderFailure, ToolCall,
};
use dbtablesketch_server::features::assistant::settings::{ProviderKind, ProviderServer};
use dbtablesketch_server::infrastructure::assistant_providers::ProviderOfEachKind;
use dbtablesketch_server::infrastructure::assistant_providers::http_client::{
    ProviderHttpClient, TimeLimits,
};
use futures_util::StreamExt;

use super::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};

pub const USER_AGENT: &str = "dbtablesketch/1.2.3";

pub fn provider_key() -> String {
    "sk-test-".repeat(4)
}

pub fn http_client() -> ProviderHttpClient {
    ProviderHttpClient::new(USER_AGENT.to_owned())
}

/// A client that gives up soon.
pub fn impatient_client() -> ProviderHttpClient {
    http_client().with_time_limits(TimeLimits {
        connecting: Duration::from_millis(500),
        silence: Duration::from_millis(500),
    })
}

pub fn asked_provider(kind: ProviderKind, address: &str) -> AskedProvider {
    AskedProvider {
        server: ProviderServer {
            kind,
            address: format!("{address}/v1"),
        },
        model: "example-model".to_owned(),
        provider_key: Some(SecretSetting::new(provider_key())),
        max_answer_tokens: 16_000,
        reasoning_effort: String::new(),
    }
}

pub fn short_question() -> AssistantRequest {
    AssistantRequest {
        instructions: "Help with the diagram.".to_owned(),
        messages: vec![AssistantMessage::Person(
            "Which tables are there?".to_owned(),
        )],
        tools: Vec::new(),
    }
}

/// Asks [`short_question`].
pub async fn ask_with(
    http_client: ProviderHttpClient,
    kind: ProviderKind,
    provider: &FakeAssistantProvider,
) -> Result<AnswerStream, ProviderFailure> {
    ProviderOfEachKind::new(http_client)
        .ask(&asked_provider(kind, &provider.address), &short_question())
        .await
}

/// The whole answer, with the failure that ended it.
pub async fn read_answer(answer: AnswerStream) -> (Vec<AnswerEvent>, Option<ProviderFailure>) {
    let mut events = Vec::new();
    let mut failure = None;
    for piece in answer.collect::<Vec<_>>().await {
        assert_eq!(failure, None, "nothing comes after a failure");
        match piece {
            Ok(event) => events.push(event),
            Err(error) => failure = Some(error),
        }
    }
    (events, failure)
}

/// The answer to a stream of these events.
pub async fn answer_to(
    kind: ProviderKind,
    fake_answer: FakeAnswer,
) -> (Vec<AnswerEvent>, Option<ProviderFailure>) {
    let provider = FakeAssistantProvider::start([fake_answer]).await;
    let answer = ask_with(impatient_client(), kind, &provider).await;
    read_answer(answer.expect("the answer begins")).await
}

/// Why the provider's first answer was no stream.
pub async fn failure_of(kind: ProviderKind, fake_answer: FakeAnswer) -> ProviderFailure {
    let provider = FakeAssistantProvider::start([fake_answer]).await;
    let answer = ask_with(impatient_client(), kind, &provider).await;
    answer.err().expect("the request fails")
}

pub fn text(text: &str) -> AnswerEvent {
    AnswerEvent::Text(text.to_owned())
}

pub fn tool_call(id: &str, name: &str, arguments: &str) -> AnswerEvent {
    AnswerEvent::ToolCall(ToolCall {
        id: id.to_owned(),
        name: name.to_owned(),
        arguments: arguments.to_owned(),
    })
}

pub fn ended(end: AnswerEnd) -> AnswerEvent {
    AnswerEvent::Ended(end)
}

pub fn failed(kind: FailureKind) -> ProviderFailure {
    kind.into()
}
