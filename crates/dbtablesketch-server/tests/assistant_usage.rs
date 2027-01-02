//! How many messages a person has in a day (AI-11.6), and the numbers of the last 30 days (AI-11.8),
//! over the real router, a provider inside the test, a fake clock and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::sync::Arc;

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::assistant::daily_clean_up::run_daily_usage_clean_ups;
use dbtablesketch_server::features::assistant::provider::AnswerEnd;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::features::assistant::usage::UsageService;
use serde_json::{Value, json};
use time::{Date, Duration};

use common::assistant_answers::{
    AskingServer, OpenAnswer, ended_event, failure_codes, refusal_of, text_event,
};
use common::assistant_server::{ASSISTANT_PATH, AssistantServer};
use common::clock_advancing_timer::ClockAdvancingTimer;
use common::fake_assistant_provider::FakeAnswer;
use common::fixed_now;
use common::provider_answers::{AnswerWriter, error_body};
use common::sharing_server::OWNER_EMAIL;
use common::team_server::MEMBER_USER_ID;

const KIND: ProviderKind = ProviderKind::OpenaiCompatible;

/// Tokens as Chat Completions tells them, in an event without a choice.
fn usage_event(input_tokens: u64, output_tokens: u64) -> String {
    let event = json!({
        "id": "chatcmpl-123",
        "object": "chat.completion.chunk",
        "choices": [],
        "usage": {
            "prompt_tokens": input_tokens,
            "completion_tokens": output_tokens,
            "total_tokens": input_tokens + output_tokens,
        },
    });
    format!("data: {event}\n\n")
}

/// An answer that says this, read 1,000 tokens and wrote 20.
fn text_answer(text: &str) -> FakeAnswer {
    let mut answer = AnswerWriter::new(KIND)
        .text(text)
        .raw(&usage_event(1_000, 20))
        .end(AnswerEnd::Finished);
    FakeAnswer::stream(&answer.take())
}

/// An answer that only calls a tool, with the same tokens.
fn calling_answer(name: &str, arguments: &Value) -> FakeAnswer {
    let mut answer = AnswerWriter::new(KIND)
        .call("call_1", name, &[&arguments.to_string()])
        .raw(&usage_event(1_000, 20))
        .end(AnswerEnd::ToolsCalled);
    FakeAnswer::stream(&answer.take())
}

fn refused_key() -> FakeAnswer {
    let error = error_body(
        KIND,
        "invalid_request_error",
        Some("invalid_api_key"),
        "No.",
    );
    FakeAnswer::json(401, &error)
}

/// The last event for a person who has this many messages left.
fn ended_with(messages_left: u32) -> Value {
    json!({ "type": "ended", "messages_left": messages_left })
}

/// Saves the limit as the admin does.
async fn save_limit(server: &AskingServer, messages_per_day: Value) {
    let owner_token = server.live.server.owner_token.as_str();
    let changes = json!({ "messages_per_day": messages_per_day }).to_string();
    let saved = server
        .live
        .send(Method::PUT, ASSISTANT_PATH, Some(&changes), owner_token)
        .await;
    assert_eq!(saved.status, StatusCode::OK);
}

async fn recent_usage(server: &AskingServer) -> Value {
    let owner_token = server.live.server.owner_token.as_str();
    let settings = server
        .live
        .send(Method::GET, ASSISTANT_PATH, None, owner_token)
        .await;
    settings.json()["last_30_days"].clone()
}

fn numbers(messages: u64, input_tokens: u64, output_tokens: u64) -> Value {
    json!({
        "messages": messages, "input_tokens": input_tokens, "output_tokens": output_tokens,
    })
}

// AC: AI-11.6
#[tokio::test]
async fn ai_11_6_each_person_has_so_many_messages_until_midnight_utc() {
    let answers = (0..5).map(|_| text_answer("Seven."));
    let server = AskingServer::start("limit", answers).await;
    let people = &server.live.server;
    let owner_token = people.owner_token.as_str();
    save_limit(&server, json!(2)).await;

    for messages_left in [1, 0] {
        let events = server.owner_asks().await.rest().await;
        assert_eq!(events, [text_event("Seven."), ended_with(messages_left)]);
    }
    let refused = server.ask_with(&server.question(), Some(owner_token)).await;
    let retry_after = refused.headers()["retry-after"].to_str().expect("a number");
    let next_midnight = (fixed_now() + Duration::DAY).date().midnight().assume_utc();
    let seconds_left = (next_midnight - fixed_now()).whole_seconds();
    assert_eq!(retry_after, seconds_left.to_string());
    assert_eq!(
        refusal_of(refused).await,
        (
            StatusCode::TOO_MANY_REQUESTS,
            "assistant_limit_reached".to_owned()
        )
    );
    assert_eq!(server.provider.questions().len(), 2, "nothing is sent");
    assert_eq!(server.live.state().open_answers.count(), 0);

    // Somebody else has their own.
    server.live.grant(Some("edit")).await;
    let of_the_member = server
        .ask_with(&server.question(), Some(&people.member_token))
        .await;
    let events = OpenAnswer::of(of_the_member).rest().await;
    assert_eq!(events.last(), Some(&ended_with(1)));

    // One second before midnight there is none, and at midnight there are all.
    people.clock.set(next_midnight - Duration::SECOND);
    let refused = server.ask_with(&server.question(), Some(owner_token)).await;
    assert_eq!(refused.headers()["retry-after"], "1");
    people.clock.set(next_midnight);
    let events = server.owner_asks().await.rest().await;
    assert_eq!(events.last(), Some(&ended_with(1)));

    save_limit(&server, Value::Null).await;
    let events = server.owner_asks().await.rest().await;
    assert_eq!(events.last(), Some(&ended_event()));
}

