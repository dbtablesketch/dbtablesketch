//! A person's test request with their own key (AI-13.8): the test of the admin's provider (AI-11.1), sent
//! to the person's, with its steps told to them alone. Over the real router, providers inside the test
//! and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::assistant::provider::AnswerEnd;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::features::assistant::test_request::TEST_TOOL;
use serde_json::{Value, json};

use common::assistant_answers::{AskingServer, refusal_of, wait_until};
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::own_key_steps::{
    OWN_KEY_PATH, OWN_KEY_TEST_PATH, admin_saves, is_sent_with, list_providers,
    question_with_own_key, read_as, save_own_key,
};
use common::provider_answers::{AnswerWriter, error_body};
use common::sharing_server::{Answer, send_to};
use common::word_reading_provider::word_in;

const KIND: ProviderKind = ProviderKind::OpenaiCompatible;

/// What stands in an answer for the word the model read.
const READ_WORD: &str = "the-word-it-read";

fn own_key_text() -> String {
    "own-key-of-a-test-".repeat(2)
}

/// The word of the test in the instructions of a request.
fn read_word(body: &Value) -> String {
    let instructions = &body["messages"][0]["content"];
    word_in(instructions.as_str().unwrap_or_default())
}

/// The model calls the tool of the test with the word it read.
fn passing_answer() -> FakeAnswer {
    let arguments = json!({ "word": READ_WORD }).to_string();
    let mut answer = AnswerWriter::new(KIND)
        .call("call_1", TEST_TOOL, &[&arguments])
        .end(AnswerEnd::ToolsCalled);
    FakeAnswer::stream(&answer.take()).filling_in(READ_WORD, read_word)
}

/// Saves the member's key for this provider.
async fn save_key_for(server: &AskingServer, provider: &FakeAssistantProvider) {
    let provider_id = list_providers(server, &[(KIND, provider)]).await.remove(0);
    let own_key = json!({
        "provider": provider_id, "model": "own-model", "key": own_key_text(),
        "uses_instance": true,
    });
    save_own_key(server, &server.live.server.member_token, own_key).await;
}

async fn member_tests(server: &AskingServer) -> Answer {
    let member_token = server.live.server.member_token.as_str();
    server
        .live
        .send(Method::POST, OWN_KEY_TEST_PATH, None, member_token)
        .await
}

// AC: AI-13.8
#[tokio::test]
async fn ai_13_8_the_test_goes_to_the_person_s_provider_with_their_key() {
    let server = AskingServer::start("own-test-passes", []).await;
    let own_provider = FakeAssistantProvider::start([passing_answer()]).await;
    // Also while the person uses the instance's provider, so that they can try before they switch.
    save_key_for(&server, &own_provider).await;

    let answer = member_tests(&server).await;

    assert_eq!(answer.status, StatusCode::OK);
    assert_eq!(answer.json(), json!({ "model": "own-model" }));
    let questions = own_provider.questions();
    assert_eq!(questions.len(), 1);
    assert!(is_sent_with(&questions[0], &own_key_text()), "another key");
    assert_eq!(questions[0].body["model"], "own-model");
    assert!(server.provider.questions().is_empty());
    assert_eq!(server.live.state().open_answers.count(), 0);
}

// AC: AI-13.8
#[tokio::test]
async fn ai_13_8_a_failed_test_names_its_step_and_asks_nobody_else() {
    let server = AskingServer::start("own-test-fails", [passing_answer()]).await;
    let refusing = |status, code| {
        let error = error_body(KIND, "an_error", Some(code), "Words of the provider");
        FakeAnswer::json(status, &error)
    };
    let mut no_call = AnswerWriter::new(KIND)
        .text("Words of the provider")
        .end(AnswerEnd::Finished);
    let answers = [
        refusing(401, "invalid_api_key"),
        refusing(429, "insufficient_quota"),
        refusing(404, "model_not_found"),
        FakeAnswer::stream(&no_call.take()),
    ];
    let own_provider = FakeAssistantProvider::start(answers).await;
    save_key_for(&server, &own_provider).await;
    for (step, status, provider_code) in [
        ("sign_in", Some(401), Some("invalid_api_key")),
        ("sign_in", Some(429), Some("insufficient_quota")),
        ("model", Some(404), Some("model_not_found")),
        ("tools", None, None),
    ] {
        let answer = member_tests(&server).await;
        assert_eq!(answer.status, StatusCode::BAD_GATEWAY, "{step}");
        assert_eq!(answer.error_code(), "assistant_failed", "{step}");
        let body = answer.json();
        let error = &body["error"];
        let found = json!([error["step"], error["status"], error["provider_code"]]);
        assert_eq!(found, json!([step, status, provider_code]));
        let text = body.to_string();
        assert!(!text.contains("Words of the provider"), "{step}");
        assert!(!text.contains(&own_key_text()), "the key");
    }
    assert_eq!(own_provider.questions().len(), 4);
    assert!(server.provider.questions().is_empty());
    assert_eq!(server.last_failure_code().await, None);
}

