//! Share ids, snapshot ids and the tokens of private embeds stay out of the log (decisions D21, D22
//! and D24): whoever has one can read the diagram. So do the tokens that turn somebody's mails off
//! (AC-06.6). No line names the client address of a request that made or opened a snapshot. The one test
//! has a binary to itself, since a test beside it that logs without a subscriber can turn the
//! request line off for the whole process.

mod common;

use std::io::{self, Write};
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::header::{CONTENT_TYPE, COOKIE};
use axum::http::{Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::notifications::diagram_shared::DIAGRAM_SHARED;
use dbtablesketch_server::features::notifications::unsubscribe_token::Unsubscription;
use dbtablesketch_server::logging::log_subscriber;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;
use tracing_subscriber::fmt::MakeWriter;

use common::embed_requests::embedded_diagram_request;
use common::sharing_server::{LIBRARY_DOCUMENT, answer_of};
use common::{
    FixedClock, SignedInSessionRepository, fixture_assets, fixture_session_cookie, test_database,
};

/// Log output the test owns: every write lands in one shared buffer.
#[derive(Clone, Default)]
struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl CapturedLogs {
    fn text(&self) -> String {
        let bytes = self.0.lock().expect("the log buffer is not poisoned");
        String::from_utf8(bytes.clone()).expect("the log is Unicode")
    }
}

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0
            .lock()
            .expect("the log buffer is not poisoned")
            .extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl<'writer> MakeWriter<'writer> for CapturedLogs {
    type Writer = CapturedLogs;

    fn make_writer(&'writer self) -> Self::Writer {
        self.clone()
    }
}

/// The address every request comes from.
const CLIENT_ADDRESS: &str = "192.0.2.10";

/// Sends a request as the signed-in fixture user.
async fn send(state: &AppState, method: Method, path: &str, body: &'static str) -> Response {
    let request = Request::builder()
        .method(method)
        .uri(path)
        .header(COOKIE, fixture_session_cookie())
        .header(CONTENT_TYPE, "application/json")
        .extension(ConnectInfo(SocketAddr::new(
            CLIENT_ADDRESS.parse().expect("the address is valid"),
            51_000,
        )))
        .body(Body::from(body))
        .expect("the request is valid");
    build_router(state.clone())
        .oneshot(request)
        .await
        .expect("the router always answers")
}

/// The id under `key` that a visibility, share link or snapshot request answered.
async fn id_of(response: Response, key: &str) -> String {
    assert!(response.status().is_success());
    let body = response
        .into_body()
        .collect()
        .await
        .expect("the body is readable")
        .to_bytes();
    let answer: Value = serde_json::from_slice(&body).expect("the body is JSON");
    answer[key]
        .as_str()
        .expect("the answer has the id")
        .to_owned()
}

// AC: SH-01.2
// AC: PG-07.3
// AC: SH-05.4
// AC: AC-06.6
#[tokio::test]
async fn no_log_line_holds_a_share_id_a_snapshot_id_or_a_token() {
    let database = test_database("share-id-log").await;
    database
        .execute(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES ('fixture-user', 'Fixture Admin', 'admin@example.com', 'not-a-hash', 'admin', \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
            &[],
        )
        .await;
    database
        .execute(
            "INSERT INTO diagrams (id, owner_user_id, revision, name, description, \
             dialect, table_count, created_at, updated_at) \
             VALUES ('diagram', 'fixture-user', 1, 'Shop', '', 'postgresql', 0, \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
            &[],
        )
        .await;
    database
        .execute(
            "INSERT INTO diagram_documents (diagram_id, revision, document) \
             VALUES ('diagram', 1, '{}')",
            &[],
        )
        .await;
    let session_hash = session_token_hash(
        fixture_session_cookie()
            .split_once('=')
            .expect("the cookie has a value")
            .1,
    );
    database
        .execute(
            "INSERT INTO sessions (token_hash, user_id, created_at, last_used_at, expires_at) \
             VALUES (?, 'fixture-user', '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z', \
             '2099-01-01T00:00:00Z')",
            &[&session_hash],
        )
        .await;
    let state = AppState {
        assets: fixture_assets(),
        clock: Arc::new(FixedClock::default()),
        sessions: Arc::new(SignedInSessionRepository),
        ..database.state()
    };
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Text, LogLevel::Trace, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    let made_public = send(
        &state,
        Method::PUT,
        "/api/diagrams/diagram/visibility",
        r#"{"visibility":"public"}"#,
    )
    .await;
    let first_share_id = id_of(made_public, "share_id").await;
    let new_link = send(&state, Method::POST, "/api/diagrams/diagram/share-link", "").await;
    let new_share_id = id_of(new_link, "share_id").await;
    let shared = send(
        &state,
        Method::GET,
        &format!("/api/shared/{new_share_id}"),
        "",
    )
    .await;
    assert_eq!(shared.status(), StatusCode::OK);
    let snapshot = send(&state, Method::POST, "/api/snapshots", LIBRARY_DOCUMENT).await;
    let snapshot_id = id_of(snapshot, "snapshot_id").await;
    for path in [
        format!("/api/shared/{first_share_id}"),
        format!("/api/shared/{new_share_id}/unknown"),
        format!("/s/{new_share_id}"),
        format!("/s/{new_share_id}/docs"),
        format!("/embed/{new_share_id}"),
        format!("/api/snapshots/{snapshot_id}"),
        format!("/snapshot/{snapshot_id}"),
    ] {
        send(&state, Method::GET, &path, "").await;
    }

    let embed_tokens_path = "/api/diagrams/diagram/embed-tokens";
    let issued = send(&state, Method::POST, embed_tokens_path, "").await;
    let embed_token = id_of(issued, "token").await;
    for (diagram_id, status) in [
        ("diagram", StatusCode::OK),
        ("another", StatusCode::NOT_FOUND),
    ] {
        let request = embedded_diagram_request(diagram_id, Some(&embed_token));
        let answer = answer_of(state.clone(), request).await;
        assert_eq!(answer.status, status);
    }

    let unsubscribe_token = Unsubscription {
        user_id: "fixture-user".to_owned(),
        kind: &DIAGRAM_SHARED,
    }
    .token(&state.instance_key);
    let one_click_path = format!("/api/unsubscribe/{unsubscribe_token}");
    let unsubscribed = send(&state, Method::POST, &one_click_path, "").await;
    assert_eq!(unsubscribed.status(), StatusCode::OK);
    let page = send(&state, Method::GET, &one_click_path, "").await;
    assert_eq!(page.status(), StatusCode::SEE_OTHER);

    let log_text = captured_logs.text();
    let embed_token_hash = session_token_hash(&embed_token);
    for secret in [
        &embed_token,
        &embed_token_hash,
        &session_hash,
        &unsubscribe_token,
    ] {
        assert!(!log_text.contains(secret), "a log line has a token");
    }
    for id in [&first_share_id, &new_share_id, &snapshot_id] {
        assert!(!log_text.contains(id), "a log line has an id");
    }
    assert!(
        !log_text.contains(CLIENT_ADDRESS),
        "a log line has the client address"
    );
    for logged_path in [
        "path=/api/diagrams/diagram/visibility ",
        "path=/api/shared/*** ",
        "path=/api/shared/***/unknown ",
        "path=/s/*** ",
        "path=/s/***/docs ",
        "path=/embed/*** ",
        "path=/api/snapshots ",
        "path=/api/snapshots/*** ",
        "path=/snapshot/*** ",
        "path=/api/diagrams/diagram/embed-tokens ",
        "path=/api/unsubscribe/*** ",
        "path=/api/embedded-diagrams/diagram ",
    ] {
        assert!(log_text.contains(logged_path), "`{logged_path}` is logged");
    }
}
