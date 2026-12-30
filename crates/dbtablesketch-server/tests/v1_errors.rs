//! What `/v1` answers when something is wrong (AP-09.1 to AP-09.4), over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::body::Body;
use axum::http::header::{ALLOW, CONTENT_TYPE};
use axum::http::{Method, Request, StatusCode};
use axum::routing::post;
use axum::{Json, Router};
use dbtablesketch_server::error::INTERNAL_ERROR_MESSAGE;
use dbtablesketch_server::features::api::json_body::{JsonBody, RequestFields};
use dbtablesketch_server::features::api::route_rules::V1_ROUTE_RULES;
use http_body_util::BodyExt;
use serde::Deserialize;
use serde_json::{Value, json};
use tower::ServiceExt;

use common::sharing_server::{Answer, SharingServer, answer_of};
use common::v1_proposals::add_example_proposal;
use common::v1_requests::{
    assert_v1_answer, example_path, example_request, make_api_token, routes_with_token, v1_get,
    v1_library_path, v1_request,
};
use common::{FakeSetupState, fixture_state_with};

/// Paths at and below `/v1` that no route takes.
const UNKNOWN_PATHS: [&str; 5] = [
    "/v1",
    "/v1/",
    "/v1/nothing",
    "/v1/api/diagrams",
    "/v1/diagrams/some-diagram/nothing/more",
];

// AC: AP-09.1
#[tokio::test]
async fn ap_09_1_every_answer_has_data_or_an_error() {
    let server = SharingServer::start("v1-envelope").await;
    add_example_proposal(&server).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    for rule in routes_with_token() {
        let path = example_path(rule);
        for (token, is_success) in [
            (Some(made.token.as_str()), true),
            (Some("dbts_pat_wrong"), false),
            (None, false),
        ] {
            let request = example_request(rule, token);
            let answer = server.send_request(request).await;
            assert_v1_answer(&answer, &path);
            assert_eq!(answer.status.is_success(), is_success, "{path}");
        }
    }
    let missing = v1_get(&server, "/v1/diagrams/some-diagram", Some(&made.token)).await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
}

// AC: AP-09.2
#[tokio::test]
async fn ap_09_2_unknown_paths_and_methods_answer_as_json() {
    let server = SharingServer::start("v1-paths").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for path in UNKNOWN_PATHS {
        for token in [None, Some(made.token.as_str())] {
            for method in [Method::GET, Method::POST] {
                let case = format!("{method} {path}");
                let answer = server.send_request(v1_request(method, path, token)).await;
                assert_v1_answer(&answer, &case);
                assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
                assert_eq!(answer.error_code(), "not_found", "{case}");
            }
        }
    }

    for rule in V1_ROUTE_RULES {
        let path = example_path(rule);
        let is_taken = |method: &Method| {
            V1_ROUTE_RULES
                .iter()
                .any(|other| other.path == rule.path && other.method == *method)
        };
        let other_methods = [
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
        ];
        for method in other_methods.into_iter().filter(|method| !is_taken(method)) {
            let case = format!("{method} {path}");
            let answer = server.send_request(v1_request(method, &path, None)).await;
            assert_v1_answer(&answer, &case);
            assert_eq!(answer.status, StatusCode::METHOD_NOT_ALLOWED, "{case}");
            assert_eq!(answer.error_code(), "method_not_allowed", "{case}");
            let allowed = answer.header(ALLOW).expect("the answer has Allow");
            assert!(
                allowed
                    .split(',')
                    .any(|name| name.trim() == rule.method.as_str()),
                "{case}: {allowed}"
            );
        }
    }
}

// AC: AP-09.2
#[tokio::test]
async fn ap_09_2_before_setup_every_path_waits_for_it() {
    let known_paths: Vec<String> = V1_ROUTE_RULES.iter().map(example_path).collect();
    let known_paths = known_paths.iter().map(String::as_str);
    for path in UNKNOWN_PATHS.into_iter().chain(known_paths) {
        for method in [Method::GET, Method::POST, Method::OPTIONS] {
            let case = format!("{method} {path}");
            let state = fixture_state_with(true, FakeSetupState::WithoutUser);
            let answer = answer_of(state, v1_request(method, path, Some("dbts_pat_any"))).await;
            assert_v1_answer(&answer, &case);
            assert_eq!(answer.status, StatusCode::CONFLICT, "{case}");
            assert_eq!(answer.error_code(), "setup_required", "{case}");
        }
    }
}

