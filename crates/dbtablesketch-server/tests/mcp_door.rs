//! Who gets in at `/mcp` (MC-01.5, MC-01.6, MC-05.1): what `/v1` refuses is refused here with the same
//! answer, before anything of the body is read, over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). What ends a token is in
//! `api_tokens_ending.rs`, the admin's switch in `v1_closed.rs`. No assertion message prints a token.

mod common;

use axum::body::Body;
use axum::http::header::{
    ACCESS_CONTROL_REQUEST_METHOD, ALLOW, AUTHORIZATION, CONTENT_TYPE, COOKIE, HeaderName, ORIGIN,
    WWW_AUTHENTICATE,
};
use axum::http::{HeaderValue, Method, Request, StatusCode};
use serde_json::{Value, json};

use common::mcp_requests::{
    MCP_PATH, NEWEST_REVISION, SPOKEN_REVISIONS, assert_mcp_answer, assert_without_session,
    initialize_message, mcp_message, mcp_request, tool_list_request,
};
use common::sharing_server::{Answer, SharingServer, answer_of};
use common::test_database;
use common::v1_requests::{make_api_token, v1_get};

const ANOTHER_SITE: &str = "https://elsewhere.example.org";

const SEC_FETCH_SITE: HeaderName = HeaderName::from_static("sec-fetch-site");

/// A well-formed token nobody made.
fn unknown_token() -> String {
    format!("dbts_pat_{}", "0a".repeat(32))
}

fn with_header(mut request: Request<Body>, name: HeaderName, value: &str) -> Request<Body> {
    let value = HeaderValue::from_str(value).expect("the value is a header");
    request.headers_mut().insert(name, value);
    request
}

/// One message of each kind an agent's program sends, in every revision, with its revision.
fn messages() -> Vec<(&'static str, Value)> {
    // A call that is right, so that only the refusal keeps it from being answered.
    let arguments = json!({ "dialect": "mysql", "part": "types" });
    let call = json!({ "name": "get_dialect_rules", "arguments": arguments });
    let mut messages = Vec::new();
    for revision in SPOKEN_REVISIONS {
        messages.extend([
            (revision, initialize_message(revision)),
            (revision, mcp_message(revision, "tools/list", json!({}))),
            (revision, mcp_message(revision, "tools/call", call.clone())),
            (revision, mcp_message(revision, "no/such/method", json!({}))),
            (
                revision,
                json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }),
            ),
        ]);
    }
    let discovery = mcp_message(NEWEST_REVISION, "server/discover", json!({}));
    messages.push((NEWEST_REVISION, discovery));
    messages
}

/// Checks a refusal in front of the protocol: its status and code, in the form `/v1` answers.
fn assert_refusal(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_without_session(answer, case);
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(
        answer.header(CONTENT_TYPE),
        Some("application/json"),
        "{case}"
    );
    assert_eq!(answer.error_code(), code, "{case}");
}

/// Checks a 401 of `/mcp`: the one of `/v1`, which names no place to sign in (MC-05.2).
fn assert_same_401(answer: &Answer, of_v1: &Answer, case: &str) {
    assert_refusal(answer, StatusCode::UNAUTHORIZED, &of_v1.error_code(), case);
    assert!(answer.body == of_v1.body, "{case}: the body of /v1");
    let challenge = answer.header(WWW_AUTHENTICATE);
    assert_eq!(challenge, of_v1.header(WWW_AUTHENTICATE), "{case}");
    let challenge = challenge.expect("a 401 has a challenge");
    assert!(challenge.starts_with("Bearer"), "{case}");
    assert!(!challenge.contains("resource_metadata"), "{case}");
}

