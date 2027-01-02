//! The router's API errors and security headers (SV-01.2, SV-01.11 and SV-01.12), run on the real router
//! with a test state. `request_log.rs` has what it logs.

mod common;

use std::io;

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use axum::response::Response;
use axum::routing::get;
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::state::AppState;
use dbtablesketch_server::{build_router, with_common_layers};
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;

fn test_state() -> AppState {
    common::fixture_state()
}

/// A router with one route that answers 200 and one whose port fails, under the common layers.
fn router_with_test_routes() -> Router {
    let test_routes = Router::new()
        .route("/api/test/ok", get(|| async { "ok" }))
        .route("/api/test/failing", get(failing_handler));
    with_common_layers(test_routes)
}

async fn failing_handler() -> Result<String, AppError> {
    Err(AppError::internal(io::Error::other(
        "the test port lost its connection",
    )))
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

fn assert_security_headers(response: &Response) {
    let headers = response.headers();
    assert_eq!(
        headers
            .get(header::X_CONTENT_TYPE_OPTIONS)
            .map(|value| value.as_bytes()),
        Some(&b"nosniff"[..]),
        "X-Content-Type-Options on a {} answer",
        response.status()
    );
    assert_eq!(
        headers
            .get(header::REFERRER_POLICY)
            .map(|value| value.as_bytes()),
        Some(&b"strict-origin-when-cross-origin"[..]),
        "Referrer-Policy on a {} answer",
        response.status()
    );
}

// AC: SV-01.2
#[tokio::test]
async fn unknown_api_paths_answer_404_not_found_as_json() {
    for path in ["/api/nothing", "/api/diagrams/x/y", "/api"] {
        let response = send_get(build_router(test_state()), path).await;
        assert_eq!(response.status(), StatusCode::NOT_FOUND, "{path}");
        assert_eq!(
            response
                .headers()
                .get(header::CONTENT_TYPE)
                .map(|value| value.as_bytes()),
            Some(&b"application/json"[..]),
            "{path}"
        );
        let body = json_body(response).await;
        assert_eq!(body["error"]["code"], "not_found", "{path}: {body}");
    }
}

// AC: SV-01.11
#[tokio::test]
async fn api_errors_answer_the_error_shape_with_a_stable_code() {
    let response = send_get(build_router(test_state()), "/api/nothing").await;
    let body = json_body(response).await;
    let object = body.as_object().expect("the body is an object");
    assert_eq!(object.len(), 1, "only `error`: {body}");
    let error = body["error"].as_object().expect("`error` is an object");
    assert_eq!(error.len(), 2, "only `code` and `message`: {body}");
    assert_eq!(error["code"], "not_found");
    assert_eq!(error["message"], "No API endpoint at /api/nothing");
}

// AC: SV-01.12
#[tokio::test]
async fn every_response_carries_the_security_headers() {
    let ok_response = send_get(router_with_test_routes(), "/api/test/ok").await;
    assert_eq!(ok_response.status(), StatusCode::OK);
    assert_security_headers(&ok_response);

    let failing_response = send_get(router_with_test_routes(), "/api/test/failing").await;
    assert_eq!(failing_response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    assert_security_headers(&failing_response);

    for path in ["/api/nothing", "/_app/immutable/missing.js"] {
        let not_found_response = send_get(build_router(test_state()), path).await;
        assert_eq!(not_found_response.status(), StatusCode::NOT_FOUND, "{path}");
        assert_security_headers(&not_found_response);
    }

    let redirect_response = send_get(build_router(test_state()), "/d/some-id").await;
    assert_eq!(redirect_response.status(), StatusCode::SEE_OTHER);
    assert_security_headers(&redirect_response);

    let page_request = Request::get("/d/some-id")
        .header(header::COOKIE, common::fixture_session_cookie())
        .body(Body::empty())
        .expect("the request is valid");
    let page_response = build_router(test_state())
        .oneshot(page_request)
        .await
        .expect("the router answers");
    assert_eq!(page_response.status(), StatusCode::OK);
    assert_security_headers(&page_response);
}
