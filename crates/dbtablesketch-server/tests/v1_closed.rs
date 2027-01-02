//! The admin's switch for the API for programs (AP-10.8, MC-01.6), over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a
//! token.

mod common;

use axum::body::Body;
use axum::http::header::WWW_AUTHENTICATE;
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use common::mcp_requests::{
    assert_mcp_answer, assert_without_session, initialize_message, mcp_request, tool_list_request,
};
use common::sharing_server::{SharingServer, answer_of, own_page_request};
use common::v1_proposals::add_example_proposal;
use common::v1_requests::{
    assert_v1_answer, example_path, example_request, make_api_token, routes_with_token, v1_get,
    v1_library_path, v1_request,
};

const OWN_TOKENS_PATH: &str = "/api/account/tokens";

/// Turns the API on or off as the instance admin.
async fn set_api_open(server: &SharingServer, is_open: bool) {
    let body = json!({ "api_open": is_open }).to_string();
    let saved = server
        .send(
            Method::PUT,
            "/api/instance/settings",
            Some(&body),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    assert_eq!(saved.json()["api_open"], is_open);
}

// AC: AP-10.8
#[tokio::test]
async fn ap_10_8_a_closed_api_refuses_every_route_and_opened_again_the_token_works() {
    let server = SharingServer::start("v1-closed").await;
    add_example_proposal(&server).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    set_api_open(&server, false).await;
    let contents_before = server.database.contents().await;

    let document = server
        .send_request(v1_request(Method::GET, "/v1/openapi.json", None))
        .await;
    assert_eq!(document.status, StatusCode::OK, "the description stays");

    for rule in routes_with_token() {
        let path = example_path(rule);
        for (token, case) in [
            (Some(made.token.as_str()), "a working token"),
            (Some("dbts_pat_wrong"), "a wrong token"),
            (None, "no token"),
        ] {
            let case = format!("{} {path} with {case}", rule.method);
            let request = example_request(rule, token);
            let answer = server.send_request(request).await;
            assert_v1_answer(&answer, &case);
            assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
            assert_eq!(answer.error_code(), "api_closed", "{case}");
            assert_eq!(answer.header(WWW_AUTHENTICATE), None, "{case}");
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "a refusal changed the database, the last use of a token included"
    );

    set_api_open(&server, true).await;
    for rule in routes_with_token() {
        let path = example_path(rule);
        let request = example_request(rule, Some(&made.token));
        let answer = server.send_request(request).await;
        assert_v1_answer(&answer, &path);
        assert!(answer.status.is_success(), "{} {path}", rule.method);
    }
}

// AC: AP-10.8, MC-01.6
#[tokio::test]
async fn ap_10_8_the_switch_closes_mcp_too_and_opened_again_the_token_works() {
    let server = SharingServer::start("mcp-closed").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    set_api_open(&server, false).await;
    let contents_before = server.database.contents().await;
    for (token, case) in [
        (Some(made.token.as_str()), "a working token"),
        (Some("dbts_pat_wrong"), "a wrong token"),
        (None, "no token"),
    ] {
        let mut read = tool_list_request(token);
        *read.method_mut() = Method::GET;
        let opening = mcp_request(None, &initialize_message("2025-11-25"), token);
        for request in [tool_list_request(token), opening, read] {
            let case = format!("{} with {case}", request.method());
            let answer = server.send_request(request).await;
            assert_without_session(&answer, &case);
            assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
            assert_eq!(answer.error_code(), "api_closed", "{case}");
            assert_eq!(answer.header(WWW_AUTHENTICATE), None, "{case}");
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "a refusal changed the database, the last use of a token included"
    );

    set_api_open(&server, true).await;
    let request = tool_list_request(Some(&made.token));
    let answer = server.send_request(request).await;
    assert_mcp_answer(&answer, "opened again");
    assert_eq!(answer.status, StatusCode::OK);
}

// AC: AP-10.8
#[tokio::test]
async fn ap_10_8_unknown_paths_and_methods_answer_as_ever_while_the_api_is_closed() {
    let server = SharingServer::start("v1-closed-paths").await;
    set_api_open(&server, false).await;

    let unknown = v1_get(&server, "/v1/nothing", None).await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    assert_eq!(unknown.error_code(), "not_found");

    let request = v1_request(Method::DELETE, "/v1/diagrams", None);
    let other_method = server.send_request(request).await;
    assert_v1_answer(&other_method, "DELETE /v1/diagrams");
    assert_eq!(other_method.status, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(other_method.error_code(), "method_not_allowed");
}

// AC: AP-10.8
#[tokio::test]
async fn ap_10_8_tokens_are_seen_and_revoked_while_the_api_is_closed() {
    let server = SharingServer::start("v1-closed-tokens").await;
    let owner_token = server.owner_token.clone();
    let kept = make_api_token(&server, &owner_token, None, "read").await;
    let revoked = make_api_token(&server, &owner_token, None, "read").await;
    set_api_open(&server, false).await;

    let listed = server
        .send(Method::GET, OWN_TOKENS_PATH, None, Some(&owner_token))
        .await;
    assert_eq!(listed.status, StatusCode::OK);
    let listed_text = String::from_utf8(listed.body).expect("the list is text");
    for made in [&kept, &revoked] {
        assert!(listed_text.contains(&made.id), "a token is not listed");
    }

    let revoked_path = format!("{OWN_TOKENS_PATH}/{}", revoked.id);
    let answer = server
        .send(Method::DELETE, &revoked_path, None, Some(&owner_token))
        .await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);

    set_api_open(&server, true).await;
    for (made, status) in [
        (&kept, StatusCode::OK),
        (&revoked, StatusCode::UNAUTHORIZED),
    ] {
        let answer = v1_get(&server, &v1_library_path(), Some(&made.token)).await;
        assert_eq!(answer.status, status);
    }
}

// AC: AP-10.8
#[tokio::test]
async fn ap_10_8_the_api_is_open_on_a_new_instance() {
    let server = SharingServer::start("v1-open-at-first").await;
    let settings: Value = server
        .send(
            Method::GET,
            "/api/instance/settings",
            None,
            Some(&server.owner_token),
        )
        .await
        .json();
    assert_eq!(settings["api_open"], true);
}

// AC: AP-10.8
#[tokio::test]
async fn ap_10_8_everybody_signed_in_learns_whether_the_api_is_open() {
    let server = SharingServer::start("v1-closed-account").await;
    for is_open in [false, true] {
        set_api_open(&server, is_open).await;
        for session in [&server.owner_token, &server.member_token] {
            let account = server
                .send(Method::GET, "/api/account", None, Some(session))
                .await;
            assert_eq!(account.status, StatusCode::OK);
            assert_eq!(account.json()["api_open"], is_open);
        }
    }
    let signed_out = server.send(Method::GET, "/api/account", None, None).await;
    assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED);
}

// AC: MC-05.3
#[tokio::test]
async fn mc_05_3_everybody_signed_in_learns_the_public_address_an_agent_connects_to() {
    let server = SharingServer::start("account-public-address").await;
    for public_url in [None, Some("https://example.com/diagrams")] {
        let request = own_page_request("/api/account", &server.member_token)
            .body(Body::empty())
            .expect("a request");
        let state = server
            .state()
            .with_public_url(public_url.map(str::to_owned));
        let account = answer_of(state, request).await;
        assert_eq!(account.status, StatusCode::OK);
        assert_eq!(account.json()["public_url"], json!(public_url));
    }
}
