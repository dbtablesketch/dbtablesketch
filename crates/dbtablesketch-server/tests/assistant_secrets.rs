//! The provider's key stays secret (AI-01.2): it is saved, kept, refused, read and used over the real
//! router and a real database, with every log line at `trace` captured from every thread. No answer, log
//! line or table may hold it or the instance key. No assertion message prints them.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel, SecretSetting};
use dbtablesketch_server::features::assistant::settings::GivenAssistantSettings;
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::json;

use common::assistant_server::{
    ASSISTANT_PATH, AssistantServer, provider_key, working_assistant_settings,
};
use common::captured_logs::CapturedLogs;

// AC: AI-01.2
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ai_01_2_no_answer_log_line_or_table_holds_the_key() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let mut server = AssistantServer::start("secrets").await;
    let instance_key_text = "0123456789abcdef".repeat(4);
    server.instance_key = InstanceKey::from_hex(&instance_key_text).expect("it is a key");
    let refused_key = "refused-key-of-a-test-".repeat(2);
    let given_key = "key-of-the-environment-".repeat(2);

    server.save_accepted(working_assistant_settings()).await;
    server.read().await;
    server
        .save_accepted(json!({ "model": "other-model" }))
        .await;
    for refused in [
        json!({ "key": refused_key, "max_answer_tokens": 1 }),
        json!({ "key": format!("{refused_key} with spaces") }),
        json!({ "address": "https://api.example.net" }),
    ] {
        let answer = server.save(refused).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY);
    }
    let broken_json = format!(r#"{{"key":"{}""#, provider_key());
    let admin = Some(server.people.owner_token.as_str());
    let answer = server
        .send(Method::PUT, ASSISTANT_PATH, Some(&broken_json), admin)
        .await;
    assert_eq!(answer.status, StatusCode::BAD_REQUEST);
    for path in ["/api/instance/settings", "/api/instance/audit"] {
        let answer = server.send(Method::GET, path, None, admin).await;
        assert_eq!(answer.status, StatusCode::OK, "{path}");
    }
    assert!(server.asks_with_key(&provider_key()).await);
    let rows = server.stored_rows().await;
    assert_eq!(rows.len(), 1);
    assert!(!rows[0][2].is_empty(), "the encrypted key is stored");

    // Once more with a key of the environment, which is stored nowhere.
    server.given = GivenAssistantSettings {
        address: Some("https://api.example.org".to_owned()),
        provider_key: Some(SecretSetting::new(&*given_key)),
        ..GivenAssistantSettings::default()
    };
    server.read().await;
    server
        .save_accepted(json!({ "model": "third-model" }))
        .await;
    assert!(server.asks_with_key(&given_key).await);

    let logs = captured_logs.lines_with("").join("\n");
    assert!(logs.contains(REQUEST_LOG_TARGET), "requests are captured");
    assert!(
        logs.contains("TRACE") || logs.contains("DEBUG"),
        "the capture runs below info"
    );
    let bodies = server
        .bodies
        .lock()
        .expect("the bodies lock is not poisoned")
        .join("\n");
    let tables = format!("{:?}", server.people.database.contents().await);
    for (place, text) in [
        ("an answer", &bodies),
        ("a log line", &logs),
        ("a table", &tables),
    ] {
        for (text_name, secret) in [
            ("the key", &provider_key()),
            ("the refused key", &refused_key),
            ("the environment's key", &given_key),
            ("the instance key", &instance_key_text),
        ] {
            assert!(!text.contains(secret), "{place} holds {text_name}");
        }
    }
}
