//! Every failure of a provider has one code and one sentence (AI-11.3), for both kinds of API, before
//! the stream and inside it.
//!
//! The statuses, types and codes were read on 2026-12-30:
//! - <https://developers.openai.com/api/docs/guides/error-codes> and
//!   <https://developers.openai.com/api/docs/guides/rate-limits>
//! - <https://platform.claude.com/docs/en/api/errors> and <https://platform.claude.com/docs/en/api/$shared>

mod common;

use std::collections::BTreeSet;

use axum::body::to_bytes;
use axum::http::StatusCode;
use axum::response::IntoResponse;
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::provider_answers::{AnswerWriter, error_body, error_event};
use common::provider_questions::{
    answer_to, ask_with, asked_provider, failure_of, http_client, impatient_client, provider_key,
    short_question,
};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::assistant::failure::AssistantFailure;
use dbtablesketch_server::features::assistant::own_keys::key_choice::KeyOwner;
use dbtablesketch_server::features::assistant::provider::AssistantProvider;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::infrastructure::assistant_providers::ProviderOfEachKind;
use serde_json::{Value, json};

/// An error of a provider: its status, its type, its exact code when it has one, and what it is here.
type ErrorCase = (u16, &'static str, Option<&'static str>, AssistantFailure);

const CHAT_COMPLETIONS_ERRORS: [ErrorCase; 17] = [
    (
        400,
        "invalid_request_error",
        Some("context_length_exceeded"),
        AssistantFailure::RequestRefused,
    ),
    (
        401,
        "invalid_request_error",
        Some("invalid_api_key"),
        AssistantFailure::KeyRefused,
    ),
    (
        403,
        "invalid_request_error",
        None,
        AssistantFailure::KeyRefused,
    ),
    // Other providers of this kind.
    (402, "unknown_error", None, AssistantFailure::OutOfCredit),
    (
        404,
        "invalid_request_error",
        Some("model_not_found"),
        AssistantFailure::ModelMissing,
    ),
    (
        413,
        "invalid_request_error",
        None,
        AssistantFailure::RequestRefused,
    ),
    (
        429,
        "rate_limit_error",
        Some("slow_down"),
        AssistantFailure::Busy,
    ),
    (429, "requests", None, AssistantFailure::Busy),
    (
        429,
        "insufficient_quota",
        None,
        AssistantFailure::OutOfCredit,
    ),
    (
        429,
        "insufficient_quota",
        Some("credit_balance_exhausted"),
        AssistantFailure::OutOfCredit,
    ),
    (
        429,
        "insufficient_quota",
        Some("billing_not_active"),
        AssistantFailure::OutOfCredit,
    ),
    (
        429,
        "insufficient_quota",
        Some("organization_spend_limit_exceeded"),
        AssistantFailure::OutOfCredit,
    ),
    (
        429,
        "insufficient_quota",
        Some("project_spend_limit_exceeded"),
        AssistantFailure::OutOfCredit,
    ),
    (
        429,
        "insufficient_quota",
        Some("api_key_spend_limit_exceeded"),
        AssistantFailure::OutOfCredit,
    ),
    (
        429,
        "insufficient_quota",
        Some("organization_usage_limit_exceeded"),
        AssistantFailure::OutOfCredit,
    ),
    (500, "server_error", None, AssistantFailure::Busy),
    (
        503,
        "service_unavailable_error",
        Some("server_is_overloaded"),
        AssistantFailure::Busy,
    ),
];

const MESSAGES_ERRORS: [ErrorCase; 14] = [
    (
        400,
        "invalid_request_error",
        None,
        AssistantFailure::RequestRefused,
    ),
    (
        401,
        "authentication_error",
        None,
        AssistantFailure::KeyRefused,
    ),
    (402, "billing_error", None, AssistantFailure::OutOfCredit),
    (403, "permission_error", None, AssistantFailure::KeyRefused),
    (404, "not_found_error", None, AssistantFailure::ModelMissing),
    (
        413,
        "request_too_large",
        None,
        AssistantFailure::RequestRefused,
    ),
    (429, "rate_limit_error", None, AssistantFailure::Busy),
    (
        429,
        "rate_limit_error",
        Some("enforced_spend_limit_reached"),
        AssistantFailure::OutOfCredit,
    ),
    // The documentation names this code without a status.
    (
        429,
        "rate_limit_error",
        Some("contract_spend_limit_reached"),
        AssistantFailure::OutOfCredit,
    ),
    (500, "api_error", None, AssistantFailure::Busy),
    (500, "timeout_error", None, AssistantFailure::Timeout),
    (503, "overloaded_error", None, AssistantFailure::Busy),
    (504, "timeout_error", None, AssistantFailure::Timeout),
    (529, "overloaded_error", None, AssistantFailure::Busy),
];

