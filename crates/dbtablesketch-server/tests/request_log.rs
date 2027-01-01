//! What the router logs (SV-01.10 and SV-01.11): a line for each request and the cause of a failure, run
//! on the real router with a test state. The tests have a binary to themselves and run one after
//! another: a test beside them that logs without a subscriber can turn a line off for the whole
//! process.

mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::response::Response;
use axum::routing::get;
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::error::{AppError, INTERNAL_ERROR_MESSAGE};
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use dbtablesketch_server::{build_router, with_common_layers};
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;
use tracing_subscriber::fmt::MakeWriter;

/// The cause of the test handler's failure, which must reach the log and never the body.
const FAILURE_CAUSE: &str = "the test port lost its connection";

/// Held by each test from its first line to its last.
static ONE_TEST_AT_A_TIME: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// Log output the test owns: every write lands in one shared buffer.
#[derive(Clone, Default)]
struct CapturedLogs {
    bytes: Arc<Mutex<Vec<u8>>>,
}

impl CapturedLogs {
    fn text(&self) -> String {
        let bytes = self.bytes.lock().expect("the log buffer is not poisoned");
        String::from_utf8(bytes.clone()).expect("the log is Unicode")
    }

    fn request_lines(&self) -> Vec<String> {
        self.text()
            .lines()
            .filter(|line| line.contains(REQUEST_LOG_TARGET))
            .map(str::to_owned)
            .collect()
    }
}

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.bytes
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

async fn failing_handler() -> Result<String, AppError> {
    Err(AppError::internal(io::Error::other(FAILURE_CAUSE)))
}

async fn send_get(router: Router, path: &str) -> Response {
    let request = Request::get(path)
        .body(Body::empty())
        .expect("the request is valid");
    router.oneshot(request).await.expect("the router answers")
}

async fn json_body(response: Response) -> Value {
    let bytes = response
        .into_body()
        .collect()
        .await
        .expect("the body is read")
        .to_bytes();
    serde_json::from_slice(&bytes).expect("the body is JSON")
}

// AC: SV-01.11
#[tokio::test]
async fn an_unexpected_failure_answers_500_internal_and_logs_its_cause() {
    let _alone = ONE_TEST_AT_A_TIME.lock().await;
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Text, LogLevel::Info, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    let failing_route = Router::new().route("/api/test/failing", get(failing_handler));
    let response = send_get(with_common_layers(failing_route), "/api/test/failing").await;
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    let body = json_body(response).await;
    assert_eq!(body["error"]["code"], "internal");
    assert_eq!(body["error"]["message"], INTERNAL_ERROR_MESSAGE);
    assert!(
        !body.to_string().contains(FAILURE_CAUSE),
        "the cause stays out of the body: {body}"
    );
    let logs = captured_logs.text();
    assert!(
        logs.lines()
            .any(|line| line.contains("ERROR") && line.contains(FAILURE_CAUSE)),
        "the log holds the cause: {logs}"
    );
}

// AC: SV-01.10
#[tokio::test]
async fn each_request_logs_one_text_line_without_the_query_string() {
    let _alone = ONE_TEST_AT_A_TIME.lock().await;
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Text, LogLevel::Info, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    send_get(
        build_router(common::fixture_state()),
        "/api/nothing?token=secret",
    )
    .await;

    let request_lines = captured_logs.request_lines();
    assert_eq!(request_lines.len(), 1, "{}", captured_logs.text());
    let line = &request_lines[0];
    for expected in [
        "INFO",
        "method=GET",
        "path=/api/nothing",
        "status=404",
        "duration_ms=",
    ] {
        assert!(line.contains(expected), "`{expected}` in {line}");
    }
    assert!(!line.contains("secret"), "no query string in {line}");
    assert!(
        !captured_logs.text().contains("secret"),
        "no query string anywhere in the log"
    );
}

// AC: SV-01.10
#[tokio::test]
async fn the_json_format_logs_one_object_per_line() {
    let _alone = ONE_TEST_AT_A_TIME.lock().await;
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Json, LogLevel::Info, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    send_get(
        build_router(common::fixture_state()),
        "/api/nothing?token=secret",
    )
    .await;

    let log_text = captured_logs.text();
    let events: Vec<Value> = log_text
        .lines()
        .map(|line| serde_json::from_str(line).expect("every line is one JSON object"))
        .collect();
    let request_events: Vec<&Value> = events
        .iter()
        .filter(|event| event["target"] == REQUEST_LOG_TARGET)
        .collect();
    assert_eq!(request_events.len(), 1, "{log_text}");
    let request_event = request_events[0];
    assert_eq!(request_event["level"], "INFO");
    assert_eq!(request_event["method"], "GET");
    assert_eq!(request_event["path"], "/api/nothing");
    assert_eq!(request_event["status"], 404);
    assert!(
        request_event["duration_ms"].is_number(),
        "duration_ms is a number: {request_event}"
    );
    assert!(!log_text.contains("secret"), "no query string: {log_text}");
}

// AC: SV-01.10
#[tokio::test]
async fn the_warn_level_logs_no_request_line() {
    let _alone = ONE_TEST_AT_A_TIME.lock().await;
    let captured_logs = CapturedLogs::default();
    let subscriber = log_subscriber(LogFormat::Text, LogLevel::Warn, captured_logs.clone());
    let _guard = tracing::subscriber::set_default(subscriber);

    send_get(build_router(common::fixture_state()), "/api/nothing").await;

    assert!(
        captured_logs.request_lines().is_empty(),
        "{}",
        captured_logs.text()
    );
}