// AC: MC-05.1, MC-05.2
#[tokio::test]
async fn mc_05_1_no_message_gets_in_without_a_working_token() {
    let server = SharingServer::start("mcp-door").await;
    let owner_token = server.owner_token.clone();
    let working = make_api_token(&server, &owner_token, None, "read_write").await;
    let expired = make_api_token(&server, &owner_token, None, "read_write").await;
    let revoked = make_api_token(&server, &owner_token, None, "read_write").await;
    server
        .database
        .execute(
            "UPDATE api_tokens SET expires_at = '2026-12-13T09:30:00Z' WHERE id = ?",
            &[&expired.id],
        )
        .await;
    let revoked_path = format!("/api/account/tokens/{}", revoked.id);
    let answer = server
        .send(Method::DELETE, &revoked_path, None, Some(&owner_token))
        .await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    let contents_before = server.database.contents().await;

    let missing = v1_get(&server, "/v1/diagrams", None).await;
    assert_eq!(missing.header(WWW_AUTHENTICATE), Some("Bearer"));
    let invalid = v1_get(&server, "/v1/diagrams", Some(&unknown_token())).await;
    assert_eq!(invalid.error_code(), "invalid_token");

    let cut_token = &working.token[..working.token.len() - 1];
    let session_cookie = format!("dbtablesketch_session={owner_token}");
    for (revision, message) in messages() {
        let request = |token: Option<&str>| mcp_request(Some(revision), &message, token);
        let mut in_the_address = request(None);
        *in_the_address.uri_mut() = format!("{MCP_PATH}?access_token={}", working.token)
            .parse()
            .expect("the address is valid");
        let basic = format!("Basic {}", working.token);
        for (case, request) in [
            ("nothing", request(None)),
            ("a token in the address", in_the_address),
            (
                "a session",
                with_header(request(None), COOKIE, &session_cookie),
            ),
            (
                "another scheme",
                with_header(request(None), AUTHORIZATION, &basic),
            ),
            (
                "no scheme",
                with_header(request(None), AUTHORIZATION, &working.token),
            ),
            ("an empty token", request(Some(""))),
        ] {
            let case = format!("{} in {revision} with {case}", message["method"]);
            let answer = server.send_request(request).await;
            assert_same_401(&answer, &missing, &case);
        }
        for (case, token) in [
            ("an unknown", unknown_token().as_str()),
            ("a malformed", "dbts_pat_0a"),
            ("a cut", cut_token),
            ("an expired", &expired.token),
            ("a revoked", &revoked.token),
            ("a session's", &owner_token),
        ] {
            let case = format!("{} in {revision} with {case} token", message["method"]);
            let answer = server.send_request(request(Some(token))).await;
            assert_same_401(&answer, &invalid, &case);
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "a refusal changed the database"
    );

    for scope in ["read", "read_write"] {
        let made = make_api_token(&server, &owner_token, None, scope).await;
        let request = tool_list_request(Some(&made.token));
        let answer = server.send_request(request).await;
        assert_mcp_answer(&answer, scope);
        assert_eq!(answer.status, StatusCode::OK, "{scope}");
    }
}

// AC: MC-05.1
#[tokio::test]
async fn mc_05_1_every_method_of_http_asks_for_the_token_first() {
    let server = SharingServer::start("mcp-door-methods").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let missing = v1_get(&server, "/v1/diagrams", None).await;
    for method in [
        Method::GET,
        Method::DELETE,
        Method::PUT,
        Method::PATCH,
        Method::OPTIONS,
    ] {
        for path in ["/mcp", "/mcp/"] {
            let case = format!("{method} {path}");
            let request = |token: Option<&str>| {
                let mut request = tool_list_request(token);
                *request.method_mut() = method.clone();
                *request.uri_mut() = path.parse().expect("the path is valid");
                request
            };
            let refused = server.send_request(request(None)).await;
            assert_same_401(&refused, &missing, &case);

            let answer = server.send_request(request(Some(&made.token))).await;
            assert_without_session(&answer, &case);
            assert_eq!(answer.status, StatusCode::METHOD_NOT_ALLOWED, "{case}");
            assert_eq!(answer.header(ALLOW), Some("POST"), "{case}");
        }
    }
}

// AC: MC-05.1, MC-01.5
#[tokio::test]
async fn mc_05_1_a_refusal_reads_nothing_of_the_body() {
    let server = SharingServer::start("mcp-door-bodies").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for (case, body) in [
        ("no JSON", "{".to_owned()),
        ("nothing", String::new()),
        ("a body above the limit", " ".repeat(65)),
    ] {
        let request = |token: Option<&str>| {
            let mut request = tool_list_request(token);
            *request.body_mut() = Body::from(body.clone());
            request
        };
        let state = || server.state().with_max_diagram_bytes(64);
        let answer = answer_of(state(), request(None)).await;
        assert_refusal(&answer, StatusCode::UNAUTHORIZED, "unauthenticated", case);

        let from_elsewhere = with_header(request(Some(&made.token)), ORIGIN, ANOTHER_SITE);
        let answer = answer_of(state(), from_elsewhere).await;
        assert_refusal(&answer, StatusCode::FORBIDDEN, "cross_origin", case);
    }
}

// AC: MC-01.5
#[tokio::test]
async fn mc_01_5_a_page_of_another_site_gets_nothing_with_a_working_token_either() {
    let server = SharingServer::start("mcp-origin").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let contents_before = server.database.contents().await;
    for token in [Some(made.token.as_str()), Some("dbts_pat_wrong"), None] {
        for method in [Method::POST, Method::DELETE, Method::PUT, Method::PATCH] {
            for (name, value) in [
                (ORIGIN, ANOTHER_SITE),
                (ORIGIN, "null"),
                (ORIGIN, "http://localhost:3000"),
                (SEC_FETCH_SITE, "cross-site"),
            ] {
                let case = format!("{method}, {name}: {value}");
                let mut request = tool_list_request(token);
                *request.method_mut() = method.clone();
                let answer = server.send_request(with_header(request, name, value)).await;
                assert_refusal(&answer, StatusCode::FORBIDDEN, "cross_origin", &case);
                assert_eq!(answer.header(WWW_AUTHENTICATE), None, "{case}");
            }
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "a refusal changed the database, the last use of a token included"
    );
}

// AC: MC-01.5
#[tokio::test]
async fn mc_01_5_an_agent_without_an_origin_and_the_servers_own_page_are_answered() {
    let server = SharingServer::start("mcp-own-origin").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let request = || tool_list_request(Some(&made.token));
    for (case, request) in [
        ("no origin", request()),
        (
            "the own origin",
            with_header(request(), ORIGIN, "http://localhost"),
        ),
        (
            "the own page",
            with_header(request(), SEC_FETCH_SITE, "same-origin"),
        ),
    ] {
        let answer = server.send_request(request).await;
        assert_mcp_answer(&answer, case);
        assert_eq!(answer.status, StatusCode::OK, "{case}");
    }

    // The public address names the instance once the admin has set it, whatever the host says.
    let public_url = "https://diagrams.example.com";
    for (origin, status) in [
        (public_url, StatusCode::OK),
        ("http://localhost", StatusCode::FORBIDDEN),
    ] {
        let state = server.state().with_public_url(Some(public_url.to_owned()));
        let answer = answer_of(state, with_header(request(), ORIGIN, origin)).await;
        assert_without_session(&answer, origin);
        assert_eq!(answer.status, status, "{origin}");
    }
    server.settle_api_token_uses().await;
}

// AC: MC-01.5
#[tokio::test]
async fn mc_01_5_a_browser_that_asks_first_is_not_let_through() {
    let server = SharingServer::start("mcp-preflight").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    // A browser sends no token with `OPTIONS`. A `GET` changes nothing and has no answer here, so it is
    // told what it is told from anywhere.
    for (method, token, status) in [
        (Method::OPTIONS, None, StatusCode::UNAUTHORIZED),
        (Method::GET, None, StatusCode::UNAUTHORIZED),
        (
            Method::GET,
            Some(made.token.as_str()),
            StatusCode::METHOD_NOT_ALLOWED,
        ),
    ] {
        let case = format!("{method}, {status}");
        let mut request = with_header(tool_list_request(token), ORIGIN, ANOTHER_SITE);
        *request.method_mut() = method;
        let request = with_header(request, ACCESS_CONTROL_REQUEST_METHOD, "POST");
        let answer = server.send_request(request).await;
        assert_without_session(&answer, &case);
        assert_eq!(answer.status, status, "{case}");
    }
}

// AC: MC-01.6
#[tokio::test]
async fn mc_01_6_before_setup_every_request_is_told_so() {
    let database = test_database("mcp-before-setup").await;
    let unknown = unknown_token();
    for token in [None, Some(unknown.as_str())] {
        for (revision, message) in messages() {
            let request = mcp_request(Some(revision), &message, token);
            let answer = answer_of(database.state(), request).await;
            let case = format!("{} in {revision}", message["method"]);
            assert_refusal(&answer, StatusCode::CONFLICT, "setup_required", &case);
        }
        for path in ["/mcp", "/mcp/", "/mcp/nothing"] {
            let mut request = tool_list_request(token);
            *request.method_mut() = Method::GET;
            *request.uri_mut() = path.parse().expect("the path is valid");
            let answer = answer_of(database.state(), request).await;
            assert_refusal(&answer, StatusCode::CONFLICT, "setup_required", path);
        }
    }
    // The origin comes first, so another site does not learn it.
    let request = with_header(tool_list_request(None), ORIGIN, ANOTHER_SITE);
    let answer = answer_of(database.state(), request).await;
    assert_refusal(
        &answer,
        StatusCode::FORBIDDEN,
        "cross_origin",
        "another site",
    );
}
