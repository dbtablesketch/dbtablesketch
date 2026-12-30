//! One question to the assistant, from the browser and back: who may ask, what the answer's stream
//! says, and what happens when the provider fails (AI-01, AI-03, AI-11), over the real router, a
//! provider inside the test and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::time::Duration;

use axum::body::Body;
use axum::http::header::AUTHORIZATION;
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::assistant::provider::AnswerEnd;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use serde_json::{Value, json};

use common::assistant_answers::{
    AskingServer, OpenAnswer, answers_path, ended_event, failure_codes, host_of, refusal_of,
    text_event, wait_until,
};
use common::assistant_server::ASSISTANT_PATH;
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::live_client::LiveServer;
use common::provider_answers::{AnswerWriter, error_body, error_event};
use common::v1_requests::make_api_token;

const BOTH_KINDS: [ProviderKind; 2] = [ProviderKind::OpenaiCompatible, ProviderKind::Anthropic];

/// An answer that is only this text.
fn text_answer(text: &str) -> FakeAnswer {
    let mut answer = AnswerWriter::new(ProviderKind::OpenaiCompatible)
        .text(text)
        .end(AnswerEnd::Finished);
    FakeAnswer::stream(&answer.take())
}

/// An answer that calls these tools, each with its arguments.
fn calling_answer(kind: ProviderKind, calls: &[(&str, Value)]) -> FakeAnswer {
    let mut answer = AnswerWriter::new(kind);
    for (number, (name, arguments)) in calls.iter().enumerate() {
        answer = answer.call(&format!("call_{number}"), name, &[&arguments.to_string()]);
    }
    FakeAnswer::stream(&answer.end(AnswerEnd::ToolsCalled).take())
}

fn patch(operations: Value) -> Value {
    json!({ "version": 1, "ops": operations })
}

fn add_table(name: &str) -> Value {
    json!({ "op": "table.add", "table": { "id": format!("new_{name}"), "name": name } })
}

fn busy() -> FakeAnswer {
    let kind = ProviderKind::OpenaiCompatible;
    FakeAnswer::json(429, &error_body(kind, "requests", None, "Slow down."))
}

fn types_of(events: &[Value]) -> Vec<&str> {
    events
        .iter()
        .map(|event| event["type"].as_str().expect("an event has a type"))
        .collect()
}

// AC: AI-01.4
#[tokio::test]
async fn ai_01_4_while_it_is_off_the_route_is_one_nobody_has() {
    let live = LiveServer::start("asking-off").await;
    let question = json!({
        "provider_host": "api.example.com",
        "revision": 1,
        "messages": [{ "author": "person", "text": "Which tables are there?" }],
    })
    .to_string();
    let member_token = live.server.member_token.clone();
    for level in [
        None,
        Some("view"),
        Some("comment"),
        Some("edit"),
        Some("admin"),
    ] {
        live.grant(level).await;
        let answer = live
            .send(
                Method::POST,
                &answers_path(),
                Some(&question),
                &member_token,
            )
            .await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{level:?}");
        assert_eq!(answer.error_code(), "not_found", "{level:?}");
        let message = format!("No API endpoint at {}", answers_path());
        assert_eq!(answer.json()["error"]["message"], message, "{level:?}");
    }
}

// AC: AI-01.5
#[tokio::test]
async fn ai_01_5_only_who_may_edit_asks_and_nobody_else_reaches_the_provider() {
    let server =
        AskingServer::start("rights", [text_answer("Seven."), text_answer("Seven.")]).await;
    let live = &server.live;
    let member_token = live.server.member_token.as_str();
    for (level, status, code) in [
        (None, StatusCode::NOT_FOUND, "not_found"),
        (Some("view"), StatusCode::FORBIDDEN, "forbidden"),
        (Some("comment"), StatusCode::FORBIDDEN, "forbidden"),
    ] {
        live.grant(level).await;
        // The level comes before everything that is wrong with the question.
        for question in [server.question(), json!({})] {
            let refused = server.ask_with(&question, Some(member_token)).await;
            let expected = (status, code.to_owned());
            assert_eq!(refusal_of(refused).await, expected, "{level:?}");
        }
    }

    let signed_out = server.ask_with(&server.question(), None).await;
    let unauthenticated = (StatusCode::UNAUTHORIZED, "unauthenticated".to_owned());
    assert_eq!(refusal_of(signed_out).await, unauthenticated);
    let made = make_api_token(&live.server, &live.server.owner_token, None, "read_write").await;
    let with_api_token = Request::post(answers_path())
        .header(AUTHORIZATION, format!("Bearer {}", made.token))
        .header("content-type", "application/json")
        .body(Body::from(server.question().to_string()))
        .expect("the request is valid");
    let answer = live.send_request(with_api_token).await;
    assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
    assert!(server.provider.questions().is_empty());

    for (count, level) in ["edit", "admin"].into_iter().enumerate() {
        live.grant(Some(level)).await;
        let response = server
            .ask_with(&server.question(), Some(member_token))
            .await;
        let events = OpenAnswer::of(response).rest().await;
        assert_eq!(events, [text_event("Seven."), ended_event()], "{level}");
        assert_eq!(server.provider.questions().len(), count + 1, "{level}");
    }
}

