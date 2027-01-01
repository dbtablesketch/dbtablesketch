//! The assistant's settings (AI-01.1 to AI-01.3) over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a key.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::SecretSetting;
use dbtablesketch_server::features::assistant::failure::AssistantFailure;
use dbtablesketch_server::features::assistant::settings::{
    GivenAssistantSettings, ProviderKey, ProviderKind,
};
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use serde_json::{Value, json};
use time::format_description::well_known::Rfc3339;

use common::assistant_server::{
    ASSISTANT_PATH, AssistantServer, provider_key, working_assistant_settings,
};
use common::audit_log::{clear_audit_events, stored_events};
use common::fixed_now;
use common::sharing_server::Answer;

/// What a new instance answers.
fn new_instance_settings() -> Value {
    json!({
        "enabled": false,
        "problem": null,
        "kind": "openai_compatible",
        "address": "",
        "model": "",
        "key_set": false,
        "max_answer_tokens": 16000,
        "reasoning_effort": "",
        "messages_per_day": null,
        "own_keys_allowed": true,
        "own_key_addresses": [],
        "set_by_environment": [],
        "last_failure": null,
        "last_30_days": { "messages": 0, "input_tokens": 0, "output_tokens": 0 },
    })
}

/// The answer to [`working_assistant_settings`].
fn working_answer() -> Value {
    json!({
        "enabled": true,
        "problem": null,
        "kind": "openai_compatible",
        "address": "https://api.example.com/v1",
        "model": "example-model",
        "key_set": true,
        "max_answer_tokens": 16000,
        "reasoning_effort": "",
        "messages_per_day": null,
        "own_keys_allowed": true,
        "own_key_addresses": [],
        "set_by_environment": [],
        "last_failure": null,
        "last_30_days": { "messages": 0, "input_tokens": 0, "output_tokens": 0 },
    })
}

/// Checks a refusal's status and code.
fn assert_refused(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

/// The refused fields and their codes, by name.
fn refused_fields(answer: &Answer) -> Vec<(String, String)> {
    let body = answer.json();
    let fields = body["error"]["fields"]
        .as_object()
        .expect("the answer lists the fields");
    let mut refused: Vec<_> = fields
        .iter()
        .map(|(name, field)| {
            let code = field["code"].as_str().expect("a field has a code");
            (name.clone(), code.to_owned())
        })
        .collect();
    refused.sort_unstable();
    refused
}

fn named(fields: &[(&str, &str)]) -> Vec<(String, String)> {
    fields
        .iter()
        .map(|(name, code)| ((*name).to_owned(), (*code).to_owned()))
        .collect()
}

// AC: AI-01.1
#[tokio::test]
async fn ai_01_1_only_the_instance_admin_reads_and_changes_the_settings() {
    let server = AssistantServer::start("forbidden").await;
    let body = working_assistant_settings().to_string();
    let member = Some(server.people.member_token.as_str());
    for (session_token, status, code) in [
        (member, StatusCode::FORBIDDEN, "forbidden"),
        (None, StatusCode::UNAUTHORIZED, "unauthenticated"),
    ] {
        let read = server
            .send(Method::GET, ASSISTANT_PATH, None, session_token)
            .await;
        assert_refused(&read, status, code, "a read");
        for body in [body.as_str(), "{}", "not JSON"] {
            let save = server
                .send(Method::PUT, ASSISTANT_PATH, Some(body), session_token)
                .await;
            assert_refused(&save, status, code, "a save");
        }
    }
    assert!(server.stored_rows().await.is_empty());
    assert_eq!(server.read().await, new_instance_settings());
}

// AC: AI-01.1
#[tokio::test]
async fn ai_01_1_the_admin_turns_the_assistant_on_and_off_again() {
    let server = AssistantServer::start("on-and-off").await;
    assert!(server.working_settings().await.is_none());

    let saved = server.save_accepted(working_assistant_settings()).await;
    assert_eq!(saved, working_answer());
    assert_eq!(server.read().await, working_answer());
    assert!(server.asks_with_key(&provider_key()).await);

    let rest = json!({
        "address": " https://API.example.com:443/v1/ ",
        "max_answer_tokens": 128_000,
        "reasoning_effort": "none",
        "messages_per_day": 200,
    });
    // The same address written another way is no other provider.
    let changed = server.save_accepted(rest).await;
    assert_eq!(changed["address"], "https://api.example.com/v1");
    assert_eq!(changed["key_set"], true);
    assert_eq!(changed["max_answer_tokens"], 128_000);
    assert_eq!(changed["reasoning_effort"], "none");
    assert_eq!(changed["messages_per_day"], 200);
    let emptied = server
        .save_accepted(json!({ "reasoning_effort": "", "messages_per_day": null }))
        .await;
    assert_eq!(emptied["reasoning_effort"], "");
    assert_eq!(emptied["messages_per_day"], Value::Null);

    let turned_off = server.save_accepted(json!({ "enabled": false })).await;
    assert_eq!(turned_off["enabled"], false);
    assert_eq!(turned_off["model"], "example-model");
    assert!(server.working_settings().await.is_none());

    // Turned on again, the key is still there.
    server.save_accepted(json!({ "enabled": true })).await;
    assert!(server.asks_with_key(&provider_key()).await);
}

/// The path that tells a page who is signed in, and where their questions go.
const SESSION_PATH: &str = "/api/auth/session";

// AC: AI-01.1, AI-01.4
#[tokio::test]
async fn ai_01_4_a_person_learns_the_host_and_the_model_and_only_while_the_assistant_is_on() {
    let server = AssistantServer::start("shown-provider").await;
    let owner_token = server.people.owner_token.as_str();
    let member_token = server.people.member_token.as_str();
    let what_is_told = async |session_token: &str| {
        let answer = server
            .send(Method::GET, SESSION_PATH, None, Some(session_token))
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        let body = answer.json();
        assert!(body["user"]["id"].is_string());
        body.get("assistant").cloned()
    };
    for session_token in [owner_token, member_token] {
        assert_eq!(what_is_told(session_token).await, None, "a new instance");
    }

    server.save_accepted(working_assistant_settings()).await;
    let address = "https://models.example.com:8443/of/a/team/v1";
    let settings = json!({
        "address": address,
        "key": provider_key(),
        "messages_per_day": 200,
        "reasoning_effort": "low",
    });
    server.save_accepted(settings).await;
    let shown = json!({
        "host": "models.example.com:8443", "model": "example-model", "key_owner": "instance",
        "messages_left": 200,
    });
    for session_token in [owner_token, member_token] {
        assert_eq!(what_is_told(session_token).await, Some(shown.clone()));
    }

    let signed_out = server.send(Method::GET, SESSION_PATH, None, None).await;
    assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED);
    let public = server
        .send(Method::GET, "/api/instance/public", None, None)
        .await;
    for answer in [signed_out, public] {
        let text = String::from_utf8_lossy(&answer.body).into_owned();
        assert!(!text.contains("example-model") && !text.contains("assistant"));
    }

    server.save_accepted(json!({ "enabled": false })).await;
    assert_eq!(what_is_told(member_token).await, None, "turned off");
}

