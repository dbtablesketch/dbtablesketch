//! `/mcp` in each revision of the protocol (MC-01.1, MC-01.2), over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::header::{CONTENT_TYPE, HOST};
use axum::http::{Method, StatusCode, Uri};
use serde_json::{Value, json};

use common::mcp_requests::{
    MCP_PATH, NEWEST_REVISION, REQUEST_ID, REVISIONS_WITH_INITIALIZE, SPOKEN_REVISIONS,
    assert_mcp_answer, assert_mcp_error, assert_without_session, initialize_message, mcp_message,
    mcp_request, request_meta, send_mcp,
};
use common::sharing_server::{SharingServer, answer_of};
use common::v1_requests::make_api_token;

/// Revisions the server does not speak: older ones, one that never was and one to come.
const OTHER_REVISIONS: [&str; 4] = ["2025-03-26", "2024-11-05", "1900-01-01", "2099-01-01"];

const HEADER_MISMATCH: i64 = -32020;
const UNSUPPORTED_REVISION: i64 = -32022;
const METHOD_NOT_FOUND: i64 = -32601;
const INVALID_PARAMETERS: i64 = -32602;

async fn server_with_token(test_name: &str) -> (SharingServer, String) {
    let server = SharingServer::start(test_name).await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    (server, made.token)
}

// AC: MC-01.1
#[tokio::test]
async fn mc_01_1_the_newest_revision_needs_no_session() {
    let (server, token) = server_with_token("mcp-newest").await;
    let token = Some(token.as_str());

    let answer = send_mcp(
        &server,
        NEWEST_REVISION,
        "server/discover",
        json!({}),
        token,
    )
    .await;
    assert_eq!(answer.status, StatusCode::OK);
    let discovered = &answer.json()["result"];
    assert_eq!(discovered["supportedVersions"], json!(SPOKEN_REVISIONS));
    assert_eq!(discovered["capabilities"], json!({ "tools": {} }));
    let version = server.state().running_build.version_text();
    assert_eq!(
        discovered["_meta"]["io.modelcontextprotocol/serverInfo"],
        json!({ "name": "DBTableSketch", "version": version })
    );

    let answer = send_mcp(&server, NEWEST_REVISION, "tools/list", json!({}), token).await;
    assert_eq!(answer.status, StatusCode::OK);
    let listed = &answer.json()["result"];
    assert_eq!(listed["resultType"], "complete");
    assert!(listed["tools"].is_array());

    let call = json!({ "name": "no_such_tool", "arguments": {} });
    let answer = send_mcp(&server, NEWEST_REVISION, "tools/call", call, token).await;
    assert_mcp_error(
        &answer,
        StatusCode::OK,
        INVALID_PARAMETERS,
        "an unknown tool",
    );
}

// AC: MC-01.1
#[tokio::test]
async fn mc_01_1_what_is_not_offered_is_an_unknown_method_and_never_a_stream() {
    let (server, token) = server_with_token("mcp-not-offered").await;
    let subscription = json!({ "notifications": { "toolsListChanged": true } });
    for (method, parameters) in [
        ("subscriptions/listen", subscription),
        ("prompts/list", json!({})),
        ("resources/list", json!({})),
        ("resources/templates/list", json!({})),
        ("ping", json!({})),
        ("no/such/method", json!({})),
    ] {
        let answer = send_mcp(&server, NEWEST_REVISION, method, parameters, Some(&token)).await;
        assert_mcp_error(&answer, StatusCode::NOT_FOUND, METHOD_NOT_FOUND, method);
    }
}

// AC: MC-01.1
#[tokio::test]
async fn mc_01_1_the_server_answers_under_any_host() {
    let (server, token) = server_with_token("mcp-host").await;
    for host in ["localhost:8080", "diagrams.example.org", "192.0.2.7:3000"] {
        let message = mcp_message(NEWEST_REVISION, "tools/list", json!({}));
        let mut request = mcp_request(Some(NEWEST_REVISION), &message, Some(&token));
        let host_header = host.parse().expect("the host is a header");
        request.headers_mut().insert(HOST, host_header);
        let answer = server.send_request(request).await;
        assert_mcp_answer(&answer, host);
        assert_eq!(answer.status, StatusCode::OK, "{host}");
    }
}