// AC: AI-01.6
#[tokio::test]
async fn ai_01_6_a_question_goes_only_to_the_host_the_person_agreed_to() {
    let first = FakeAssistantProvider::start([text_answer("From the first.")]).await;
    let second = FakeAssistantProvider::start([text_answer("From the second.")]).await;
    let live = LiveServer::start("asking-changed").await;
    let owner_token = live.server.owner_token.clone();
    let save_provider = async |provider: &FakeAssistantProvider| {
        let settings = json!({
            "enabled": true,
            "kind": "openai_compatible",
            "address": format!("{}/v1", provider.address),
            "model": "example-model",
        });
        let saved = live
            .send(
                Method::PUT,
                ASSISTANT_PATH,
                Some(&settings.to_string()),
                &owner_token,
            )
            .await;
        assert_eq!(saved.status, StatusCode::OK);
    };
    let ask_agreeing_to = async |provider: &FakeAssistantProvider| {
        let question = json!({
            "provider_host": host_of(provider),
            "revision": 1,
            "messages": [{ "author": "person", "text": "Which tables are there?" }],
        });
        live.send(
            Method::POST,
            &answers_path(),
            Some(&question.to_string()),
            &owner_token,
        )
        .await
    };

    save_provider(&first).await;
    assert_eq!(ask_agreeing_to(&first).await.status, StatusCode::OK);
    save_provider(&second).await;
    let refused = ask_agreeing_to(&first).await;
    assert_eq!(refused.status, StatusCode::CONFLICT);
    assert_eq!(refused.error_code(), "provider_changed");
    assert_eq!(first.questions().len(), 1);
    assert_eq!(second.questions().len(), 0);

    assert_eq!(ask_agreeing_to(&second).await.status, StatusCode::OK);
    assert_eq!(second.questions().len(), 1);
}

#[tokio::test]
async fn a_text_is_there_before_the_provider_has_finished() {
    let mut writer = AnswerWriter::new(ProviderKind::OpenaiCompatible).text("There are ");
    let first_half = writer.take();
    let second_half = writer.text("seven.").end(AnswerEnd::Finished).take();
    let answer = FakeAnswer::stream(&first_half)
        .then_hold()
        .then(&second_half);
    let server = AskingServer::start("half", [answer]).await;

    let mut open_answer = server.owner_asks().await;
    assert_eq!(
        open_answer.next_event().await,
        Some(text_event("There are "))
    );
    server.provider.release();
    let rest = open_answer.rest().await;
    assert_eq!(rest, [text_event("seven."), ended_event()]);
}

// AC: AI-07.5
#[tokio::test]
async fn ai_07_5_a_complete_part_is_with_the_browser_before_the_answer_ends() {
    let kind = ProviderKind::OpenaiCompatible;
    let part = patch(json!([add_table("publishers")]));
    let mut writer = AnswerWriter::new(kind).text("One table ");
    let first_half = writer.take();
    let second_half = writer.text("is new.").end(AnswerEnd::Finished).take();
    let server = AskingServer::start(
        "part-before-the-end",
        [
            calling_answer(kind, &[("suggest_changes", part.clone())]),
            FakeAnswer::stream(&first_half)
                .then_hold()
                .then(&second_half),
        ],
    )
    .await;

    let mut open_answer = server.owner_asks().await;
    let mut events = Vec::new();
    for _ in 0..2 {
        events.push(open_answer.next_event().await.expect("an event"));
    }
    assert_eq!(types_of(&events), ["part", "text"]);
    // Who stops the answer here has everything the part does.
    assert_eq!(events[0]["ops"], part["ops"]);
    server.provider.release();
    let rest = open_answer.rest().await;
    assert_eq!(types_of(&rest), ["text", "suggestion", "ended"]);
}