// AC: AI-01.3, AI-01.4
#[tokio::test]
async fn ai_01_4_an_assistant_that_cannot_work_is_told_to_nobody() {
    let mut server = AssistantServer::start("shown-key-again").await;
    server.save_accepted(working_assistant_settings()).await;
    server.instance_key = InstanceKey::generate().expect("the system gives random bytes");
    let owner_token = Some(server.people.owner_token.as_str());
    let answer = server
        .send(Method::GET, SESSION_PATH, None, owner_token)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    assert!(answer.json().get("assistant").is_none());
}

// AC: AI-01.1
#[tokio::test]
async fn ai_01_1_a_wrong_value_answers_422_with_every_refused_field() {
    let server = AssistantServer::start("fields").await;
    let refused = server
        .save(json!({
            "enabled": "yes",
            "kind": "other",
            "address": "https://ada@api.example.com",
            "model": "two\nlines",
            "key": "",
            "max_answer_tokens": 999,
            "reasoning_effort": 3,
            "messages_per_day": 0,
            "colour": "blue",
        }))
        .await;
    assert_refused(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "wrong values",
    );
    assert_eq!(
        refused_fields(&refused),
        named(&[
            ("address", "address_invalid"),
            ("colour", "unknown_setting"),
            ("enabled", "setting_boolean_required"),
            ("key", "key_invalid"),
            ("kind", "kind_invalid"),
            ("max_answer_tokens", "max_answer_tokens_invalid"),
            ("messages_per_day", "messages_per_day_invalid"),
            ("model", "model_invalid"),
            ("reasoning_effort", "reasoning_effort_invalid"),
        ])
    );

    let incomplete = server.save(json!({ "enabled": true })).await;
    assert_eq!(
        refused_fields(&incomplete),
        named(&[("address", "address_required"), ("model", "model_required")])
    );
    assert!(server.stored_rows().await.is_empty());

    // Turned off, the settings may be incomplete.
    server.save_accepted(json!({ "model": "a-model" })).await;
}