fn errors_of(kind: ProviderKind) -> &'static [ErrorCase] {
    match kind {
        ProviderKind::OpenaiCompatible => &CHAT_COMPLETIONS_ERRORS,
        ProviderKind::Anthropic => &MESSAGES_ERRORS,
    }
}

/// What comes of an error inside a stream that began with 200.
async fn failure_inside_a_stream(kind: ProviderKind, body: &Value) -> AssistantFailure {
    let stream = AnswerWriter::new(kind)
        .text("Half")
        .raw(&error_event(kind, body))
        .take();
    let (_, failure) = answer_to(kind, FakeAnswer::stream(&stream)).await;
    AssistantFailure::of(&failure.expect("the answer fails"))
}

// AC: AI-11.3
#[tokio::test]
async fn ai_11_3_every_error_of_a_provider_has_its_code() {
    for kind in ProviderKind::ALL {
        for (status, error_type, code, expected) in errors_of(kind) {
            let body = error_body(kind, error_type, *code, &provider_key());

            let failure = failure_of(kind, FakeAnswer::json(*status, &body)).await;

            let case = format!("{kind:?} {status} {error_type} {code:?}");
            assert_eq!(AssistantFailure::of(&failure), *expected, "{case}");
            assert_eq!(failure.status, Some(*status), "{case}");
        }

        // The status is enough when the answer says nothing more, as from a proxy.
        for (status, expected) in [
            (400, AssistantFailure::RequestRefused),
            (401, AssistantFailure::KeyRefused),
            (402, AssistantFailure::OutOfCredit),
            (403, AssistantFailure::KeyRefused),
            (404, AssistantFailure::ModelMissing),
            (413, AssistantFailure::RequestRefused),
            (429, AssistantFailure::Busy),
            (500, AssistantFailure::Busy),
            (502, AssistantFailure::Busy),
            (503, AssistantFailure::Busy),
            (504, AssistantFailure::Timeout),
            (529, AssistantFailure::Busy),
        ] {
            let failure = failure_of(kind, FakeAnswer::json(status, &Value::Null)).await;
            assert_eq!(
                AssistantFailure::of(&failure),
                expected,
                "{kind:?} {status}"
            );
        }
    }
}

// AC: AI-11.3
#[tokio::test]
async fn ai_11_3_an_error_inside_a_stream_has_the_same_code() {
    // The Messages API has no status there, so its type must be enough.
    for (_, error_type, code, expected) in &MESSAGES_ERRORS {
        let kind = ProviderKind::Anthropic;
        let body = error_body(kind, error_type, *code, "secret words");
        let failure = failure_inside_a_stream(kind, &body).await;
        assert_eq!(failure, *expected, "{error_type} {code:?}");
    }

    // Chat Completions documents no such error. OpenAI's codes and the statuses that local servers give
    // as the code are read.
    let kind = ProviderKind::OpenaiCompatible;
    for (error_type, code, expected) in [
        (
            "insufficient_quota",
            json!("credit_balance_exhausted"),
            AssistantFailure::OutOfCredit,
        ),
        (
            "invalid_request_error",
            json!("invalid_api_key"),
            AssistantFailure::KeyRefused,
        ),
        (
            "invalid_request_error",
            json!("model_not_found"),
            AssistantFailure::ModelMissing,
        ),
        (
            "invalid_request_error",
            json!("context_length_exceeded"),
            AssistantFailure::RequestRefused,
        ),
        ("server_error", json!(500), AssistantFailure::Busy),
        (
            "invalid_request",
            json!(400),
            AssistantFailure::RequestRefused,
        ),
        ("api_error", Value::Null, AssistantFailure::Busy),
    ] {
        let body = json!({
            "error": {"message": "secret words", "type": error_type, "param": null, "code": code},
        });
        let failure = failure_inside_a_stream(kind, &body).await;
        assert_eq!(failure, expected, "{error_type} {code}");
    }
}

