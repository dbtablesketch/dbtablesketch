//! Requests to `/mcp` that are wrong (MC-01.4), over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). Each has a token that works. The calls name
//! a tool that does not exist, which the server's own code answers with `-32602`: any other answer comes
//! from before a tool is looked for. What is wrong with the revision alone is in `mcp_revisions.rs`.

mod common;

use axum::body::Body;
use axum::http::header::{ACCEPT, ALLOW, CONTENT_TYPE};
use axum::http::{HeaderName, HeaderValue, Method, Request, StatusCode};
use serde_json::{Value, json};

use common::mcp_requests::{
    NEWEST_REVISION, REQUEST_ID, REVISIONS_WITH_INITIALIZE, SPOKEN_REVISIONS, assert_mcp_answer,
    assert_mcp_error, assert_without_session, initialize_message, mcp_message, mcp_request,
};
use common::sharing_server::{Answer, SharingServer};
use common::v1_requests::make_api_token;

const HEADER_MISMATCH: i64 = -32020;
const PARSE_ERROR: i64 = -32700;
const INVALID_REQUEST: i64 = -32600;
const METHOD_NOT_FOUND: i64 = -32601;
const INVALID_PARAMETERS: i64 = -32602;

const REVISION_HEADER: HeaderName = HeaderName::from_static("mcp-protocol-version");
const METHOD_HEADER: HeaderName = HeaderName::from_static("mcp-method");
const NAME_HEADER: HeaderName = HeaderName::from_static("mcp-name");

/// Bytes a header may hold, and that are no text.
const NO_TEXT: &[u8] = b"\xff\xfe";

async fn server_with_token(test_name: &str) -> (SharingServer, String) {
    let server = SharingServer::start(test_name).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    (server, made.token)
}

/// A call of a tool that does not exist, right in everything else.
fn call_message(revision: &str) -> Value {
    let call = json!({ "name": "no_such_tool", "arguments": {} });
    mcp_message(revision, "tools/call", call)
}

fn call_request(revision: &str, token: &str) -> Request<Body> {
    mcp_request(Some(revision), &call_message(revision), Some(token))
}

/// The request with this header in place of its own, or without it for `None`.
fn with_header(
    mut request: Request<Body>,
    name: &HeaderName,
    value: Option<&[u8]>,
) -> Request<Body> {
    request.headers_mut().remove(name);
    if let Some(value) = value {
        let value = HeaderValue::from_bytes(value).expect("the value is a header");
        request.headers_mut().insert(name, value);
    }
    request
}

/// The request with its own header once more.
fn with_header_twice(mut request: Request<Body>, name: &HeaderName) -> Request<Body> {
    let value = request.headers()[name].clone();
    request.headers_mut().append(name, value);
    request
}

fn with_body(mut request: Request<Body>, body: &str) -> Request<Body> {
    *request.body_mut() = Body::from(body.to_owned());
    request
}

