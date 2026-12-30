//! What keeps the server and the provider from too much work for a question (AI-11.5, AI-11.7), over
//! the real router, a provider inside the test and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). The real binary that stops with an answer open is in
//! `binary.rs`.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::assistant::answering::MOST_REQUESTS;
use dbtablesketch_server::features::assistant::open_answers::MOST_OPEN_ANSWERS;
use dbtablesketch_server::features::assistant::provider::AnswerEnd;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::infrastructure::assistant_providers::http_client::TimeLimits;
use serde_json::{Value, json};

use common::assistant_answers::{
    AskingServer, OpenAnswer, SIGN_OF_LIFE, ended_event, failure_codes, refusal_of, text_event,
    wait_until,
};
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::provider_answers::AnswerWriter;
use common::provider_questions::impatient_client;

const KIND: ProviderKind = ProviderKind::OpenaiCompatible;

fn text_answer(text: &str) -> FakeAnswer {
    let mut answer = AnswerWriter::new(KIND).text(text).end(AnswerEnd::Finished);
    FakeAnswer::stream(&answer.take())
}

/// An answer that says this and then holds its end back.
fn held_answer(text: &str) -> FakeAnswer {
    let mut writer = AnswerWriter::new(KIND).text(text);
    let first_half = writer.take();
    let end = writer.end(AnswerEnd::Finished).take();
    FakeAnswer::stream(&first_half).then_hold().then(&end)
}

fn refused(status: StatusCode, code: &str) -> (StatusCode, String) {
    (status, code.to_owned())
}

// AC: AI-11.5
#[tokio::test]
async fn ai_11_5_a_waiting_answer_shows_signs_of_life_and_ends_after_ten_minutes() {
    let server = AskingServer::start("ten-minutes", [held_answer("One moment.")]).await;
    let mut open_answer = server.owner_asks().await;
    assert_eq!(
        open_answer.next_event().await,
        Some(text_event("One moment."))
    );
    let beat = Duration::from_secs(15);
    let beat_count = || {
        server
            .timer
            .waits()
            .iter()
            .filter(|wait| **wait == beat)
            .count()
    };
    let whole = Duration::from_secs(10 * 60);
    wait_until("the wait for the whole answer", || {
        server.timer.waits().contains(&whole)
    })
    .await;
    for number in 1..=3 {
        wait_until("the next wait for a sign of life", || {
            beat_count() == number
        })
        .await;
        server.timer.advance(beat);
        assert_eq!(
            open_answer.next_piece().await.as_deref(),
            Some(SIGN_OF_LIFE)
        );
    }

    // Everybody else is answered as before.
    let owner_token = server.live.server.owner_token.as_str();
    let health = server
        .live
        .send(Method::GET, "/api/health", None, owner_token);
    let health = tokio::time::timeout(Duration::from_secs(1), health).await;
    assert_eq!(health.expect("within a second").status, StatusCode::OK);

    server.timer.advance(whole);
    let events = open_answer.rest().await;
    assert_eq!(failure_codes(&events), ["assistant_timeout"]);
    assert_eq!(events.last(), Some(&ended_event()));
    server.provider.hang_up().await;
    let kept = server.last_failure_code().await;
    assert_eq!(kept.as_deref(), Some("assistant_timeout"));
}

// AC: AI-11.5
#[tokio::test]
async fn ai_11_5_a_provider_that_does_not_connect_or_says_nothing_is_given_up() {
    let limits = TimeLimits::default();
    assert_eq!(limits.connecting, Duration::from_secs(10));
    assert_eq!(limits.silence, Duration::from_secs(120));

    let never_connected = FakeAssistantProvider::start_with_silent_handshake().await;
    let silent = FakeAssistantProvider::start([FakeAnswer::never()]).await;
    for (test_name, provider, code) in [
        ("not-connected", never_connected, "assistant_unreachable"),
        ("silent", silent, "assistant_timeout"),
    ] {
        let server = AskingServer::over(test_name, KIND, provider, impatient_client()).await;
        let events = server.owner_asks().await.rest().await;
        assert_eq!(failure_codes(&events), [code], "{test_name}");
        assert_eq!(events.len(), 2, "{test_name}");
    }
}

// AC: AI-11.5
#[tokio::test]
async fn ai_11_5_a_model_that_never_stops_asking_gets_twenty_requests() {
    let reading_answer = || {
        let arguments = json!({ "names": ["books"] }).to_string();
        let mut answer = AnswerWriter::new(KIND)
            .call("call_1", "read_tables", &[&arguments])
            .end(AnswerEnd::ToolsCalled);
        FakeAnswer::stream(&answer.take())
    };
    let answers = (0..=MOST_REQUESTS).map(|_| reading_answer());
    let server = AskingServer::start("twenty-requests", answers).await;
    let events = server.owner_asks().await.rest().await;
    assert_eq!(failure_codes(&events), ["assistant_timeout"]);
    assert_eq!(events.len(), 2);
    assert_eq!(server.provider.questions().len(), 20);
}

