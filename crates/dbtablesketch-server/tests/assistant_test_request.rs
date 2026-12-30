//! The admin's test request (AI-11.1) over the real router and a real database, to a provider of either
//! kind that runs inside the test: a request as long as a real one, and each of the six steps at which
//! it can fail.

mod common;

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use common::assistant_server::{ASSISTANT_TEST_PATH, AssistantServer};
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::provider_answers::{AnswerWriter, error_body, error_event};
use common::provider_questions::{USER_AGENT, http_client, impatient_client, provider_key};
use common::word_reading_provider::word_in;
use dbtablesketch_server::features::assistant::provider::AnswerEnd;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::features::assistant::test_request::TEST_TOOL;
use dbtablesketch_server::infrastructure::assistant_providers::ProviderOfEachKind;
use dbtablesketch_server::infrastructure::assistant_providers::http_client::ProviderHttpClient;
use serde_json::{Value, json};

/// What stands in an answer for the word the model read.
const READ_WORD: &str = "the-word-it-read";

/// What no answer to the admin may hold.
const PROVIDER_TEXT: &str = "Words of the provider";

/// A server whose saved settings name this address. The assistant stays off.
async fn server_asking(
    test_name: &str,
    kind: ProviderKind,
    address: &str,
    http_client: ProviderHttpClient,
) -> AssistantServer {
    let mut server = AssistantServer::start(&format!("test-{test_name}-{}", kind.name())).await;
    server.assistant_provider = Arc::new(ProviderOfEachKind::new(http_client));
    server
        .save_accepted(json!({
            "kind": kind.name(),
            "address": format!("{address}/v1"),
            "model": "example-model",
            "key": provider_key(),
        }))
        .await;
    server
}

/// The error of a test request to a provider that gives this answer.
async fn error_of(kind: ProviderKind, fake_answer: FakeAnswer) -> Value {
    let provider = FakeAssistantProvider::start([fake_answer]).await;
    let server = server_asking("answer", kind, &provider.address, impatient_client()).await;
    error_at(&server).await
}

async fn error_at(server: &AssistantServer) -> Value {
    let answer = server.send_test_request().await;
    assert_eq!(answer.status, StatusCode::BAD_GATEWAY);
    let body = answer.json();
    let body_text = body.to_string();
    assert!(!body_text.contains(PROVIDER_TEXT), "the provider's text");
    assert!(!body_text.contains(&provider_key()), "the key");
    let error = &body["error"];
    assert_eq!(error["code"], "assistant_failed");
    assert!(
        error["message"]
            .as_str()
            .is_some_and(|text| !text.is_empty())
    );
    error.clone()
}

fn assert_failed_at(error: &Value, step: &str, status: Option<u16>, provider_code: Option<&str>) {
    let found = json!([error["step"], error["status"], error["provider_code"]]);
    assert_eq!(found, json!([step, status, provider_code]), "{error}");
}

/// The model calls this tool with these arguments.
fn calling(kind: ProviderKind, tool: &str, arguments: &str) -> FakeAnswer {
    let mut answer = AnswerWriter::new(kind)
        .call("call_1", tool, &[arguments])
        .end(AnswerEnd::ToolsCalled);
    FakeAnswer::stream(&answer.take())
}

/// The model says this and ends for this reason.
fn saying(kind: ProviderKind, text: &str, end: AnswerEnd) -> FakeAnswer {
    FakeAnswer::stream(&AnswerWriter::new(kind).text(text).end(end).take())
}

fn refusing(kind: ProviderKind, status: u16, error_type: &str, code: Option<&str>) -> FakeAnswer {
    FakeAnswer::json(status, &error_body(kind, error_type, code, PROVIDER_TEXT))
}

/// The instructions of a request in the form of its kind.
fn instructions_of(kind: ProviderKind, body: &Value) -> String {
    let instructions = match kind {
        ProviderKind::OpenaiCompatible => &body["messages"][0]["content"],
        ProviderKind::Anthropic => &body["system"][0]["text"],
    };
    instructions.as_str().unwrap_or_default().to_owned()
}

fn word_of_either_kind(body: &Value) -> String {
    ProviderKind::ALL
        .into_iter()
        .map(|kind| word_in(&instructions_of(kind, body)))
        .find(|word| !word.is_empty())
        .unwrap_or_default()
}

// AC: AI-11.1, AI-11.2
#[tokio::test]
async fn ai_11_1_one_long_request_passes_when_the_model_calls_the_tool_with_the_word() {
    for kind in ProviderKind::ALL {
        let arguments = json!({"word": READ_WORD}).to_string();
        let fake_answer =
            calling(kind, TEST_TOOL, &arguments).filling_in(READ_WORD, word_of_either_kind);
        let provider = FakeAssistantProvider::start([fake_answer]).await;
        let server = server_asking("passes", kind, &provider.address, http_client()).await;

        let answer = server.send_test_request().await;

        assert_eq!(answer.status, StatusCode::OK, "{kind:?}");
        assert_eq!(answer.json(), json!({"model": "example-model"}));
        let questions = provider.questions();
        let [question] = questions.as_slice() else {
            panic!("{kind:?}: one request is sent");
        };
        assert_eq!(question.headers["user-agent"], USER_AGENT);
        let instructions = instructions_of(kind, &question.body);
        let word = word_in(&instructions);
        assert!(!word.is_empty());
        assert!(instructions.starts_with(&format!("The word of this test is {word}.")));
        let body = question.body.to_string();
        assert_eq!(body.matches(&word).count(), 1, "{kind:?}");
        // The contract and a schema at its bound.
        assert!(body.len() > 90_000, "{kind:?}: {} bytes", body.len());
        assert_eq!(question.body["model"], "example-model");
        assert_eq!(question.body["tools"].as_array().map(Vec::len), Some(1));
        assert_eq!(server.read().await["last_failure"], Value::Null);
    }
}