/// Checks an error without an id, since none could be read.
fn assert_error_without_id(answer: &Answer, code: i64, case: &str) {
    assert_without_session(answer, case);
    assert_eq!(answer.status, StatusCode::BAD_REQUEST, "{case}");
    assert_eq!(
        answer.header(CONTENT_TYPE),
        Some("application/json"),
        "{case}"
    );
    let refusal = answer.json();
    assert_eq!(refusal["error"]["code"], code, "{case}");
    assert_eq!(refusal.get("id"), None, "{case}");
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_headers_that_do_not_fit_the_body_are_refused() {
    let (server, token) = server_with_token("mcp-wrong-headers").await;
    let right = || call_request(NEWEST_REVISION, &token);
    let changed = |name: &HeaderName, value: Option<&[u8]>| with_header(right(), name, value);
    let older = REVISIONS_WITH_INITIALIZE[0].as_bytes();
    for (case, request) in [
        (
            "another method",
            changed(&METHOD_HEADER, Some(b"tools/list")),
        ),
        (
            "a method in capitals",
            changed(&METHOD_HEADER, Some(b"TOOLS/CALL")),
        ),
        ("no method", changed(&METHOD_HEADER, None)),
        ("an empty method", changed(&METHOD_HEADER, Some(b""))),
        (
            "a method that is no text",
            changed(&METHOD_HEADER, Some(NO_TEXT)),
        ),
        ("two methods", with_header_twice(right(), &METHOD_HEADER)),
        ("another name", changed(&NAME_HEADER, Some(b"get_schema"))),
        ("no name", changed(&NAME_HEADER, None)),
        (
            "a name that is no text",
            changed(&NAME_HEADER, Some(NO_TEXT)),
        ),
        (
            "a name in broken Base64",
            changed(&NAME_HEADER, Some(b"=?base64?*?=")),
        ),
        ("two names", with_header_twice(right(), &NAME_HEADER)),
        ("another revision", changed(&REVISION_HEADER, Some(older))),
        ("no revision", changed(&REVISION_HEADER, None)),
        (
            "a revision that is no text",
            changed(&REVISION_HEADER, Some(NO_TEXT)),
        ),
        (
            "two revisions",
            with_header_twice(right(), &REVISION_HEADER),
        ),
    ] {
        let answer = server.send_request(request).await;
        assert_mcp_error(&answer, StatusCode::BAD_REQUEST, HEADER_MISMATCH, case);
    }

    // The right request reaches the server's own code, also with its name in Base64.
    let name_in_base64 = changed(&NAME_HEADER, Some(b"=?base64?bm9fc3VjaF90b29s?="));
    for (case, request) in [("plain", right()), ("in Base64", name_in_base64)] {
        let answer = server.send_request(request).await;
        assert_mcp_error(&answer, StatusCode::OK, INVALID_PARAMETERS, case);
    }
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_an_older_revision_has_one_header_that_can_be_wrong() {
    let (server, token) = server_with_token("mcp-wrong-older-headers").await;
    for revision in REVISIONS_WITH_INITIALIZE {
        let right = || call_request(revision, &token);
        for (case, request) in [
            ("none", with_header(right(), &REVISION_HEADER, None)),
            (
                "no text",
                with_header(right(), &REVISION_HEADER, Some(NO_TEXT)),
            ),
            ("two", with_header_twice(right(), &REVISION_HEADER)),
        ] {
            let case = format!("{revision}: {case}");
            let answer = server.send_request(request).await;
            assert_mcp_error(&answer, StatusCode::BAD_REQUEST, HEADER_MISMATCH, &case);
        }

        // These revisions do not know the other two headers.
        let request = with_header(right(), &METHOD_HEADER, Some(b"tools/list"));
        let request = with_header(request, &NAME_HEADER, Some(b"get_schema"));
        let answer = server.send_request(request).await;
        assert_mcp_error(&answer, StatusCode::OK, INVALID_PARAMETERS, revision);
    }
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_initialize_is_refused_when_its_header_names_something_else() {
    let (server, token) = server_with_token("mcp-wrong-initialize").await;
    for (revision, other) in [
        (SPOKEN_REVISIONS[1], SPOKEN_REVISIONS[2]),
        (SPOKEN_REVISIONS[2], SPOKEN_REVISIONS[1]),
        (SPOKEN_REVISIONS[1], NEWEST_REVISION),
        (SPOKEN_REVISIONS[1], "2099-01-01"),
    ] {
        let message = initialize_message(revision);
        let right = || mcp_request(Some(revision), &message, Some(&token));
        for (case, request) in [
            (
                other,
                with_header(right(), &REVISION_HEADER, Some(other.as_bytes())),
            ),
            (
                "no text",
                with_header(right(), &REVISION_HEADER, Some(NO_TEXT)),
            ),
            ("two", with_header_twice(right(), &REVISION_HEADER)),
        ] {
            let case = format!("{revision}, header: {case}");
            let answer = server.send_request(request).await;
            assert_mcp_error(&answer, StatusCode::BAD_REQUEST, HEADER_MISMATCH, &case);
        }
    }
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_an_unknown_method_is_told_so_as_each_revision_does() {
    let (server, token) = server_with_token("mcp-unknown-methods").await;
    for revision in SPOKEN_REVISIONS {
        // In the older revisions a 404 says that a session has ended, and an answer to a request is 200.
        let status = if revision == NEWEST_REVISION {
            StatusCode::NOT_FOUND
        } else {
            StatusCode::OK
        };
        for method in ["no/such/method", "tools/delete", "TOOLS/LIST", ""] {
            let case = format!("{method:?} in {revision}");
            let message = mcp_message(revision, method, json!({}));
            let request = mcp_request(Some(revision), &message, Some(&token));
            let answer = server.send_request(request).await;
            assert_mcp_error(&answer, status, METHOD_NOT_FOUND, &case);
        }
    }

    // The newest revision has no `initialize`, whatever is sent with it.
    let opening = initialize_message(NEWEST_REVISION)["params"].clone();
    for parameters in [json!({}), opening] {
        let case = format!("initialize with {parameters} in the newest revision");
        let message = mcp_message(NEWEST_REVISION, "initialize", parameters);
        let request = mcp_request(Some(NEWEST_REVISION), &message, Some(&token));
        let answer = server.send_request(request).await;
        assert_mcp_error(&answer, StatusCode::NOT_FOUND, METHOD_NOT_FOUND, &case);
    }
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_a_known_method_with_wrong_parameters_is_not_an_unknown_one() {
    let (server, token) = server_with_token("mcp-wrong-parameters").await;
    for revision in SPOKEN_REVISIONS {
        for (method, parameters) in [
            ("tools/call", json!({ "arguments": {} })),
            (
                "tools/call",
                json!({ "name": "no_such_tool", "arguments": [1] }),
            ),
            (
                "tools/call",
                json!({ "name": "no_such_tool", "arguments": null }),
            ),
        ] {
            let case = format!("{method} with {parameters} in {revision}");
            let message = mcp_message(revision, method, parameters);
            let request = mcp_request(Some(revision), &message, Some(&token));
            let answer = server.send_request(request).await;
            assert_mcp_error(&answer, StatusCode::OK, INVALID_PARAMETERS, &case);
        }
    }

    let mut message = initialize_message(REVISIONS_WITH_INITIALIZE[0]);
    message["params"] = json!({});
    let answer = server
        .send_request(mcp_request(None, &message, Some(&token)))
        .await;
    assert_mcp_error(&answer, StatusCode::OK, INVALID_PARAMETERS, "initialize");
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_a_body_that_is_no_json_is_told_so() {
    let (server, token) = server_with_token("mcp-no-json").await;
    let whole = call_message(NEWEST_REVISION).to_string();
    let nested = format!("{}{}", "[".repeat(200), "]".repeat(200));
    let deep = whole.replace("\"arguments\":{}", &format!("\"arguments\":{nested}"));
    assert_ne!(deep, whole);
    for revision in SPOKEN_REVISIONS {
        for (case, body) in [
            ("nothing", ""),
            ("a cut message", &whole[..whole.len() - 1]),
            ("a message and more", &format!("{whole}}}")),
            ("words", "customer_secret_column"),
            ("a form", "method=tools/call"),
            ("a message nested too deep", &deep),
        ] {
            let case = format!("{case} in {revision}");
            let request = with_body(call_request(revision, &token), body);
            let answer = server.send_request(request).await;
            assert_error_without_id(&answer, PARSE_ERROR, &case);
            let text = String::from_utf8_lossy(&answer.body);
            assert!(!text.contains("customer_secret"), "{case}");
        }
    }
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_json_that_is_no_message_is_told_so() {
    let (server, token) = server_with_token("mcp-no-message").await;
    for revision in SPOKEN_REVISIONS {
        let changed = |field: &str, value: Value| {
            let mut message = call_message(revision);
            message[field] = value;
            message
        };
        for (case, message, has_id) in [
            ("null", json!(null), false),
            ("a number", json!(7), false),
            ("an empty object", json!({}), false),
            ("a list of messages", json!([call_message(revision)]), false),
            ("an id that is null", changed("id", json!(null)), false),
            ("an id that is a list", changed("id", json!([7])), false),
            ("another JSON-RPC", changed("jsonrpc", json!("1.0")), true),
            (
                "a method that is a number",
                changed("method", json!(5)),
                true,
            ),
            ("a result too", changed("result", json!({})), true),
        ] {
            let case = format!("{case} in {revision}");
            let request = with_body(call_request(revision, &token), &message.to_string());
            let answer = server.send_request(request).await;
            if has_id {
                assert_mcp_error(&answer, StatusCode::BAD_REQUEST, INVALID_REQUEST, &case);
            } else {
                assert_error_without_id(&answer, INVALID_REQUEST, &case);
            }
        }
    }
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_only_post_is_answered() {
    let (server, token) = server_with_token("mcp-other-methods").await;
    for revision in SPOKEN_REVISIONS {
        for method in [Method::GET, Method::DELETE, Method::PUT] {
            for accept in ["application/json, text/event-stream", "text/html"] {
                let case = format!("{method} in {revision}, accepting {accept}");
                let mut request = call_request(revision, &token);
                *request.method_mut() = method.clone();
                let request = with_header(request, &ACCEPT, Some(accept.as_bytes()));
                let answer = server.send_request(request).await;
                assert_without_session(&answer, &case);
                assert_eq!(answer.status, StatusCode::METHOD_NOT_ALLOWED, "{case}");
                assert_eq!(answer.header(ALLOW), Some("POST"), "{case}");
                assert_no_page(&answer, &case);
            }
        }
    }
}

// AC: MC-01.4
#[tokio::test]
async fn mc_01_4_another_form_of_body_or_answer_is_refused() {
    let (server, token) = server_with_token("mcp-other-forms").await;
    for revision in SPOKEN_REVISIONS {
        for (name, value, status) in [
            (ACCEPT, Some("text/html"), StatusCode::NOT_ACCEPTABLE),
            (ACCEPT, Some("application/json"), StatusCode::NOT_ACCEPTABLE),
            (ACCEPT, None, StatusCode::NOT_ACCEPTABLE),
            (
                CONTENT_TYPE,
                Some("text/plain"),
                StatusCode::UNSUPPORTED_MEDIA_TYPE,
            ),
            (CONTENT_TYPE, None, StatusCode::UNSUPPORTED_MEDIA_TYPE),
        ] {
            let case = format!("{name}: {value:?} in {revision}");
            let request = with_header(
                call_request(revision, &token),
                &name,
                value.map(str::as_bytes),
            );
            let answer = server.send_request(request).await;
            assert_without_session(&answer, &case);
            assert_eq!(answer.status, status, "{case}");
            assert_no_page(&answer, &case);
        }
        let with_charset = with_header(
            call_request(revision, &token),
            &CONTENT_TYPE,
            Some(b"application/json; charset=utf-8"),
        );
        let answer = server.send_request(with_charset).await;
        assert_mcp_answer(&answer, revision);
        assert_eq!(answer.json()["id"], REQUEST_ID, "{revision}");
    }
}

/// Whoever asks `/mcp` for a page gets none.
fn assert_no_page(answer: &Answer, case: &str) {
    let content_type = answer.header(CONTENT_TYPE).unwrap_or_default();
    assert!(!content_type.contains("html"), "{case}");
    let body = String::from_utf8_lossy(&answer.body).to_lowercase();
    assert!(
        !body.contains("<html") && !body.contains("<!doctype"),
        "{case}"
    );
}