// AC: AI-11.7
#[tokio::test]
async fn ai_11_7_a_person_has_one_answer_at_a_time() {
    let server = AskingServer::start(
        "one-at-a-time",
        [
            held_answer("One moment."),
            text_answer("For the member."),
            text_answer("The next one."),
        ],
    )
    .await;
    let owner_token = server.live.server.owner_token.as_str();
    let mut first = server.owner_asks().await;
    assert_eq!(first.next_event().await, Some(text_event("One moment.")));
    let second = server.ask_with(&server.question(), Some(owner_token)).await;
    assert_eq!(
        refusal_of(second).await,
        refused(StatusCode::CONFLICT, "assistant_answering")
    );
    assert_eq!(server.provider.questions().len(), 1);

    server.live.grant(Some("edit")).await;
    let member_token = server.live.server.member_token.as_str();
    let of_the_member = server
        .ask_with(&server.question(), Some(member_token))
        .await;
    let events = OpenAnswer::of(of_the_member).rest().await;
    assert_eq!(events, [text_event("For the member."), ended_event()]);

    server.provider.release();
    // The person can ask again as soon as the last event is there.
    assert_eq!(first.next_event().await, Some(ended_event()));
    let events = server.owner_asks().await.rest().await;
    assert_eq!(events, [text_event("The next one."), ended_event()]);
}

// AC: AI-11.7
#[tokio::test]
async fn ai_11_7_the_twenty_first_answer_has_to_wait() {
    let server = AskingServer::start("twenty-answers", [text_answer("Seven.")]).await;
    let open_answers = server.live.state().open_answers;
    let mut places: Vec<_> = (0..MOST_OPEN_ANSWERS)
        .map(|number| open_answers.take_place(&format!("person {number}")).ok())
        .collect();
    assert!(places.iter().all(Option::is_some));
    let owner_token = server.live.server.owner_token.as_str();
    let response = server.ask_with(&server.question(), Some(owner_token)).await;
    assert!(response.headers().contains_key("retry-after"));
    assert_eq!(
        refusal_of(response).await,
        refused(StatusCode::SERVICE_UNAVAILABLE, "busy")
    );
    assert!(server.provider.questions().is_empty());

    places.pop();
    let events = server.owner_asks().await.rest().await;
    assert_eq!(events, [text_event("Seven."), ended_event()]);
}

// AC: AI-11.7
#[tokio::test]
async fn ai_11_7_a_question_that_is_too_long_or_wrong_sends_nothing_and_keeps_no_place() {
    let server = AskingServer::start("wrong-questions", [text_answer("Seven.")]).await;
    let with = |field: &str, value: Value| {
        let mut question = server.question();
        question[field] = value;
        question
    };
    let of_person = |text: &str| json!([{ "author": "person", "text": text }]);
    let unprocessable = refused(StatusCode::UNPROCESSABLE_ENTITY, "invalid_fields");
    let invalid_json = refused(StatusCode::BAD_REQUEST, "invalid_json");
    let owner_token = server.live.server.owner_token.as_str();
    for (question, expected) in [
        (
            with("messages", of_person(&"a".repeat(10_001))),
            &unprocessable,
        ),
        (with("messages", of_person(" ")), &unprocessable),
        (with("messages", json!([])), &unprocessable),
        (
            with("revision", json!(2)),
            &refused(StatusCode::CONFLICT, "revision_conflict"),
        ),
        // Nobody who asks names a model, an address or a header (AI-11.2).
        (with("model", json!("another-model")), &invalid_json),
        (json!({}), &invalid_json),
        (
            with("messages", of_person(&"a".repeat(13 * 1024 * 1024))),
            &refused(StatusCode::PAYLOAD_TOO_LARGE, "body_too_large"),
        ),
    ] {
        let response = server.ask_with(&question, Some(owner_token)).await;
        assert_eq!(&refusal_of(response).await, expected);
    }
    assert!(server.provider.questions().is_empty());

    let longest = with("messages", of_person(&"a".repeat(10_000)));
    let response = server.ask_with(&longest, Some(owner_token)).await;
    let events = OpenAnswer::of(response).rest().await;
    assert_eq!(events, [text_event("Seven."), ended_event()]);
}

#[tokio::test]
async fn a_browser_that_goes_away_ends_the_request_to_the_provider() {
    let server = AskingServer::start("gone", [held_answer("One moment.")]).await;
    let mut open_answer = server.owner_asks().await;
    assert_eq!(
        open_answer.next_event().await,
        Some(text_event("One moment."))
    );
    let open_answers = server.live.state().open_answers;
    assert_eq!(open_answers.count(), 1);
    drop(open_answer);
    server.provider.hang_up().await;
    wait_until("the place is free", || open_answers.count() == 0).await;
}

// AC: AI-11.7
#[tokio::test]
async fn ai_11_7_a_server_that_stops_ends_every_open_answer() {
    let server = AskingServer::start("stopped", [held_answer("One moment.")]).await;
    let mut open_answer = server.owner_asks().await;
    assert_eq!(
        open_answer.next_event().await,
        Some(text_event("One moment."))
    );
    server.live.state().open_answers.stop();
    // Without the last event, so the browser knows that it broke off.
    assert_eq!(open_answer.next_event().await, None);
    server.provider.hang_up().await;
}