// AC: MC-01.2
#[tokio::test]
async fn mc_01_2_a_client_of_2025_11_25_gets_the_same() {
    a_client_with_initialize_gets_the_same(REVISIONS_WITH_INITIALIZE[0]).await;
}

// AC: MC-01.2
#[tokio::test]
async fn mc_01_2_a_client_of_2025_06_18_gets_the_same() {
    a_client_with_initialize_gets_the_same(REVISIONS_WITH_INITIALIZE[1]).await;
}

/// Opens a connection in this revision and compares its tools and answers with the newest one's.
async fn a_client_with_initialize_gets_the_same(revision: &str) {
    let (server, token) = server_with_token(&format!("mcp-{revision}")).await;
    let token = Some(token.as_str());

    // The first message may go without the header, since nothing is agreed on yet.
    for header in [None, Some(revision)] {
        let request = mcp_request(header, &initialize_message(revision), token);
        let answer = server.send_request(request).await;
        assert_mcp_answer(&answer, revision);
        assert_eq!(answer.status, StatusCode::OK);
        let opened = &answer.json()["result"];
        assert_eq!(opened["protocolVersion"], revision);
        assert_eq!(opened["capabilities"], json!({ "tools": {} }));
        assert_eq!(opened["serverInfo"]["name"], "DBTableSketch");
    }

    let opened = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" });
    let answer = server
        .send_request(mcp_request(Some(revision), &opened, token))
        .await;
    assert_without_session(&answer, "notifications/initialized");
    assert_eq!(answer.status, StatusCode::ACCEPTED);
    assert!(answer.body.is_empty());

    let mut lists = Vec::new();
    let mut refusals = Vec::new();
    for revision in [NEWEST_REVISION, revision] {
        let listed = send_mcp(&server, revision, "tools/list", json!({}), token).await;
        assert_eq!(listed.status, StatusCode::OK, "{revision}");
        let tools = listed.json()["result"]["tools"].clone();
        assert!(tools.is_array(), "{revision}");
        lists.push(tools);
        let call = json!({ "name": "no_such_tool", "arguments": {} });
        let called = send_mcp(&server, revision, "tools/call", call, token).await;
        assert_eq!(called.status, StatusCode::OK, "{revision}");
        refusals.push(called.json()["error"].clone());
    }
    assert_eq!(lists[0], lists[1]);
    assert_eq!(refusals[0], refusals[1]);
}

fn assert_names_the_spoken_revisions(error: &Value, requested: &str, case: &str) {
    assert_eq!(
        error["data"],
        json!({ "requested": requested, "supported": SPOKEN_REVISIONS }),
        "{case}"
    );
}

// AC: MC-01.2
#[tokio::test]
async fn mc_01_2_a_request_in_another_revision_is_told_the_spoken_ones() {
    let (server, token) = server_with_token("mcp-other-revisions").await;
    for revision in OTHER_REVISIONS {
        let plain = mcp_message(revision, "tools/list", json!({}));
        let with_meta = mcp_message(
            revision,
            "tools/list",
            json!({ "_meta": request_meta(revision) }),
        );
        for (place, header, message) in [
            ("the header", Some(revision), &plain),
            ("_meta", None, &with_meta),
            ("both", Some(revision), &with_meta),
        ] {
            let case = format!("{revision} in {place}");
            let request = mcp_request(header, message, Some(&token));
            let answer = server.send_request(request).await;
            assert_mcp_error(
                &answer,
                StatusCode::BAD_REQUEST,
                UNSUPPORTED_REVISION,
                &case,
            );
            assert_names_the_spoken_revisions(&answer.json()["error"], revision, &case);
        }

        let notification = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" });
        let request = mcp_request(Some(revision), &notification, Some(&token));
        let answer = server.send_request(request).await;
        assert_without_session(&answer, revision);
        assert_eq!(answer.status, StatusCode::BAD_REQUEST, "{revision}");
        let refusal = answer.json();
        assert_eq!(refusal["error"]["code"], UNSUPPORTED_REVISION, "{revision}");
        assert_eq!(refusal.get("id"), None, "{revision}");
    }
}

