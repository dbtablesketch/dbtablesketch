//! Requests to `/v1` as a program sends them, with a token made as its owner makes one, and what every
//! answer there has in common.

use axum::body::Body;
use axum::http::header::{AUTHORIZATION, CONTENT_TYPE, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::api::route_rules::V1Route;
use dbtablesketch_server::features::api::routes::V1_PATH;
use serde_json::json;

use super::sharing_server::{Answer, LIBRARY_ID, SharingServer};
use super::valid_password;

/// The library at `/v1`.
pub fn v1_library_path() -> String {
    format!("{V1_PATH}/diagrams/{LIBRARY_ID}")
}

/// A token that was made, with its id.
pub struct MadeApiToken {
    pub id: String,
    pub token: String,
}

/// Makes a token through the API for a signed-in person, for their own diagrams or for a team.
pub async fn make_api_token(
    server: &SharingServer,
    session_token: &str,
    team_id: Option<&str>,
    scope: &str,
) -> MadeApiToken {
    let body = json!({
        "name": "Schema script",
        "team_id": team_id,
        "scope": scope,
        "expires_in_days": 90,
        "current_password": valid_password(),
    });
    let made = server
        .send(
            Method::POST,
            "/api/account/tokens",
            Some(&body.to_string()),
            Some(session_token),
        )
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    let made = made.json();
    let text_of = |field: &str| made[field].as_str().expect("the field is text").to_owned();
    MadeApiToken {
        id: text_of("id"),
        token: text_of("token"),
    }
}

/// A request without a body, with this token when one is given.
pub fn v1_request(method: Method, path: &str, token: Option<&str>) -> Request<Body> {
    let mut request = Request::builder().method(method).uri(path);
    if let Some(token) = token {
        request = request.header(AUTHORIZATION, format!("Bearer {token}"));
    }
    request.body(Body::empty()).expect("the request is valid")
}

/// Reads this path of `/v1`, and checks what every answer has (AP-09.1, AP-09.5).
pub async fn v1_get(server: &SharingServer, path: &str, token: Option<&str>) -> Answer {
    let answer = server
        .send_request(v1_request(Method::GET, path, token))
        .await;
    assert_v1_answer(&answer, path);
    answer
}

/// The path of a line of the table for the library. A new parameter needs its value here.
pub fn example_path(rule: &V1Route) -> String {
    let path = rule.path.replace("{diagram_id}", LIBRARY_ID);
    assert!(!path.contains('{'), "{path} lacks an example");
    format!("{V1_PATH}{path}")
}

/// Every answer is JSON with `data` or `error` and never both, an error has only its own keys, and no
/// answer sets a cookie or lets another site read it.
pub fn assert_v1_answer(answer: &Answer, case: &str) {
    assert_eq!(
        answer.header(CONTENT_TYPE),
        Some("application/json"),
        "{case}"
    );
    assert_eq!(answer.header(SET_COOKIE), None, "{case}");
    for name in answer.headers.keys() {
        assert!(
            !name.as_str().starts_with("access-control-"),
            "{case}: {name}"
        );
    }
    let body = answer.json();
    let keys: Vec<&String> = body.as_object().expect("an object").keys().collect();
    if answer.status.is_success() {
        assert_eq!(keys, ["data"], "{case}");
        return;
    }
    assert_eq!(keys, ["error"], "{case}");
    let error = body["error"].as_object().expect("the error is an object");
    let mut error_keys: Vec<&str> = error.keys().map(String::as_str).collect();
    error_keys.sort_unstable();
    let expected_keys: &[&str] = if error["code"] == "invalid_fields" {
        &["code", "fields", "message"]
    } else {
        &["code", "message"]
    };
    assert_eq!(error_keys, expected_keys, "{case}");
    assert!(error["message"].is_string(), "{case}");
}