// AC: AI-01.1
#[tokio::test]
async fn ai_01_1_a_change_writes_events_with_the_names_and_no_value() {
    let server = AssistantServer::start("audit").await;
    let database = &server.people.database;
    server.save_accepted(working_assistant_settings()).await;
    clear_audit_events(database).await;

    // The same key entered again is no change.
    let same = json!({ "key": provider_key(), "model": "example-model" });
    server.save_accepted(same).await;
    assert_eq!(stored_events(database).await, []);

    let other_key = "another-key-of-a-test-".repeat(2);
    server
        .save_accepted(json!({ "key": other_key, "model": "other-model" }))
        .await;
    let events = format!("{:?}", stored_events(database).await);
    for name in ["assistant.key", "assistant.model"] {
        assert!(events.contains(name), "{name} is named");
    }
    for value in [other_key.as_str(), "other-model", "example-model"] {
        assert!(!events.contains(value), "an event holds a value");
    }
}

// AC: AI-01.2
#[tokio::test]
async fn ai_01_2_a_stored_key_is_kept_but_never_goes_to_another_server() {
    let server = AssistantServer::start("other-server").await;
    server.save_accepted(working_assistant_settings()).await;
    let renamed = server
        .save_accepted(json!({ "model": "other-model" }))
        .await;
    assert_eq!(renamed["key_set"], true);
    assert!(server.asks_with_key(&provider_key()).await);

    let stored_before = server.stored_rows().await;
    for change in [
        json!({ "kind": "anthropic" }),
        json!({ "address": "https://api.example.net/v1" }),
        json!({ "address": "http://api.example.com/v1" }),
        json!({ "address": "https://api.example.com:8443/v1" }),
        json!({ "address": "https://api.example.com/v2" }),
        // Turned off first, the change would only be a step on the way.
        json!({ "enabled": false, "address": "https://api.example.net/v1" }),
    ] {
        let refused = server.save(change.clone()).await;
        assert_refused(
            &refused,
            StatusCode::UNPROCESSABLE_ENTITY,
            "key_required",
            &change.to_string(),
        );
        assert_eq!(refused_fields(&refused), named(&[("key", "key_required")]));
    }
    assert!(
        server.stored_rows().await == stored_before,
        "nothing was saved"
    );

    let moved = server
        .save_accepted(json!({ "kind": "anthropic", "key": provider_key() }))
        .await;
    assert_eq!(moved["kind"], "anthropic");
    assert!(server.asks_with_key(&provider_key()).await);
}

// AC: AI-01.2
#[tokio::test]
async fn ai_01_2_a_provider_without_a_key_works_and_can_move() {
    let server = AssistantServer::start("no-key").await;
    let local = json!({
        "enabled": true,
        "address": "http://localhost:11434/v1",
        "model": "a-local-model",
    });
    let saved = server.save_accepted(local).await;
    assert_eq!(saved["key_set"], false);
    assert_eq!(saved["problem"], Value::Null);
    let moved = json!({ "address": "http://192.168.1.20:8000/v1" });
    server.save_accepted(moved).await;
    let settings = server.working_settings().await.expect("it works");
    assert!(settings.provider_key == ProviderKey::NotSet);

    // A key can be forgotten, also together with a move to another server.
    server.save_accepted(working_assistant_settings()).await;
    let forgotten = server
        .save_accepted(json!({ "key": null, "address": "http://localhost:11434/v1" }))
        .await;
    assert_eq!(forgotten["key_set"], false);
    assert_eq!(server.stored_rows().await[0][2], "");
}

