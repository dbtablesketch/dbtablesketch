//! The provider's client secret stays secret (TM-08.1): it is saved, kept and refused over the real
//! router and a real database, with every log line at `trace` captured from every thread. No answer,
//! log line or table may hold it. No assertion message prints it.

mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::{Value, json};

use common::fake_openid_provider::{DISCOVERY_PATH, FakeOpenIdProvider, OtherProviderAnswer};
use common::single_sign_on_server::{
    SINGLE_SIGN_ON_PATH, SingleSignOnServer, client_secret, working_single_sign_on_settings,
};
use common::test_password;

/// Every log line written while the test runs, from any thread.
#[derive(Clone, Default)]
struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let mut captured = self.0.lock().expect("the log buffer is not poisoned");
        captured.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

// AC: TM-08.1
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn tm_08_1_no_answer_log_line_or_table_holds_the_client_secret() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let server = SingleSignOnServer::start("secrets").await;
    let provider = FakeOpenIdProvider::start().await;
    let secret = client_secret();
    let refused_secret = test_password("rusty anchor ", 2);

    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    server.read().await;
    server.save_accepted(json!({ "button_name": "Shop" })).await;
    let refused = server
        .save(json!({ "client_secret": refused_secret, "sso_session_hours": 0 }))
        .await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    let broken_json = format!(r#"{{"client_secret":"{secret}""#);
    let admin = Some(server.people.owner_token.as_str());
    let refused = server
        .send(Method::PUT, SINGLE_SIGN_ON_PATH, Some(&broken_json), admin)
        .await;
    assert_eq!(refused.status, StatusCode::BAD_REQUEST);
    let settings = server
        .send(Method::GET, "/api/instance/settings", None, admin)
        .await;
    assert_eq!(settings.status, StatusCode::OK);
    assert!(settings.json().get("single_sign_on").is_none());

    // A provider whose answer repeats the secret, as a document and as another issuer.
    let repeating_text = OtherProviderAnswer::Text(json!([refused_secret]).to_string());
    provider.answer_otherwise(DISCOVERY_PATH, Some(repeating_text));
    let refused = server
        .save(json!({ "client_secret": refused_secret }))
        .await;
    assert_eq!(refused.error_code(), "issuer_unreachable");
    provider.answer_otherwise(DISCOVERY_PATH, None);
    let repeating_issuer = format!("https://id.example.com/{}", refused_secret.trim_end());
    provider.change_discovery("issuer", json!(repeating_issuer));
    let refused = server
        .save(json!({ "client_secret": refused_secret }))
        .await;
    assert_eq!(refused.error_code(), "issuer_mismatch");

    assert!(server.signs_in_with_the_client_secret().await);
    let settings = server.working_settings().await.expect("it works");
    let printed_settings = format!("{settings:?}");

    let captured = captured_logs
        .0
        .lock()
        .expect("the log buffer is not poisoned")
        .clone();
    let logs = String::from_utf8_lossy(&captured).into_owned();
    assert!(logs.contains(REQUEST_LOG_TARGET), "requests are captured");
    assert!(
        logs.contains("TRACE") || logs.contains("DEBUG"),
        "the capture runs below info"
    );
    assert!(
        logs.contains("the sign-in provider names another issuer"),
        "the provider's problems are captured"
    );
    let rows = server.stored_rows().await;
    let stored: Value = serde_json::from_str(&rows[0][1]).expect("the row is JSON");
    assert!(stored["encrypted_client_secret"].is_string());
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
        ("a printed value", &printed_settings),
    ] {
        for (text_name, hidden_text) in [
            ("the client secret", secret.as_str()),
            ("the refused secret", refused_secret.trim_end()),
        ] {
            assert!(!text.contains(hidden_text), "{place} holds {text_name}");
        }
    }
}
