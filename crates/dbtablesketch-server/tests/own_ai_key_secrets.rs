//! A person's own AI key stays secret (AI-13.2): it is saved, kept, refused, used, read
//! and deleted over the
//! real router and a real database, with every log line at `trace` captured from every thread. No answer
//! to the person, an admin or somebody else, no event, log line or table may hold it, as it is or in
//! base64. No assertion message prints it.

mod common;

use axum::http::{Method, StatusCode};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::json;

use common::assistant_answers::answers_path;
use common::assistant_server::{ASSISTANT_PATH, AssistantServer, provider_key};
use common::captured_logs::CapturedLogs;
use common::own_key_steps::{OWN_KEY_PATH, OWN_KEY_TEST_PATH};
use common::sharing_server::LIBRARY_ID;
use common::team_server::MEMBER_USER_ID;

// AC: AI-13.2
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ai_13_2_no_answer_event_log_line_or_table_holds_a_person_s_key() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let mut server = AssistantServer::start("own-key-secrets").await;
    let instance_key_text = "0123456789abcdef".repeat(4);
    server.instance_key = InstanceKey::from_hex(&instance_key_text).expect("it is a key");
    let refused_key = "refused-key-of-a-test-".repeat(2);
    let person = Some(server.people.member_token.as_str());
    let admin = Some(server.people.owner_token.as_str());

    let with_key = json!({ "provider": "openai", "model": "a-model", "key": provider_key() });
    let without_key = json!({ "provider": "openai", "model": "other-model" });
    let wrong_model = json!({ "provider": "openai", "model": "", "key": refused_key });
    let wrong_key =
        json!({ "provider": "openai", "model": "a-model", "key": format!("{refused_key} ") });
    let key_as_model_and_address = json!({
        "provider": refused_key, "model": format!("{refused_key}\n"), "address": refused_key,
    });
    let broken_json = format!(r#"{{"key":"{refused_key}""#);
    for (body, status) in [
        (with_key.to_string(), StatusCode::OK),
        (without_key.to_string(), StatusCode::OK),
        (wrong_model.to_string(), StatusCode::UNPROCESSABLE_ENTITY),
        (wrong_key.to_string(), StatusCode::UNPROCESSABLE_ENTITY),
        (
            key_as_model_and_address.to_string(),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        (broken_json, StatusCode::BAD_REQUEST),
    ] {
        let answer = server
            .send(Method::PUT, OWN_KEY_PATH, Some(&body), person)
            .await;
        assert_eq!(answer.status, status);
    }
    // The key is used: for the test request, and for a question about a diagram.
    let tested = server
        .send(Method::POST, OWN_KEY_TEST_PATH, None, person)
        .await;
    assert_eq!(tested.status, StatusCode::OK);
    server
        .people
        .database
        .execute(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
            &[LIBRARY_ID, MEMBER_USER_ID, "edit"],
        )
        .await;
    let question = json!({
        "provider_host": "api.openai.com",
        "key_owner": "own",
        "revision": 1,
        "messages": [{ "author": "person", "text": "Which tables are there?" }],
    });
    let answered = server
        .send(
            Method::POST,
            &answers_path(),
            Some(&question.to_string()),
            person,
        )
        .await;
    assert_eq!(answered.status, StatusCode::OK);
    let rows = server
        .people
        .database
        .text_rows("SELECT encrypted_key FROM assistant_own_keys", &[])
        .await;
    assert_eq!(rows.len(), 1);
    assert!(!rows[0][0].is_empty(), "the encrypted key is stored");

    for (path, session_token) in [
        (OWN_KEY_PATH, person),
        ("/api/account", person),
        ("/api/auth/session", person),
        (OWN_KEY_PATH, admin),
        (ASSISTANT_PATH, admin),
        ("/api/instance/settings", admin),
        ("/api/instance/users", admin),
        ("/api/instance/audit", admin),
    ] {
        let answer = server.send(Method::GET, path, None, session_token).await;
        assert_eq!(answer.status, StatusCode::OK, "{path}");
    }
    let tables = format!("{:?}", server.people.database.contents().await);
    let deleted = server
        .send(Method::DELETE, OWN_KEY_PATH, None, person)
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let tables_after = format!("{:?}", server.people.database.contents().await);
    assert!(!tables_after.contains(&rows[0][0]), "the key is deleted");

    let logs = captured_logs.lines_with("").join("\n");
    assert!(logs.contains(REQUEST_LOG_TARGET), "requests are captured");
    let bodies = server
        .bodies
        .lock()
        .expect("the bodies lock is not poisoned")
        .join("\n");
    for (place, text) in [
        ("an answer", &bodies),
        ("a log line", &logs),
        ("a table", &tables),
        ("a table after the deletion", &tables_after),
    ] {
        for (text_name, secret) in [
            ("the key", provider_key()),
            ("the refused key", refused_key.clone()),
            ("the instance key", instance_key_text.clone()),
        ] {
            assert!(!text.contains(&secret), "{place} holds {text_name}");
            assert!(
                !text.contains(&STANDARD.encode(&secret)),
                "{place} holds {text_name} in base64"
            );
        }
    }
    assert!(
        !bodies.contains(&rows[0][0]),
        "an answer holds the encrypted key"
    );
    assert!(
        !logs.contains(&rows[0][0]),
        "a log line holds the encrypted key"
    );
}
