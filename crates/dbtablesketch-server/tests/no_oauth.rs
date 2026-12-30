//! The server offers no sign-in with OAuth, and a client that looks for one finds a 404 and never a page
//! (MC-05.2), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). That no 401 names a place to sign in is in `mcp_door.rs`.

mod common;

use axum::http::header::{CONTENT_TYPE, LOCATION, WWW_AUTHENTICATE};
use axum::http::{Method, StatusCode};

use common::mcp_requests::assert_without_session;
use common::sharing_server::{Answer, SharingServer, answer_of, request_for};
use common::test_database;

/// Where clients look, for the server and for `/mcp`, and what only begins alike.
const SIGN_IN_METADATA_PATHS: [&str; 9] = [
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-protected-resource/mcp",
    "/.well-known/oauth-authorization-server",
    "/.well-known/oauth-authorization-server/mcp",
    "/.well-known/oauth-authorization-server?resource=mcp",
    "/.well-known/oauth-",
    "/.well-known/openid-configuration",
    "/.well-known/openid-configuration/mcp",
    "/.well-known/openid-configuration/",
];

/// Paths of the app like any other.
const OTHER_PATHS: [&str; 4] = [
    "/.well-known/",
    "/.well-known/oauth",
    "/.well-known/openid",
    "/oauth-protected-resource",
];

fn assert_not_found(answer: &Answer, case: &str) {
    assert_without_session(answer, case);
    assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
    assert_eq!(answer.header(LOCATION), None, "{case}");
    assert_eq!(
        answer.header(CONTENT_TYPE),
        Some("application/json"),
        "{case}"
    );
    assert_eq!(answer.error_code(), "not_found", "{case}");
}

// AC: MC-05.2
#[tokio::test]
async fn mc_05_2_a_client_that_looks_for_a_sign_in_finds_none_signed_in_or_not() {
    let server = SharingServer::start("no-oauth").await;
    for session_token in [None, Some(server.owner_token.as_str())] {
        for path in SIGN_IN_METADATA_PATHS {
            let answer = server.send(Method::GET, path, None, session_token).await;
            assert_not_found(&answer, path);
        }
        for path in OTHER_PATHS {
            let answer = server.send(Method::GET, path, None, session_token).await;
            let expected_status = match session_token {
                Some(_) => StatusCode::OK,
                None => StatusCode::SEE_OTHER,
            };
            assert_eq!(answer.status, expected_status, "{path}");
        }
    }
    let answer = server
        .send(Method::HEAD, SIGN_IN_METADATA_PATHS[0], None, None)
        .await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
}

// AC: MC-05.2
#[tokio::test]
async fn mc_05_2_there_is_none_before_setup_either() {
    let database = test_database("no-oauth-before-setup").await;
    for path in SIGN_IN_METADATA_PATHS {
        let request = request_for(Method::GET, path, None, None);
        let answer = answer_of(database.state(), request).await;
        assert_not_found(&answer, path);
    }
}

// AC: MC-05.2
#[tokio::test]
async fn mc_05_2_there_is_none_below_the_endpoint() {
    let server = SharingServer::start("no-oauth-below").await;
    for path in [
        "/mcp/.well-known/openid-configuration",
        "/mcp/.well-known/oauth-protected-resource",
    ] {
        let answer = server.send(Method::GET, path, None, None).await;
        assert_not_found(&answer, path);
        assert_eq!(answer.header(WWW_AUTHENTICATE), None, "{path}");
    }
}