// AC: AI-11.6
#[tokio::test]
async fn ai_11_6_a_person_learns_before_they_ask_how_many_messages_are_left() {
    let server = AskingServer::start("told-before", [text_answer("Seven.")]).await;
    let people = &server.live.server;
    let messages_left_of = async |session_token: &str| {
        let session = server
            .live
            .send(Method::GET, "/api/auth/session", None, session_token)
            .await;
        assert_eq!(session.status, StatusCode::OK);
        session.json()["assistant"].get("messages_left").cloned()
    };
    assert_eq!(messages_left_of(&people.owner_token).await, None);

    save_limit(&server, json!(1)).await;
    assert_eq!(messages_left_of(&people.owner_token).await, Some(json!(1)));
    server.owner_asks().await.rest().await;
    assert_eq!(messages_left_of(&people.owner_token).await, Some(json!(0)));
    assert_eq!(messages_left_of(&people.member_token).await, Some(json!(1)));

    let next_midnight = (fixed_now() + Duration::DAY).date().midnight().assume_utc();
    people.clock.set(next_midnight);
    assert_eq!(messages_left_of(&people.owner_token).await, Some(json!(1)));
}

// AC: AI-11.6
#[tokio::test]
async fn ai_11_6_a_message_counts_once_and_only_when_something_of_the_answer_was_there() {
    let part = json!({ "version": 1, "ops": [
        { "op": "table.add", "table": { "id": "new_awards", "name": "awards" } },
    ] });
    let server = AskingServer::start(
        "counting",
        [
            // Nothing is shown.
            refused_key(),
            calling_answer("read_tables", &json!({ "names": ["books"] })),
            refused_key(),
            // A part and two texts are one message.
            calling_answer("suggest_changes", &part),
            text_answer("One table is new."),
            // A text before the failure.
            FakeAnswer::stream(&AnswerWriter::new(KIND).text("There are").take()).then_break_off(),
        ],
    )
    .await;
    save_limit(&server, json!(3)).await;

    for _ in 0..2 {
        let events = server.owner_asks().await.rest().await;
        assert_eq!(failure_codes(&events), ["assistant_key_refused"]);
        assert_eq!(events.last(), Some(&ended_with(3)));
    }
    let events = server.owner_asks().await.rest().await;
    assert!(failure_codes(&events).is_empty());
    assert_eq!(events.last(), Some(&ended_with(2)));
    let events = server.owner_asks().await.rest().await;
    assert_eq!(failure_codes(&events), ["assistant_unreachable"]);
    assert_eq!(events.last(), Some(&ended_with(1)));
    // The tokens of a message that does not count were paid for too.
    assert_eq!(recent_usage(&server).await, numbers(2, 3_000, 60));
}

// AC: AI-11.6
#[tokio::test]
async fn ai_11_6_the_last_message_goes_to_one_of_two_servers() {
    let mut writer = AnswerWriter::new(KIND);
    let first_half = writer.take();
    let second_half = writer.text("Seven.").end(AnswerEnd::Finished).take();
    let held = FakeAnswer::stream(&first_half)
        .then_hold()
        .then(&second_half);
    let server = AskingServer::start("two-servers", [held]).await;
    save_limit(&server, json!(1)).await;
    let open_answer = server.owner_asks().await;

    // Another server on the same database counts the person's last message meanwhile.
    let other_server = UsageService::from_ref(&server.live.server.state());
    let owner_user_id = server.live.owner_user_id.as_str();
    let mut elsewhere = other_server
        .begin_message(owner_user_id, Some(1))
        .await
        .unwrap_or_else(|error| panic!("a message is left, not {error}"));
    elsewhere.count().await.expect("it is counted");
    server.provider.release();

    let events = open_answer.rest().await;
    assert_eq!(failure_codes(&events), ["assistant_limit_reached"]);
    assert_eq!(events.len(), 2, "nothing of the answer is shown");
    assert_eq!(events.last(), Some(&ended_with(0)));
    assert_eq!(recent_usage(&server).await["messages"], 1);
    assert_eq!(server.last_failure_code().await, None);
}