// AC: MC-01.2
#[tokio::test]
async fn mc_01_2_initialize_in_another_revision_is_answered_with_2025_11_25() {
    let (server, token) = server_with_token("mcp-other-initialize").await;
    for revision in OTHER_REVISIONS.into_iter().chain([NEWEST_REVISION]) {
        for header in [None, Some(revision)] {
            let case = format!("{revision}, header {header:?}");
            let request = mcp_request(header, &initialize_message(revision), Some(&token));
            let answer = server.send_request(request).await;
            assert_mcp_answer(&answer, &case);
            assert_eq!(answer.status, StatusCode::OK, "{case}");
            let agreed = &answer.json()["result"]["protocolVersion"];
            assert_eq!(agreed, REVISIONS_WITH_INITIALIZE[0], "{case}");
        }
    }
}

// AC: MC-01.2
#[tokio::test]
async fn mc_01_2_a_request_that_names_no_revision_in_its_header_is_refused() {
    let (server, token) = server_with_token("mcp-no-revision").await;
    for revision in SPOKEN_REVISIONS {
        let message = mcp_message(revision, "tools/list", json!({}));
        let request = mcp_request(None, &message, Some(&token));
        let answer = server.send_request(request).await;
        assert_mcp_error(&answer, StatusCode::BAD_REQUEST, HEADER_MISMATCH, revision);
    }
}

// AC: MC-01.2
#[tokio::test]
async fn mc_01_2_a_field_of_another_type_does_not_hide_that_the_header_is_missing() {
    let (server, token) = server_with_token("mcp-odd-fields").await;
    let request = |field: &str, value: Value| {
        let mut message = mcp_message(NEWEST_REVISION, "tools/list", json!({}));
        message[field] = value;
        message
    };
    let revision_key = "io.modelcontextprotocol/protocolVersion";
    for (case, message, has_id) in [
        ("params as a list", request("params", json!([1])), true),
        ("params as a text", request("params", json!("none")), true),
        (
            "_meta as a text",
            request("params", json!({ "_meta": "none" })),
            true,
        ),
        (
            "the revision as a number",
            request("params", json!({ "_meta": { revision_key: 20260728 } })),
            true,
        ),
        ("the method as a number", request("method", json!(5)), true),
        ("the id as a list", request("id", json!([7])), false),
        ("the id as null", request("id", json!(null)), false),
        (
            "a list of messages",
            json!([request("params", json!({}))]),
            false,
        ),
    ] {
        let sent = mcp_request(None, &message, Some(&token));
        let answer = server.send_request(sent).await;
        assert_without_session(&answer, case);
        assert_eq!(answer.status, StatusCode::BAD_REQUEST, "{case}");
        let refusal = answer.json();
        assert_eq!(refusal["error"]["code"], HEADER_MISMATCH, "{case}");
        let expected_id = has_id.then(|| json!(REQUEST_ID));
        assert_eq!(refusal.get("id"), expected_id.as_ref(), "{case}");
    }
}

#[tokio::test]
async fn a_path_below_the_endpoint_is_not_the_apps_page() {
    let (server, token) = server_with_token("mcp-paths").await;
    for method in [Method::GET, Method::POST] {
        let message = mcp_message(NEWEST_REVISION, "tools/list", json!({}));
        let mut request = mcp_request(Some(NEWEST_REVISION), &message, Some(&token));
        *request.method_mut() = method.clone();
        *request.uri_mut() = Uri::from_static("/mcp/nothing");
        let answer = server.send_request(request).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{method}");
        assert_eq!(answer.header(CONTENT_TYPE), Some("application/json"));
        assert_eq!(answer.error_code(), "not_found", "{method}");
    }
}

#[tokio::test]
async fn a_body_may_be_as_large_as_a_diagram_may() {
    let (server, token) = server_with_token("mcp-body-limit").await;
    let message = mcp_message(NEWEST_REVISION, "tools/list", json!({}));
    let message_length = message.to_string().len();
    for (limit, status) in [
        (message_length, StatusCode::OK),
        (message_length - 1, StatusCode::PAYLOAD_TOO_LARGE),
    ] {
        let state = server.state().with_max_diagram_bytes(limit);
        let request = mcp_request(Some(NEWEST_REVISION), &message, Some(&token));
        assert_eq!(request.uri().path(), MCP_PATH);
        let answer = answer_of(state, request).await;
        assert_eq!(answer.status, status, "{limit}");
        if status == StatusCode::PAYLOAD_TOO_LARGE {
            assert_eq!(answer.error_code(), "diagram_too_large");
        }
    }
    server.settle_api_token_uses().await;
}