// AC: AI-13.8
#[tokio::test]
async fn ai_13_8_without_a_key_that_can_be_used_nothing_is_sent() {
    let server = AskingServer::start("own-test-refused", [passing_answer()]).await;
    let own_provider = FakeAssistantProvider::start([passing_answer()]).await;
    let signed_out = send_to(
        server.live.state(),
        Method::POST,
        OWN_KEY_TEST_PATH,
        None,
        None,
    )
    .await;
    assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED);
    let without_key = member_tests(&server).await;
    assert_eq!(without_key.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(without_key.error_code(), "key_required");

    save_key_for(&server, &own_provider).await;
    admin_saves(&server, json!({ "own_keys_allowed": false })).await;
    let turned_off = member_tests(&server).await;
    assert_eq!(turned_off.status, StatusCode::CONFLICT);
    assert_eq!(turned_off.error_code(), "own_keys_off");

    let changes = json!({ "own_keys_allowed": true, "own_key_addresses": [] });
    admin_saves(&server, changes).await;
    let address_gone = member_tests(&server).await;
    assert_eq!(address_gone.status, StatusCode::UNPROCESSABLE_ENTITY);
    let field = address_gone.json()["error"]["fields"]["provider"].clone();
    assert_eq!(field["code"], "provider_invalid");

    assert!(own_provider.questions().is_empty());
    assert!(server.provider.questions().is_empty());
}

// AC: AI-13.8
#[tokio::test]
async fn ai_13_8_a_person_has_one_test_at_a_time_and_no_answer_beside_it() {
    let mut writer = AnswerWriter::new(KIND);
    let beginning = writer.take();
    let end = writer
        .call("call_1", TEST_TOOL, &[r#"{"word": "unknown"}"#])
        .end(AnswerEnd::ToolsCalled)
        .take();
    let held = FakeAnswer::stream(&beginning).then_hold().then(&end);
    let server = AskingServer::without_instance_provider("own-test-one").await;
    let own_provider = FakeAssistantProvider::start([held, passing_answer()]).await;
    save_key_for(&server, &own_provider).await;
    let provider_id =
        read_as(&server, OWN_KEY_PATH, &server.live.server.member_token).await["provider"].clone();
    let own_key_alone =
        json!({ "provider": provider_id, "model": "own-model", "uses_instance": false });
    save_own_key(&server, &server.live.server.member_token, own_key_alone).await;
    server.live.grant(Some("edit")).await;

    let first = member_tests(&server);
    let meanwhile = async {
        wait_until("the first test", || own_provider.questions().len() == 1).await;
        let second = member_tests(&server).await;
        assert_eq!(second.status, StatusCode::CONFLICT);
        assert_eq!(second.error_code(), "assistant_answering");
        let question = question_with_own_key(&server, &own_provider);
        let member_token = Some(server.live.server.member_token.as_str());
        let response = server.ask_with(&question, member_token).await;
        let refusal = refusal_of(response).await;
        assert_eq!(
            refusal,
            (StatusCode::CONFLICT, "assistant_answering".to_owned())
        );
        own_provider.release();
    };
    let (first, ()) = tokio::join!(first, meanwhile);
    assert_eq!(first.json()["error"]["step"], "context");
    assert_eq!(own_provider.questions().len(), 1);

    let next = member_tests(&server).await;
    assert_eq!(next.status, StatusCode::OK);
}