// AC: AI-11.6
#[tokio::test]
async fn ai_11_6_of_many_messages_counted_at_once_only_as_many_as_allowed_are() {
    let people = AssistantServer::start("counting-at-once").await.people;
    let owner_user_id = people
        .database
        .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
        .await;
    let service = UsageService::from_ref(&people.state());
    let mut messages = Vec::new();
    for _ in 0..12 {
        let message = service.begin_message(&owner_user_id, Some(5)).await;
        messages.push(message.unwrap_or_else(|error| panic!("a message is left, not {error}")));
    }
    let counting = messages
        .into_iter()
        .map(|mut message| tokio::spawn(async move { message.count().await.is_ok() }));
    let mut counted = 0;
    for outcome in futures_util::future::join_all(counting).await {
        counted += usize::from(outcome.expect("no count panics"));
    }
    assert_eq!(counted, 5);
    let numbers = service.recent_numbers().await.expect("the numbers");
    assert_eq!(numbers.messages, 5);
}

/// Stores what a person used on a day.
async fn store_usage(server: &AssistantServer, user_id: &str, day: Date, numbers: [&str; 3]) {
    let [messages, input_tokens, output_tokens] = numbers;
    server
        .people
        .database
        .execute(
            "INSERT INTO assistant_usage (user_id, day, messages, input_tokens, output_tokens) \
             VALUES (?, ?, CAST(? AS BIGINT), CAST(? AS BIGINT), CAST(? AS BIGINT))",
            &[
                user_id,
                &day.to_string(),
                messages,
                input_tokens,
                output_tokens,
            ],
        )
        .await;
}

async fn stored_days(server: &AssistantServer) -> Vec<Vec<String>> {
    let database = &server.people.database;
    database
        .text_rows("SELECT day FROM assistant_usage ORDER BY day", &[])
        .await
}

// AC: AI-11.8
#[tokio::test]
async fn ai_11_8_the_admin_sees_thirty_days_of_everybody_and_older_ones_are_deleted() {
    let server = AssistantServer::start("thirty-days").await;
    let owner_user_id = server
        .people
        .database
        .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
        .await;
    assert_eq!(server.read().await["last_30_days"], numbers(0, 0, 0));

    let today = fixed_now().date();
    let first_shown_day = today - Duration::days(29);
    let too_old_day = today - Duration::days(30);
    store_usage(&server, &owner_user_id, today, ["3", "9000000000", "600"]).await;
    store_usage(&server, MEMBER_USER_ID, today, ["1", "20", "3"]).await;
    store_usage(&server, MEMBER_USER_ID, first_shown_day, ["2", "100", "10"]).await;
    store_usage(&server, MEMBER_USER_ID, too_old_day, ["7", "7", "7"]).await;

    // Together, with nothing that says who it was.
    let settings = server.read().await;
    assert_eq!(settings["last_30_days"], numbers(6, 9_000_000_120, 613));
    assert!(!settings.to_string().contains(MEMBER_USER_ID));
    let saved = server
        .save_accepted(json!({ "max_answer_tokens": 8000 }))
        .await;
    assert_eq!(saved["last_30_days"], settings["last_30_days"]);

    // A clean-up at the start of today and one a day later.
    for (days, first_kept_day) in [(1, first_shown_day), (2, first_shown_day + Duration::DAY)] {
        let clock = &server.people.clock;
        clock.set(fixed_now());
        let timer = Arc::new(ClockAdvancingTimer::new(clock.clone(), days * 24));
        let clean_ups = tokio::spawn(run_daily_usage_clean_ups(
            UsageService::from_ref(&server.state()),
            timer.clone(),
        ));
        timer.finished.notified().await;
        clean_ups.abort();
        let days_left = stored_days(&server).await.concat();
        assert!(
            days_left
                .iter()
                .all(|day| *day >= first_kept_day.to_string()),
            "{days_left:?}"
        );
        assert_eq!(days_left.len(), if days == 1 { 3 } else { 2 });
    }
}

// AC: AI-11.8
#[tokio::test]
async fn ai_11_8_the_table_has_numbers_and_no_text() {
    let words = "Which tables does the secret project have?";
    let server = AskingServer::start("numbers-only", [text_answer("Seven of them.")]).await;
    let mut question = server.question();
    question["messages"][0]["text"] = json!(words);
    let owner_token = server.live.server.owner_token.as_str();
    let response = server.ask_with(&question, Some(owner_token)).await;
    let events = OpenAnswer::of(response).rest().await;
    assert_eq!(events, [text_event("Seven of them."), ended_event()]);

    // Without a limit it is counted as well.
    let rows = server
        .live
        .server
        .database
        .text_rows(
            "SELECT user_id, day, CAST(messages AS TEXT), CAST(input_tokens AS TEXT), \
             CAST(output_tokens AS TEXT) FROM assistant_usage",
            &[],
        )
        .await;
    let expected = [
        server.live.owner_user_id.clone(),
        fixed_now().date().to_string(),
        "1".to_owned(),
        "1000".to_owned(),
        "20".to_owned(),
    ];
    assert_eq!(rows, [expected]);
    let contents = server.live.server.database.contents().await;
    for (table, rows) in contents {
        let has_text = rows
            .iter()
            .any(|row| row.contains(words) || row.contains("Seven of them."));
        assert!(!has_text, "{table}");
    }
}
