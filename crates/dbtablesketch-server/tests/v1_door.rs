//! Who gets into `/v1` (AP-01.3, AP-09.5): every route of the router's own table is sent without a
//! token and with each kind that does not work, over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a token.

mod common;

use axum::Router;
use axum::body::Body;
use axum::extract::FromRef;
use axum::http::header::{
    ACCESS_CONTROL_REQUEST_METHOD, ALLOW, AUTHORIZATION, COOKIE, ORIGIN, WWW_AUTHENTICATE,
};
use axum::http::{Method, Request, StatusCode};
use axum::middleware::from_fn_with_state;
use axum::routing::get;
use dbtablesketch_server::features::api::closed_api::refuse_while_closed;
use dbtablesketch_server::features::api::request_limit::RequestLimitService;
use dbtablesketch_server::features::api::token_bearer::{TokenBearer, TokenCheck, require_token};
use dbtablesketch_server::features::api_tokens::api_token::ApiTokenScope;
use dbtablesketch_server::features::api_tokens::service::ApiTokenService;
use dbtablesketch_server::features::instance::service::InstanceSettingsService;
use time::Duration;
use tower::ServiceExt;

use common::fixed_now;
use common::sharing_server::SharingServer;
use common::v1_proposals::add_example_proposal;
use common::v1_requests::{
    assert_v1_answer, example_path, example_request, make_api_token, routes_with_token, v1_get,
    v1_library_path, v1_request,
};

const ANOTHER_SITE: &str = "https://elsewhere.example.org";

/// A well-formed token nobody made.
fn unknown_token() -> String {
    format!("dbts_pat_{}", "0a".repeat(32))
}