// AC: AI-03.2
#[tokio::test]
async fn ai_03_2_the_parts_of_an_answer_are_shown_and_become_one_suggestion() {
    for kind in BOTH_KINDS {
        let first_part = patch(json!([add_table("publishers")]));
        let refused_part = patch(json!([{ "op": "table.delete", "id": "no-such-table" }]));
        let second_part = patch(json!([add_table("awards")]));
        let (first_ops, second_ops) = (first_part["ops"].clone(), second_part["ops"].clone());
        let findings = json!({ "findings": [
            { "title": "No index", "reason": "Loans are searched by date.", "tables": ["loans"] },
        ] });
        let last_answer = AnswerWriter::new(kind)
            .text("Two tables are new.")
            .end(AnswerEnd::Finished)
            .take();
        let first_answer = AnswerWriter::new(kind)
            .text("I add a table.")
            .call("call_1", "suggest_changes", &[&first_part.to_string()])
            .call("call_2", "suggest_changes", &[&refused_part.to_string()])
            .end(AnswerEnd::ToolsCalled)
            .take();
        let server = AskingServer::start_as(
            "suggestion",
            kind,
            [
                FakeAnswer::stream(&first_answer),
                calling_answer(
                    kind,
                    &[
                        ("suggest_changes", second_part),
                        ("report_findings", findings),
                        ("suggest_layout", json!({ "tables": ["loans"] })),
                    ],
                ),
                FakeAnswer::stream(&last_answer),
            ],
        )
        .await;
        let stored_before = server.live.stored().await;

        let events = server.owner_asks().await.rest().await;
        assert_eq!(
            types_of(&events),
            [
                "text",
                "part",
                "part",
                "findings",
                "layout",
                "text",
                "text",
                "suggestion",
                "ended"
            ],
            "{kind:?}"
        );
        let part = |part_count: usize, ops: &Value| {
            json!({
                "type": "part", "ops": ops,
                "part_count": part_count, "added_table_count": part_count,
            })
        };
        assert_eq!(
            events[1..3],
            [part(1, &first_ops), part(2, &second_ops)],
            "each part alone, as the model wrote it"
        );
        assert_eq!(events[3]["findings"][0]["table_ids"], json!(["loans"]));
        assert_eq!(events[4]["table_ids"], json!(["loans"]));
        // The texts of two turns do not run into each other.
        assert_eq!(
            events[5..7],
            [text_event("\n\n"), text_event("Two tables are new.")]
        );
        let suggestion = &events[7];
        assert_eq!(suggestion["added_table_count"], 2);
        assert_eq!(suggestion["revision"], 1);
        let ops = suggestion["ops"].as_array().expect("operations");
        let added: Vec<&Value> = ops.iter().filter(|op| op["op"] == "table.add").collect();
        assert_eq!(added.len(), 2);
        assert!(added.iter().all(|op| op["table"]["id"] != "new_awards"));

        assert_eq!(server.live.stored().await, stored_before);
        let questions = server.provider.questions();
        assert_eq!(questions.len(), 3);
        // The model reads why its second part does not fit, and everything before stays as it was.
        let first_messages = questions[0].body["messages"].as_array().expect("messages");
        let second_messages = questions[1].body["messages"].as_array().expect("messages");
        assert_eq!(second_messages[..first_messages.len()], first_messages[..]);
        let results = second_messages.last().expect("the results").to_string();
        assert!(results.contains("op_index"), "{kind:?}: {results}");
        assert_eq!(server.last_failure_code().await, None);
    }
}

// AC: AI-03.3
#[tokio::test]
async fn ai_03_3_a_part_that_never_fits_is_left_out_with_its_reason() {
    let kind = ProviderKind::OpenaiCompatible;
    let wrong_part = patch(json!([{ "op": "table.delete", "id": "no-such-table" }]));
    let server = AskingServer::start(
        "left-out",
        [
            calling_answer(kind, &[("suggest_changes", wrong_part)]),
            text_answer("I cannot do that."),
        ],
    )
    .await;
    let events = server.owner_asks().await.rest().await;
    assert_eq!(types_of(&events), ["text", "left_out", "ended"]);
    assert_eq!(events[1]["reasons"].as_array().map(Vec::len), Some(1));
}

#[tokio::test]
async fn an_answer_that_is_cut_off_or_declined_says_so_and_keeps_what_came() {
    let kind = ProviderKind::OpenaiCompatible;
    let part = patch(json!([add_table("publishers")]));
    let with_a_part = |end: AnswerEnd| {
        let mut answer = AnswerWriter::new(kind)
            .call("call_1", "suggest_changes", &[&part.to_string()])
            .end(end);
        FakeAnswer::stream(&answer.take())
    };
    let server = AskingServer::start(
        "cut-off",
        [
            with_a_part(AnswerEnd::CutOff),
            with_a_part(AnswerEnd::Declined),
        ],
    )
    .await;
    let cut_off = server.owner_asks().await.rest().await;
    assert_eq!(
        types_of(&cut_off),
        ["part", "suggestion", "cut_off", "ended"]
    );
    assert_eq!(server.last_failure_code().await, None);

    let declined = server.owner_asks().await.rest().await;
    assert_eq!(
        types_of(&declined),
        ["part", "suggestion", "failed", "ended"]
    );
    assert_eq!(failure_codes(&declined), ["assistant_declined"]);
    let kept = server.last_failure_code().await;
    assert_eq!(kept.as_deref(), Some("assistant_declined"));
    assert_eq!(server.provider.questions().len(), 2);
}

