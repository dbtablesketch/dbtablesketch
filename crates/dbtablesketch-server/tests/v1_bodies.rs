//! Bodies `/v1` cannot use (AP-09.3), sent to a real route over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with every log line at `trace`
//! captured from every thread, the import's own included.

mod common;

use axum::http::header::CONTENT_TYPE;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::api::idempotency::IDEMPOTENCY_KEY_HEADER;
use dbtablesketch_server::logging::log_subscriber;

use common::captured_logs::CapturedLogs;
use common::sharing_server::{LIBRARY_ID, SharingServer, answer_of};
use common::v1_proposals::proposals_path;
use common::v1_requests::{assert_v1_answer, make_api_token, v1_request, v1_request_with_body};

const CREATE_PATH: &str = "/v1/diagrams";

/// A word of each body that no answer and no log line may have.
const SENT_WORD: &str = "marmalade";

// AC: AP-09.3
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ap_09_3_no_answer_and_no_log_line_quotes_a_body_that_is_refused() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let server = SharingServer::start("v1-bodies").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_diagrams = "SELECT COUNT(*) FROM diagrams";
    let count_before = server.database.count(count_diagrams, &[]).await;

    let json_type = Some("application/json");
    let bad_request = (StatusCode::BAD_REQUEST, "invalid_json");
    let unsupported = (StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_media_type");
    let invalid_fields = (StatusCode::UNPROCESSABLE_ENTITY, "invalid_fields");
    let invalid_schema = (StatusCode::UNPROCESSABLE_ENTITY, "invalid_schema");
    let invalid_document = (StatusCode::UNPROCESSABLE_ENTITY, "invalid_document");
    let good_body = format!(r#"{{"ddl": "CREATE TABLE {SENT_WORD} (id int);"}}"#);
    for (content_type, body, (status, code)) in [
        (json_type, String::new(), bad_request),
        (json_type, SENT_WORD.to_owned(), bad_request),
        (json_type, format!(r#"{{"ddl": "{SENT_WORD}""#), bad_request),
        (json_type, format!(r#"["{SENT_WORD}"]"#), bad_request),
        (None, good_body.clone(), unsupported),
        (Some("application/sql"), good_body.clone(), unsupported),
        (
            json_type,
            format!(r#"{{"ddl": "CREATE TABLE a (id int);", "color": "{SENT_WORD}"}}"#),
            invalid_fields,
        ),
        (
            json_type,
            format!(r#"{{"ddl": "CREATE TABLE a (id int);", "dialect": "{SENT_WORD}"}}"#),
            invalid_fields,
        ),
        (
            json_type,
            format!(r#"{{"ddl": {{"{SENT_WORD}": 1}}}}"#),
            invalid_fields,
        ),
        (
            json_type,
            format!(r#"{{"dbml": "Table {SENT_WORD} {{ {SENT_WORD}"}}"#),
            invalid_schema,
        ),
        (
            json_type,
            format!(r#"{{"ddl": "CREATE TABLE {SENT_WORD} ({SENT_WORD}"}}"#),
            invalid_schema,
        ),
        (
            json_type,
            format!(r#"{{"document": {{"format": "dbtablesketch", "id": "{SENT_WORD}"}}}}"#),
            invalid_document,
        ),
        (
            json_type,
            format!(r#"{{"patch": {{"version": "{SENT_WORD}", "ops": []}}, "dialect": "mysql"}}"#),
            invalid_fields,
        ),
        (
            json_type,
            format!(
                r#"{{"patch": {{"ops": [{{"op": "table.delete", "id": "{SENT_WORD}"}}]}}, "dialect": "mysql"}}"#
            ),
            invalid_schema,
        ),
        (
            json_type,
            format!(r#"{{"patch": {{"ops": [{{"op": "{SENT_WORD}"}}]}}, "dialect": "mysql"}}"#),
            invalid_schema,
        ),
    ] {
        let mut request =
            v1_request_with_body(Method::POST, CREATE_PATH, Some(&made.token), body.clone());
        request.headers_mut().remove(CONTENT_TYPE);
        if let Some(content_type) = content_type {
            let content_type = content_type.parse().expect("the type is a header");
            request.headers_mut().insert(CONTENT_TYPE, content_type);
        }
        // A key is not quoted either. Each refusal frees it for the next body.
        let key = SENT_WORD.parse().expect("the key is a header");
        request.headers_mut().insert(IDEMPOTENCY_KEY_HEADER, key);
        let answer = server.send_request(request).await;
        assert_v1_answer(&answer, &body);
        assert_eq!(answer.status, status, "{body}");
        assert_eq!(answer.error_code(), code, "{body}");
        let answered = String::from_utf8_lossy(&answer.body);
        assert!(!answered.contains(SENT_WORD), "{body}: {answered}");
        assert!(!answered.contains(&made.token), "the answer has the token");
        if body.contains("color") {
            let fields = &answer.json()["error"]["fields"];
            assert_eq!(fields["color"]["code"], "unknown_field");
        }
    }

    // A proposal may be answered in words that name what it holds (PR-01.2), but no log line has any of it.
    let good_operation = format!(
        r#"{{"op": "column.add", "table_id": "authors", "column": {{"id": "{SENT_WORD}", "name": "{SENT_WORD}"}}}}"#
    );
    let bad_operation = format!(r#"{{"op": "table.delete", "id": "{SENT_WORD}"}}"#);
    for (operation, status) in [
        (good_operation, StatusCode::CREATED),
        (bad_operation, StatusCode::UNPROCESSABLE_ENTITY),
    ] {
        let body = format!(
            r#"{{"title": "{SENT_WORD}", "message": "{SENT_WORD}", "patch": {{"ops": [{operation}]}}}}"#
        );
        let path = proposals_path(LIBRARY_ID);
        let request = v1_request_with_body(Method::POST, &path, Some(&made.token), body);
        let answer = server.send_request(request).await;
        assert_v1_answer(&answer, &operation);
        assert_eq!(answer.status, status, "{operation}");
    }

    // A key that breaks its rule.
    let mut request = v1_request_with_body(
        Method::POST,
        CREATE_PATH,
        Some(&made.token),
        good_body.clone(),
    );
    let key = format!("{SENT_WORD} {SENT_WORD}");
    let key = key.parse().expect("the key is a header");
    request.headers_mut().insert(IDEMPOTENCY_KEY_HEADER, key);
    let answer = server.send_request(request).await;
    assert_v1_answer(&answer, "a wrong key");
    assert_eq!(answer.error_code(), "invalid_fields");
    assert!(!String::from_utf8_lossy(&answer.body).contains(SENT_WORD));

    // Over the server's limit, which is read before anything of the body.
    let request = v1_request_with_body(Method::POST, CREATE_PATH, Some(&made.token), good_body);
    let small_state = server.state().with_max_diagram_bytes(20);
    let answer = answer_of(small_state, request).await;
    assert_v1_answer(&answer, "a body over the limit");
    assert_eq!(answer.status, StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(answer.error_code(), "diagram_too_large");
    assert!(!String::from_utf8_lossy(&answer.body).contains(SENT_WORD));

    // Without any body there is no type either.
    let request = v1_request(Method::POST, CREATE_PATH, Some(&made.token));
    let answer = server.send_request(request).await;
    assert_v1_answer(&answer, "no body");
    assert_eq!(answer.status, StatusCode::UNSUPPORTED_MEDIA_TYPE);

    server.settle_api_token_uses().await;
    let count_after = server.database.count(count_diagrams, &[]).await;
    assert_eq!(count_after, count_before, "a refusal stored a diagram");
    assert!(
        !captured_logs.lines_with("").is_empty(),
        "the log has lines"
    );
    let quoting_lines = captured_logs.lines_with(SENT_WORD);
    assert!(quoting_lines.is_empty(), "{quoting_lines:?}");
    assert!(
        captured_logs.lines_with(&made.token).is_empty(),
        "a log line has the token"
    );
}