// AC: AI-01.3
#[tokio::test]
async fn ai_01_3_the_environment_wins_over_the_page_and_cannot_be_changed_there() {
    let mut server = AssistantServer::start("environment").await;
    server.save_accepted(working_assistant_settings()).await;
    server.save_accepted(json!({ "enabled": false })).await;
    let given_key = "key-of-the-environment-".repeat(2);
    server.given = GivenAssistantSettings {
        kind: Some(ProviderKind::Anthropic),
        address: Some("https://api.example.org".to_owned()),
        provider_key: Some(SecretSetting::new(&*given_key)),
        max_answer_tokens: Some(32_000),
        messages_per_day: Some(50),
        ..GivenAssistantSettings::default()
    };
    let read = server.read().await;
    assert_eq!(
        read,
        json!({
            "enabled": true,
            "problem": null,
            "kind": "anthropic",
            "address": "https://api.example.org",
            "model": "example-model",
            "key_set": true,
            "max_answer_tokens": 32000,
            "reasoning_effort": "",
            "messages_per_day": 50,
            "own_keys_allowed": true,
            "own_key_addresses": [],
            "set_by_environment": [
                "enabled", "kind", "address", "key", "max_answer_tokens", "messages_per_day"
            ],
            "last_failure": null,
            "last_30_days": { "messages": 0, "input_tokens": 0, "output_tokens": 0 },
        })
    );
    assert!(server.asks_with_key(&given_key).await);

    let stored_before = server.stored_rows().await;
    let refused = server
        .save(json!({ "address": "wrong", "key": provider_key(), "model": "other-model" }))
        .await;
    assert_refused(
        &refused,
        StatusCode::CONFLICT,
        "set_by_environment",
        "fields of the environment",
    );
    assert_eq!(
        refused_fields(&refused),
        named(&[
            ("address", "set_by_environment"),
            ("key", "set_by_environment")
        ])
    );
    assert!(
        server.stored_rows().await == stored_before,
        "nothing was saved"
    );
    let renamed = server
        .save_accepted(json!({ "model": "other-model" }))
        .await;
    assert_eq!(renamed["model"], "other-model");
}

// AC: AI-01.2, AI-01.3
#[tokio::test]
async fn ai_01_3_a_key_and_a_server_from_two_places_never_meet() {
    let mut server = AssistantServer::start("two-places").await;
    server.save_accepted(working_assistant_settings()).await;

    // The page's key with a server of the environment.
    server.given.address = Some("https://api.example.org".to_owned());
    let read = server.read().await;
    assert_eq!(read["key_set"], false);
    assert_eq!(read["problem"], "key_required");
    assert!(server.working_settings().await.is_none());

    // The environment's key with the page's server.
    server.given = GivenAssistantSettings {
        provider_key: Some(SecretSetting::new("key-of-the-environment")),
        ..GivenAssistantSettings::default()
    };
    let read = server.read().await;
    assert_eq!(read["address"], "");
    assert_eq!(read["problem"], "address_required");
    assert!(server.working_settings().await.is_none());
    let refused = server
        .save(json!({ "address": "https://api.example.net" }))
        .await;
    assert_refused(
        &refused,
        StatusCode::CONFLICT,
        "set_by_environment",
        "a server for the environment's key",
    );
}

// AC: AI-01.3
#[tokio::test]
async fn ai_01_3_with_another_instance_key_the_assistant_is_off_until_the_key_is_entered_again() {
    let mut server = AssistantServer::start("another-key").await;
    server.save_accepted(working_assistant_settings()).await;
    server.instance_key = InstanceKey::generate().expect("the system gives random bytes");

    let read = server.read().await;
    assert_eq!(read["key_set"], false);
    assert_eq!(read["problem"], "key_required");
    assert!(server.working_settings().await.is_none());
    let refused = server.save(json!({ "model": "other-model" })).await;
    assert_refused(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "key_required",
        "another field",
    );

    let entered = server.save_accepted(json!({ "key": provider_key() })).await;
    assert_eq!(entered, working_answer());
    assert!(server.asks_with_key(&provider_key()).await);
}

// AC: AI-11.3
#[tokio::test]
async fn ai_11_3_the_admin_sees_the_last_failure_with_its_time_status_and_code() {
    let server = AssistantServer::start("last-failure").await;
    // Before the first save too, since the environment may give the provider.
    server
        .keep_failure(AssistantFailure::KeyRefused, Some(401))
        .await;
    let at = fixed_now().format(&Rfc3339).expect("the time is valid");
    let mut expected = new_instance_settings();
    expected["last_failure"] = json!({ "at": at, "status": 401, "code": "assistant_key_refused" });
    assert_eq!(server.read().await, expected);

    // A save leaves it, and it leaves the settings.
    let saved = server.save_accepted(working_assistant_settings()).await;
    assert_eq!(saved["last_failure"], expected["last_failure"]);
    let later = fixed_now() + Duration::from_secs(60);
    server.people.clock.set(later);
    server
        .keep_failure(AssistantFailure::Unreachable, None)
        .await;
    let at = later.format(&Rfc3339).expect("the time is valid");
    let mut expected = working_answer();
    expected["last_failure"] = json!({ "at": at, "status": null, "code": "assistant_unreachable" });
    assert_eq!(server.read().await, expected);
    assert!(server.asks_with_key(&provider_key()).await);
}
