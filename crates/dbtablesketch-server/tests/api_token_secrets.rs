//! An API token is told once (AP-01.2): tokens are made, listed, used and revoked over the real router
//! and a real database, with every log line at `trace` captured from every thread. But for the 201 that
//! gives a token, no answer, event, mail or log line may hold it or its hash. No assertion message
//! prints them.

mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::api_tokens::api_token::ApiToken;
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::{Value, json};

use common::mailing_server::MailingServer;
use common::sharing_server::{LIBRARY_ID, answer_of};
use common::v1_requests::v1_request;
use common::{fixed_now, valid_password};

const TOKENS_PATH: &str = "/api/account/tokens";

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

/// The owner's request, checked to answer this status. Its body is kept with the others.
async fn owner_sends(
    mailing: &MailingServer,
    method: Method,
    path: &str,
    body: Option<Value>,
    status: StatusCode,
) -> Vec<u8> {
    let owner_token = mailing.server.people.owner_token.as_str();
    let answer = mailing.send(method, path, body, Some(owner_token)).await;
    assert_eq!(answer.status, status, "{path}");
    answer.body
}

/// A token the owner made, with its id.
struct MadeToken {
    id: String,
    token: ApiToken,
}

async fn make_token(mailing: &MailingServer, team_id: Option<&str>) -> MadeToken {
    let body = json!({
        "name": "Schema script",
        "team_id": team_id,
        "scope": "read_write",
        "expires_in_days": 30,
        "current_password": valid_password(),
    });
    let created = StatusCode::CREATED;
    let answer = owner_sends(mailing, Method::POST, TOKENS_PATH, Some(body), created).await;
    // The answer that gives the token is the last one kept, and no part of what is searched.
    let given = mailing
        .server
        .bodies
        .lock()
        .expect("the bodies lock is not poisoned")
        .pop()
        .expect("the answer was kept");
    let answered: Value = serde_json::from_slice(&answer).expect("the answer is JSON");
    let token = answered["token"].as_str().expect("the answer has a token");
    let token = ApiToken::parse(token).expect("the token has its form");
    assert_eq!(given.matches(token.as_str()).count(), 1);
    assert!(!given.contains(&token.hash()), "the 201 holds the hash");
    MadeToken {
        id: answered["id"].as_str().expect("an id").to_owned(),
        token,
    }
}

// AC: AP-01.2, SV-12.3
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ap_01_2_only_the_201_ever_holds_a_token() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let mailing = MailingServer::start("api-token-secrets").await;
    let team = json!({ "name": "Shop" });
    let team = owner_sends(
        &mailing,
        Method::POST,
        "/api/teams",
        Some(team),
        StatusCode::CREATED,
    )
    .await;
    let team: Value = serde_json::from_slice(&team).expect("the answer is JSON");
    let team_id = team["id"].as_str().expect("a team has an id");
    let team_tokens_path = format!("/api/teams/{team_id}/tokens");
    let made_tokens = [
        make_token(&mailing, None).await,
        make_token(&mailing, Some(team_id)).await,
        make_token(&mailing, Some(team_id)).await,
    ];

    // Each is sent as a program sends it, to a route that takes it and to one that takes none, and its
    // use is stored. The library is the owner's own, so only the first token reads it.
    let read_statuses = [StatusCode::OK, StatusCode::NOT_FOUND, StatusCode::NOT_FOUND];
    for (made, read_status) in made_tokens.iter().zip(read_statuses) {
        for (path, status) in [
            (format!("/v1/diagrams/{LIBRARY_ID}"), read_status),
            ("/api/diagrams".to_owned(), StatusCode::UNAUTHORIZED),
        ] {
            let request = v1_request(Method::GET, &path, Some(made.token.as_str()));
            let answer = answer_of(mailing.server.state(), request).await;
            assert_eq!(answer.status, status, "{path}");
            mailing
                .server
                .bodies
                .lock()
                .expect("the bodies lock is not poisoned")
                .push(String::from_utf8_lossy(&answer.body).into_owned());
        }
        let api_tokens = mailing.server.state().api_tokens;
        let found = api_tokens
            .find_api_token(&made.token.hash())
            .await
            .expect("the tokens are readable");
        assert!(found.is_some(), "the token works");
        api_tokens
            .note_api_token_use(&made.id, fixed_now())
            .await
            .expect("the use is stored");
    }

    let ok = StatusCode::OK;
    for path in [TOKENS_PATH, &team_tokens_path] {
        owner_sends(&mailing, Method::GET, path, None, ok).await;
    }
    let tables = mailing.server.people.database.contents().await;
    for (table_name, rows) in &tables {
        for made in &made_tokens {
            let holds = |text: &str| rows.iter().any(|row| row.contains(text));
            assert!(!holds(made.token.as_str()), "{table_name} holds a token");
            assert_eq!(
                holds(&made.token.hash()),
                table_name == "api_tokens",
                "the hash in {table_name}"
            );
        }
    }

    let [personal, own_of_team, of_team] = &made_tokens;
    for path in [
        format!("{TOKENS_PATH}/{}", personal.id),
        format!("{TOKENS_PATH}/{}", own_of_team.id),
        format!("{team_tokens_path}/{}", of_team.id),
    ] {
        let no_content = StatusCode::NO_CONTENT;
        owner_sends(&mailing, Method::DELETE, &path, None, no_content).await;
        let not_found = StatusCode::NOT_FOUND;
        owner_sends(&mailing, Method::DELETE, &path, None, not_found).await;
    }
    for path in [
        TOKENS_PATH.to_owned(),
        team_tokens_path.clone(),
        "/api/instance/audit".to_owned(),
        "/api/instance/audit/export?format=csv".to_owned(),
        format!("/api/teams/{team_id}/audit"),
        format!("/api/teams/{team_id}/audit/export?format=json"),
    ] {
        owner_sends(&mailing, Method::GET, &path, None, ok).await;
    }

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
    let bodies = mailing
        .server
        .bodies
        .lock()
        .expect("the bodies lock is not poisoned")
        .join("\n");
    assert!(
        bodies.contains("account_api_token_revoked") && bodies.contains("api_token_created"),
        "the logs of both places were read"
    );
    let mails = mailing.mails();
    assert_eq!(mails.len(), made_tokens.len());
    let mails: Vec<String> = mails
        .iter()
        .map(|mail| format!("{}\n{}", mail.content, mail.part("text/plain")))
        .collect();
    let mails = mails.join("\n");
    let tables = format!("{:?}", mailing.server.people.database.contents().await);
    for (place, text) in [
        ("a later answer", &bodies),
        ("a log line", &logs),
        ("a mail", &mails),
        ("a table after revoking", &tables),
    ] {
        for made in &made_tokens {
            let digits = &made.token.as_str()["dbts_pat_".len()..];
            assert!(!text.contains(digits), "{place} holds a token");
            assert!(!text.contains(&made.token.hash()), "{place} holds a hash");
        }
    }
}