// AC: AI-11.1
#[tokio::test]
async fn ai_11_1_connect_is_a_provider_that_is_not_there_or_is_none() {
    for kind in ProviderKind::ALL {
        let server =
            server_asking("nowhere", kind, "http://name.invalid", impatient_client()).await;
        assert_failed_at(&error_at(&server).await, "connect", None, None);

        let elsewhere = FakeAnswer::json(307, &json!({"error": PROVIDER_TEXT}))
            .with_header("location", "http://localhost/v1");
        assert_failed_at(&error_of(kind, elsewhere).await, "connect", Some(307), None);

        let web_page = FakeAnswer::json(200, &json!({"page": PROVIDER_TEXT}));
        assert_failed_at(&error_of(kind, web_page).await, "connect", None, None);
    }
}

// AC: AI-11.1, AI-11.2
#[tokio::test]
async fn ai_11_1_tls_is_a_certificate_that_is_not_trusted() {
    for kind in ProviderKind::ALL {
        let provider = FakeAssistantProvider::start_with_certificate_for("localhost", []).await;
        let server = server_asking("tls", kind, &provider.address, http_client()).await;

        assert_failed_at(&error_at(&server).await, "tls", None, None);

        assert!(provider.questions().is_empty(), "{kind:?}");
    }
}

// AC: AI-11.1
#[tokio::test]
async fn ai_11_1_sign_in_is_a_refused_key_or_an_account_without_credit() {
    for kind in ProviderKind::ALL {
        for (status, code) in [
            (401, "authentication_error"),
            (403, "permission_error"),
            (402, "billing_error"),
            (429, "insufficient_quota"),
        ] {
            let error = error_of(kind, refusing(kind, status, code, None)).await;
            assert_failed_at(&error, "sign_in", Some(status), Some(code));
        }
    }
}

// AC: AI-11.1
#[tokio::test]
async fn ai_11_1_model_is_a_model_that_is_missing_or_gives_no_answer() {
    for kind in ProviderKind::ALL {
        for (status, code) in [
            (404, "not_found_error"),
            (400, "invalid_request_error"),
            (500, "api_error"),
        ] {
            let error = error_of(kind, refusing(kind, status, code, None)).await;
            assert_failed_at(&error, "model", Some(status), Some(code));
        }
        let half_answer = FakeAnswer::stream(&AnswerWriter::new(kind).text("Half").take());
        for fake_answer in [
            FakeAnswer::never(),
            half_answer.clone().then_silence(),
            half_answer.clone().then_break_off(),
            saying(kind, "I", AnswerEnd::Declined),
        ] {
            assert_failed_at(&error_of(kind, fake_answer).await, "model", None, None);
        }
        let body = error_body(kind, "api_error", None, PROVIDER_TEXT);
        let error_midway = half_answer.then(&error_event(kind, &body));
        let error = error_of(kind, error_midway).await;
        assert_failed_at(&error, "model", None, Some("api_error"));
    }
}

// AC: AI-11.1
#[tokio::test]
async fn ai_11_1_tools_is_a_model_that_does_not_call_the_tool() {
    for kind in ProviderKind::ALL {
        for fake_answer in [
            saying(kind, PROVIDER_TEXT, AnswerEnd::Finished),
            saying(kind, PROVIDER_TEXT, AnswerEnd::CutOff),
            calling(kind, "another_tool", r#"{"word": "unknown"}"#),
            calling(kind, TEST_TOOL, r#"{"text": "unknown"}"#),
        ] {
            assert_failed_at(&error_of(kind, fake_answer).await, "tools", None, None);
        }
    }
}

// AC: AI-11.1
#[tokio::test]
async fn ai_11_1_context_is_a_model_that_lost_the_word_or_refuses_the_length() {
    for kind in ProviderKind::ALL {
        let lost_word = calling(kind, TEST_TOOL, r#"{"word": "unknown"}"#);
        assert_failed_at(&error_of(kind, lost_word).await, "context", None, None);

        let too_large = refusing(kind, 413, "request_too_large", None);
        let error = error_of(kind, too_large).await;
        assert_failed_at(&error, "context", Some(413), Some("request_too_large"));

        let code = Some("context_length_exceeded");
        let too_long = refusing(kind, 400, "invalid_request_error", code);
        assert_failed_at(&error_of(kind, too_long).await, "context", Some(400), code);
    }
}

// AC: AI-11.1
#[tokio::test]
async fn ai_11_1_only_the_admin_tests_and_only_settings_that_can_work() {
    let server = AssistantServer::start("test-rights").await;
    let member_token = Some(server.people.member_token.as_str());
    for (session_token, status) in [
        (member_token, StatusCode::FORBIDDEN),
        (None, StatusCode::UNAUTHORIZED),
    ] {
        let answer = server
            .send(Method::POST, ASSISTANT_TEST_PATH, None, session_token)
            .await;
        assert_eq!(answer.status, status);
    }

    let answer = server.send_test_request().await;

    assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY);
    let body = answer.json();
    let error = &body["error"];
    assert_eq!(error["code"], "invalid_fields");
    let fields = error["fields"].as_object().expect("the empty fields");
    assert_eq!(fields.keys().collect::<Vec<_>>(), ["address", "model"]);
}