// AC: AP-01.3
#[tokio::test]
async fn ap_01_3_every_route_refuses_a_request_without_a_working_token() {
    let server = SharingServer::start("v1-door").await;
    add_example_proposal(&server).await;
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

    let mut invalid_bodies = Vec::new();
    for rule in routes_with_token() {
        let path = example_path(rule);
        let request = |path: &str| Request::builder().method(rule.method.clone()).uri(path);
        let session_cookie = format!("dbtablesketch_session={owner_token}");
        let separator = if path.contains('?') { '&' } else { '?' };
        let without_token = [
            ("nothing", request(&path)),
            (
                "a token in the address",
                request(&format!("{path}{separator}access_token={}", working.token)),
            ),
            ("a session", request(&path).header(COOKIE, session_cookie)),
            (
                "another scheme",
                request(&path).header(AUTHORIZATION, format!("Basic {}", working.token)),
            ),
            (
                "no scheme",
                request(&path).header(AUTHORIZATION, &working.token),
            ),
            (
                "an empty token",
                request(&path).header(AUTHORIZATION, "Bearer "),
            ),
        ];
        for (case, request) in without_token {
            let case = format!("{} {path} with {case}", rule.method);
            let request = request.body(Body::empty()).expect("the request is valid");
            let answer = server.send_request(request).await;
            assert_v1_answer(&answer, &case);
            assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
            assert_eq!(answer.error_code(), "unauthenticated", "{case}");
            assert_eq!(answer.header(WWW_AUTHENTICATE), Some("Bearer"), "{case}");
        }

        for (case, token) in [
            ("an unknown", unknown_token()),
            ("a malformed", "dbts_pat_0a".to_owned()),
            ("a cut", working.token[..working.token.len() - 1].to_owned()),
            ("an expired", expired.token.clone()),
            ("a revoked", revoked.token.clone()),
            ("a session's", owner_token.clone()),
        ] {
            let case = format!("{} {path} with {case} token", rule.method);
            let request = example_request(rule, Some(&token));
            let answer = server.send_request(request).await;
            assert_v1_answer(&answer, &case);
            assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
            assert_eq!(answer.error_code(), "invalid_token", "{case}");
            assert_eq!(
                answer.header(WWW_AUTHENTICATE),
                Some(r#"Bearer error="invalid_token""#),
                "{case}"
            );
            invalid_bodies.push(answer.body);
        }
    }
    invalid_bodies.dedup();
    assert_eq!(invalid_bodies.len(), 1, "one body for all of them");
    assert!(
        server.database.contents().await == contents_before,
        "a refusal changed the database"
    );

    for rule in routes_with_token() {
        let path = example_path(rule);
        let request = example_request(rule, Some(&working.token));
        let answer = server.send_request(request).await;
        assert_v1_answer(&answer, &path);
        assert!(answer.status.is_success(), "{} {path}", rule.method);
    }
}

// AC: AP-01.3
#[tokio::test]
async fn ap_01_3_a_token_works_until_the_moment_it_expires() {
    let server = SharingServer::start("v1-expiry").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let expires_at = fixed_now() + Duration::days(90);
    for (now, status) in [
        (expires_at - Duration::seconds(1), StatusCode::OK),
        (expires_at, StatusCode::UNAUTHORIZED),
    ] {
        server.clock.set(now);
        let answer = v1_get(&server, &v1_library_path(), Some(&made.token)).await;
        assert_eq!(answer.status, status, "{now}");
    }
}

// AC: AP-01.4
#[tokio::test]
async fn ap_01_4_the_check_names_the_scope_a_token_lacks() {
    let server = SharingServer::start("v1-scope").await;
    let state = server.state();
    let token_check = TokenCheck {
        api_tokens: ApiTokenService::from_ref(&state),
        needed_scope: ApiTokenScope::ReadWrite,
        can_allow_anonymous: false,
        request_limit: RequestLimitService::from_ref(&state),
    };
    let instance_settings = InstanceSettingsService::from_ref(&state);
    let answer_name = |token_bearer: TokenBearer| async move { token_bearer.person.name };
    let router: Router = Router::new()
        .route("/", get(answer_name))
        .route_layer(from_fn_with_state(token_check, require_token))
        .route_layer(from_fn_with_state(instance_settings, refuse_while_closed));
    for (scope, status, challenge) in [
        (
            "read",
            StatusCode::FORBIDDEN,
            Some(r#"Bearer error="insufficient_scope", scope="read_write""#),
        ),
        ("read_write", StatusCode::OK, None),
    ] {
        let made = make_api_token(&server, &server.owner_token, None, scope).await;
        let response = router
            .clone()
            .oneshot(v1_request(Method::GET, "/", Some(&made.token)))
            .await
            .expect("the router answers");
        assert_eq!(response.status(), status, "{scope}");
        let header = response.headers().get(WWW_AUTHENTICATE);
        let header = header.map(|value| value.to_str().expect("the header is text"));
        assert_eq!(header, challenge, "{scope}");
    }
}

// AC: AP-09.5
#[tokio::test]
async fn ap_09_5_the_token_counts_and_not_the_page_a_request_comes_from() {
    let server = SharingServer::start("v1-origin").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let path = v1_library_path();
    for origin in [ANOTHER_SITE, "null", "http://localhost"] {
        let from_page = |method: Method| {
            Request::builder()
                .method(method)
                .uri(&path)
                .header(ORIGIN, origin)
                .header("sec-fetch-site", "cross-site")
        };
        let read = from_page(Method::GET)
            .header(AUTHORIZATION, format!("Bearer {}", made.token))
            .body(Body::empty())
            .expect("the request is valid");
        let answer = server.send_request(read).await;
        assert_v1_answer(&answer, origin);
        assert_eq!(answer.status, StatusCode::OK, "{origin}");

        // What a browser asks before it sends the header, and a change from another site.
        for method in [Method::OPTIONS, Method::POST] {
            let request = from_page(method.clone())
                .header(ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .body(Body::empty())
                .expect("the request is valid");
            let answer = server.send_request(request).await;
            let case = format!("{method} from {origin}");
            assert_v1_answer(&answer, &case);
            assert_eq!(answer.status, StatusCode::METHOD_NOT_ALLOWED, "{case}");
            assert!(answer.header(ALLOW).is_some(), "{case}");
        }
    }
}
