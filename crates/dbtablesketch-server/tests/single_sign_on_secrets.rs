//! The secrets of single sign-on stay secret: the provider's client secret is saved, kept and refused
//! (TM-08.1), and somebody signs in and is refused (TM-08.3), over the real router and a real database,
//! with every log line at `trace` captured from every thread. No answer, log line or table may hold the
//! client secret, and no answer or log line anything of a sign-in. No assertion message prints one.

mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::{Value, json};

use common::fake_openid_provider::{DISCOVERY_PATH, FakeOpenIdProvider, OtherProviderAnswer};
use common::provider_sign_in::{CONNECT_PATH, CONNECTED_SUBJECT, PROVIDER_CODE};
use common::sharing_server::session_token;
use common::single_sign_on_server::{
    SINGLE_SIGN_ON_PATH, SingleSignOnServer, client_secret, working_single_sign_on_settings,
};
use common::team_server::MEMBER_USER_ID;
use common::{test_password, valid_password};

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

/// Signs the connected person in and has a second sign-in refused, and answers what no log line and no
/// answer's body may hold, each with what it is.
async fn sign_in_secrets(
    server: &SingleSignOnServer,
    provider: &FakeOpenIdProvider,
) -> Vec<(&'static str, String)> {
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    server
        .save_accepted(json!({ "sso_groups_claim": "groups" }))
        .await;
    let mut secrets = vec![
        ("the code", PROVIDER_CODE.to_owned()),
        ("the subject", CONNECTED_SUBJECT.to_owned()),
        ("the access token", "access-of-the-fake-provider".to_owned()),
    ];
    for is_good in [true, false] {
        let browser = server.send_to_provider("%2F").await;
        let verifiers = server
            .people
            .database
            .text_rows("SELECT pkce_verifier FROM sign_in_attempts", &[])
            .await;
        secrets.push(("the verifier", verifiers[0][0].clone()));
        let mut claims = server.good_claims(provider, &browser);
        claims["email"] = json!("claimed@example.com");
        // Not a text or a list of texts, which is worth a warning (TM-10.5).
        claims["groups"] = json!({ "group-of-the-person": true });
        if !is_good {
            claims["aud"] = json!("audience-of-another-client");
        }
        let token = provider.signing_key.token(&claims);
        provider.give_token(&token);
        let answer = server.come_back(&browser).await;
        if is_good {
            assert_eq!(answer.status, StatusCode::SEE_OTHER);
            secrets.push(("the session token", session_token(&answer)));
        } else {
            assert_eq!(answer.error_code(), "sign_in_failed");
        }
        secrets.extend([
            ("the ID token", token),
            ("the state", browser.state),
            ("the nonce", browser.nonce),
            ("the browser's token", browser.browser_token),
        ]);
    }
    // Connecting asks for the password, and comes back with an identity that is refused.
    let owner_token = server.people.owner_token.as_str();
    let body = json!({ "current_password": valid_password() });
    let browser = server
        .send_to_provider_from_session(CONNECT_PATH, body, owner_token)
        .await;
    // The one answer whose body has the address at the provider, with the state and the nonce in it.
    let sent_there = server
        .bodies
        .lock()
        .expect("the bodies lock is not poisoned")
        .pop()
        .expect("an answer");
    assert!(sent_there.contains(&browser.state), "it is that answer");
    let token = provider
        .signing_key
        .token(&server.good_claims(provider, &browser));
    provider.give_token(&token);
    let refused = server
        .come_back_with_session(&browser, owner_token, "")
        .await;
    assert_eq!(refused.error_code(), "identity_in_use");
    secrets.extend([
        ("the password", valid_password()),
        ("another ID token", token),
        ("another state", browser.state),
        ("another nonce", browser.nonce),
        ("another browser's token", browser.browser_token),
    ]);
    secrets.push(("a group", "group-of-the-person".to_owned()));
    secrets.push(("a claimed email", "claimed@example.com".to_owned()));
    secrets.push(("a claim", "audience-of-another-client".to_owned()));
    secrets
}

// AC: TM-08.1, TM-08.3, TM-10.5
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn tm_08_1_no_answer_log_line_or_table_holds_a_secret_of_single_sign_on() {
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
    let sign_in_secrets = sign_in_secrets(&server, &provider).await;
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
    assert!(
        logs.contains("the claim that names the teams of somebody who signed in could not be read"),
        "the unclear claim is captured"
    );
    assert!(
        logs.contains("the ID token is for another client"),
        "why a sign-in is refused is captured"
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
    for (place, text) in [("an answer", &bodies), ("a log line", &logs)] {
        // By its number: a name that is kept beside a secret counts as one for the code scan.
        for (index, (_, hidden_text)) in sign_in_secrets.iter().enumerate() {
            let is_hidden = !text.contains(hidden_text);
            assert!(is_hidden, "{place} holds number {index} of a sign-in");
        }
    }
}