// AC: AI-11.4
#[tokio::test]
async fn ai_11_4_a_busy_provider_is_asked_once_more_after_its_wait() {
    for (test_name, retry_after, expected_seconds) in [
        ("retry-unnamed", None, 2),
        ("retry-named", Some("20"), 20),
        ("retry-long", Some("21"), 2),
    ] {
        let first = match retry_after {
            Some(seconds) => busy().with_header("retry-after", seconds),
            None => busy(),
        };
        let server = AskingServer::start(test_name, [first, text_answer("Seven.")]).await;
        let open_answer = server.owner_asks().await;
        let pause = Duration::from_secs(expected_seconds);
        wait_until("the pause", || server.timer.waits().contains(&pause)).await;
        assert_eq!(server.provider.questions().len(), 1, "{test_name}");
        server.timer.advance(pause);
        let events = open_answer.rest().await;
        assert_eq!(events, [text_event("Seven."), ended_event()], "{test_name}");
        assert_eq!(server.provider.questions().len(), 2, "{test_name}");
        assert_eq!(server.last_failure_code().await, None, "{test_name}");
    }
}

// AC: AI-11.4
#[tokio::test]
async fn ai_11_4_it_is_asked_no_third_time() {
    let server = AskingServer::start("retry-twice", [busy(), busy(), text_answer("Late.")]).await;
    let open_answer = server.owner_asks().await;
    let pause = Duration::from_secs(2);
    wait_until("the pause", || server.timer.waits().contains(&pause)).await;
    server.timer.advance(pause);
    let events = open_answer.rest().await;
    assert_eq!(types_of(&events), ["failed", "ended"]);
    assert_eq!(failure_codes(&events), ["assistant_busy"]);
    assert_eq!(server.provider.questions().len(), 2);
    let kept = server.last_failure_code().await;
    assert_eq!(kept.as_deref(), Some("assistant_busy"));
}

// AC: AI-11.4
#[tokio::test]
async fn ai_11_4_nothing_is_asked_again_after_a_text_or_another_failure() {
    let kind = ProviderKind::OpenaiCompatible;
    let overloaded = error_body(kind, "server_error", None, "Overloaded.");
    let mut begun = AnswerWriter::new(kind)
        .text("There are")
        .raw(&error_event(kind, &overloaded));
    let begun = FakeAnswer::stream(&begun.take());
    let refused_key = FakeAnswer::json(
        401,
        &error_body(
            kind,
            "invalid_request_error",
            Some("invalid_api_key"),
            "No.",
        ),
    );
    let server = AskingServer::start("no-retry", [begun, refused_key]).await;

    let events = server.owner_asks().await.rest().await;
    assert_eq!(types_of(&events), ["text", "failed", "ended"]);
    assert_eq!(failure_codes(&events), ["assistant_busy"]);
    assert_eq!(server.provider.questions().len(), 1);

    let events = server.owner_asks().await.rest().await;
    assert_eq!(types_of(&events), ["failed", "ended"]);
    assert_eq!(failure_codes(&events), ["assistant_key_refused"]);
    assert_eq!(server.provider.questions().len(), 2);
}

// AC: AI-01.5
#[tokio::test]
async fn ai_01_5_the_level_is_asked_again_before_each_request() {
    for (test_name, level_after, code) in [
        ("level-gone", None, "not_found"),
        ("level-lower", Some("comment"), "forbidden"),
    ] {
        let kind = ProviderKind::OpenaiCompatible;
        let part = patch(json!([add_table("publishers")]));
        let mut writer = AnswerWriter::new(kind).text("One moment.");
        let first_half = writer.take();
        let second_half = writer
            .call("call_1", "suggest_changes", &[&part.to_string()])
            .end(AnswerEnd::ToolsCalled)
            .take();
        let first = FakeAnswer::stream(&first_half)
            .then_hold()
            .then(&second_half);
        let server = AskingServer::start(test_name, [first, text_answer("Never sent.")]).await;
        server.live.grant(Some("edit")).await;
        let member_token = server.live.server.member_token.as_str();
        let response = server
            .ask_with(&server.question(), Some(member_token))
            .await;
        let mut open_answer = OpenAnswer::of(response);
        assert_eq!(
            open_answer.next_event().await,
            Some(text_event("One moment."))
        );

        server.live.grant(level_after).await;
        server.provider.release();
        let events = open_answer.rest().await;
        // No suggestion: what is made of the diagram is not for them any more.
        assert_eq!(
            types_of(&events),
            ["part", "failed", "ended"],
            "{test_name}"
        );
        assert_eq!(failure_codes(&events), [code]);
        assert_eq!(server.provider.questions().len(), 1);
        assert_eq!(server.last_failure_code().await, None);
    }
}