// AC: AI-11.3
#[tokio::test]
async fn ai_11_3_a_provider_without_an_answer_has_a_code() {
    for kind in ProviderKind::ALL {
        let half = FakeAnswer::stream(&AnswerWriter::new(kind).text("Half").take());
        for (fake_answer, expected) in [
            (half.clone().then_break_off(), AssistantFailure::Unreachable),
            (half.clone().then_silence(), AssistantFailure::Timeout),
            (
                half.then("data: no JSON\n\n"),
                AssistantFailure::Unreachable,
            ),
        ] {
            let (_, failure) = answer_to(kind, fake_answer).await;
            let failure = failure.expect("the answer fails");
            assert_eq!(AssistantFailure::of(&failure), expected, "{kind:?}");
        }

        for (fake_answer, expected) in [
            (FakeAnswer::never(), AssistantFailure::Timeout),
            (
                FakeAnswer::json(308, &Value::Null).with_header("location", "http://localhost/"),
                AssistantFailure::Unreachable,
            ),
            (
                FakeAnswer::json(200, &json!({})),
                AssistantFailure::Unreachable,
            ),
        ] {
            let failure = failure_of(kind, fake_answer).await;
            assert_eq!(AssistantFailure::of(&failure), expected, "{kind:?}");
        }

        let unknown_authority =
            FakeAssistantProvider::start_with_certificate_for("localhost", []).await;
        let refused = ask_with(http_client(), kind, &unknown_authority).await;
        let silent_handshake = FakeAssistantProvider::start_with_silent_handshake().await;
        let unconnected = ask_with(impatient_client(), kind, &silent_handshake).await;
        let nowhere = asked_provider(kind, "http://name.invalid");
        let unresolved = ProviderOfEachKind::new(impatient_client())
            .ask(&nowhere, &short_question())
            .await;
        for answer in [refused, unconnected, unresolved] {
            let failure = answer.err().expect("the request fails");
            assert_eq!(
                AssistantFailure::of(&failure),
                AssistantFailure::Unreachable,
                "{kind:?}"
            );
        }
    }
}

// AC: AI-11.3
#[tokio::test]
async fn ai_11_3_each_failure_answers_with_its_own_code_and_sentence() {
    let mut codes = BTreeSet::new();
    let mut sentences = BTreeSet::new();
    for failure in AssistantFailure::ALL {
        assert_eq!(AssistantFailure::from_code(failure.code()), Some(failure));

        let response = AppError::Assistant(failure).into_response();

        assert_eq!(response.status(), StatusCode::BAD_GATEWAY);
        let body = to_bytes(response.into_body(), 10_000).await;
        let body: Value = serde_json::from_slice(&body.expect("a body")).expect("it is JSON");
        let sentence = failure.message();
        let expected = json!({"error": {"code": failure.code(), "message": sentence}});
        assert_eq!(body, expected);
        let is_for_the_admin = matches!(
            failure,
            AssistantFailure::KeyRefused
                | AssistantFailure::OutOfCredit
                | AssistantFailure::ModelMissing
        );
        assert!(
            !is_for_the_admin || sentence.ends_with("Tell the admin of this instance."),
            "{sentence}"
        );
        codes.insert(failure.code());
        sentences.insert(sentence);
    }
    let documented = [
        "assistant_busy",
        "assistant_declined",
        "assistant_key_refused",
        "assistant_model_missing",
        "assistant_out_of_credit",
        "assistant_request_refused",
        "assistant_timeout",
        "assistant_unreachable",
    ];
    assert_eq!(codes, BTreeSet::from(documented));
    assert_eq!(sentences.len(), documented.len());
    assert_eq!(AssistantFailure::from_code("assistant_failed"), None);
}

// AC: AI-13.4
#[test]
fn ai_13_4_what_the_person_can_help_with_is_told_as_their_own_key_s() {
    for failure in AssistantFailure::ALL {
        let of_instance = failure.message_for(KeyOwner::Instance);
        assert_eq!(of_instance, failure.message());
        let of_person = failure.message_for(KeyOwner::Own);
        let is_for_the_person = matches!(
            failure,
            AssistantFailure::KeyRefused
                | AssistantFailure::OutOfCredit
                | AssistantFailure::ModelMissing
                | AssistantFailure::RequestRefused
        );
        assert_eq!(of_person != of_instance, is_for_the_person, "{failure:?}");
        assert!(!is_for_the_person || !of_person.contains("admin"));
    }
}