/// A body as a later route takes one, its values not judged yet.
#[derive(Deserialize)]
struct ExampleFields {
    #[serde(default)]
    name: Value,
}

impl RequestFields for ExampleFields {
    const FIELD_NAMES: &'static [&'static str] = &["name"];
}

async fn answer_name(JsonBody(fields): JsonBody<ExampleFields>) -> Json<Value> {
    Json(json!({ "data": fields.name }))
}

async fn send_body(content_type: Option<&str>, body: &str) -> Answer {
    let mut request = Request::post("/");
    if let Some(content_type) = content_type {
        request = request.header(CONTENT_TYPE, content_type);
    }
    let request = request
        .body(Body::from(body.to_owned()))
        .expect("the request is valid");
    let response = Router::new()
        .route("/", post(answer_name))
        .oneshot(request)
        .await
        .expect("the router answers");
    let (parts, body) = response.into_parts();
    let body = body.collect().await.expect("the body is read");
    Answer {
        status: parts.status,
        headers: parts.headers,
        body: body.to_bytes().to_vec(),
    }
}

// AC: AP-09.3
#[tokio::test]
async fn ap_09_3_a_wrong_body_is_refused_without_being_quoted() {
    let json_type = Some("application/json");
    let sent_word = "marmalade";
    let bad_request = (StatusCode::BAD_REQUEST, "invalid_json");
    let unsupported = (StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_media_type");
    let invalid = (StatusCode::UNPROCESSABLE_ENTITY, "invalid_fields");
    for (content_type, body, (status, code)) in [
        (json_type, String::new(), bad_request),
        (json_type, format!("{sent_word}: 1"), bad_request),
        (
            json_type,
            format!(r#"{{"name": "{sent_word}""#),
            bad_request,
        ),
        (json_type, format!(r#"["{sent_word}"]"#), bad_request),
        (json_type, format!(r#""{sent_word}""#), bad_request),
        (None, format!(r#"{{"name": "{sent_word}"}}"#), unsupported),
        (Some("text/plain"), sent_word.to_owned(), unsupported),
        (
            json_type,
            format!(r#"{{"name": "Shop", "color": "{sent_word}"}}"#),
            invalid,
        ),
    ] {
        let answer = send_body(content_type, &body).await;
        assert_v1_answer(&answer, &body);
        assert_eq!(answer.status, status, "{body}");
        assert_eq!(answer.error_code(), code, "{body}");
        let answered = String::from_utf8_lossy(&answer.body);
        assert!(!answered.contains(sent_word), "{answered}");
        if code == "invalid_fields" {
            let fields = &answer.json()["error"]["fields"];
            assert_eq!(fields.as_object().map(serde_json::Map::len), Some(1));
            assert_eq!(fields["color"]["code"], "unknown_field");
        }
    }
    for content_type in ["application/json", "application/json; charset=utf-8"] {
        let accepted = send_body(Some(content_type), r#"{"name": "Shop"}"#).await;
        assert_eq!(accepted.status, StatusCode::OK, "{content_type}");
        assert_eq!(accepted.json(), json!({ "data": "Shop" }));
    }
}

/// Checks that the answer is a failure that says nothing of its cause.
fn assert_failure_without_cause(answer: &Answer, case: &str) {
    assert_v1_answer(answer, case);
    assert_eq!(answer.status, StatusCode::INTERNAL_SERVER_ERROR, "{case}");
    let expected = json!({ "error": { "code": "internal", "message": INTERNAL_ERROR_MESSAGE } });
    assert_eq!(answer.json(), expected, "{case}");
}

// AC: AP-09.4
#[tokio::test]
async fn ap_09_4_a_failing_database_is_told_without_its_cause() {
    for rule in V1_ROUTE_RULES {
        let failing_state = fixture_state_with(true, FakeSetupState::Failing);
        let request = example_request(rule, None);
        let answer = answer_of(failing_state, request).await;
        assert_failure_without_cause(&answer, &format!("the setup check of {}", rule.path));
    }

    // First the query of the diagram fails, then the one of the token before it.
    let server = SharingServer::start("v1-failing").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for (case, breaking_statement) in [
        (
            "the diagram",
            "ALTER TABLE diagram_favorites RENAME TO moved_favorites",
        ),
        ("the token", "ALTER TABLE api_tokens RENAME TO moved_tokens"),
    ] {
        server.database.execute(breaking_statement, &[]).await;
        let answer = v1_get(&server, &v1_library_path(), Some(&made.token)).await;
        assert_failure_without_cause(&answer, case);
    }
}
