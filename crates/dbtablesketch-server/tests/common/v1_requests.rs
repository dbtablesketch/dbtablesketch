//! Requests to `/v1` as a program sends them, with a token made as its owner makes one, and what every
//! answer there has in common.

use axum::body::Body;
use axum::http::header::{AUTHORIZATION, CONTENT_TYPE, IF_NONE_MATCH, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::api::reference::SCHEMA_PATCH_CONTRACT;
use dbtablesketch_server::features::api::route_rules::{
    DATA_TYPES_PATH, TokenRightsRow, V1_ROUTE_RULES, V1Route,
};
use dbtablesketch_server::features::api::routes::V1_PATH;
use serde_json::json;

use super::sharing_server::{Answer, LIBRARY_ID, SharingServer};
use super::v1_proposals::{EXAMPLE_PROPOSAL_ID, proposal_body};
use super::valid_password;

/// The lines of the table whose routes need a token: all but the API's description.
pub fn routes_with_token() -> impl Iterator<Item = &'static V1Route> {
    V1_ROUTE_RULES
        .iter()
        .filter(|rule| rule.row.needed_scope().is_some())
}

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

/// Reads this path as a program that has an answer with this entity tag, and checks what [`v1_get`] does.
pub async fn v1_get_holding(
    server: &SharingServer,
    path: &str,
    token: Option<&str>,
    entity_tag: &str,
) -> Answer {
    let mut request = v1_request(Method::GET, path, token);
    let entity_tag = entity_tag.parse().expect("the tag is a header");
    request.headers_mut().insert(IF_NONE_MATCH, entity_tag);
    let answer = server.send_request(request).await;
    assert_v1_answer(&answer, path);
    answer
}

/// Stores a diagram without tables, of the team or without one of the person.
pub async fn add_diagram(
    server: &SharingServer,
    diagram_id: &str,
    owner_user_id: &str,
    team_id: Option<&str>,
    created_at: &str,
) {
    let (sql, place_id) = match team_id {
        Some(team_id) => (
            "INSERT INTO diagrams (id, team_id, revision, name, description, dialect, table_count, \
             created_at, updated_at) VALUES (?, ?, 1, 'Added', '', 'postgresql', 0, ?, ?)",
            team_id,
        ),
        None => (
            "INSERT INTO diagrams (id, owner_user_id, revision, name, description, dialect, \
             table_count, created_at, updated_at) VALUES (?, ?, 1, 'Added', '', 'postgresql', 0, ?, ?)",
            owner_user_id,
        ),
    };
    let values = [diagram_id, place_id, created_at, created_at];
    server.database.execute(sql, &values).await;
}

/// The path of a line of the table for the library, with the query it cannot go without. A new parameter
/// needs its value here. The proposal is there once a test has called
/// [`add_example_proposal`](super::v1_proposals::add_example_proposal).
pub fn example_path(rule: &V1Route) -> String {
    let path = rule
        .path
        .replace("{diagram_id}", LIBRARY_ID)
        .replace("{proposal_id}", EXAMPLE_PROPOSAL_ID);
    assert!(!path.contains('{'), "{path} lacks an example");
    let query = if rule.path == DATA_TYPES_PATH {
        "?dialect=postgresql"
    } else {
        ""
    };
    format!("{V1_PATH}{path}{query}")
}

/// The body a line of the table cannot go without, `None` for a request that has none. A new request with
/// a body needs an example here.
fn example_body(rule: &V1Route) -> Option<String> {
    match rule.row {
        TokenRightsRow::CreateDiagram => {
            Some(json!({ "ddl": "CREATE TABLE examples (id int);" }).to_string())
        }
        TokenRightsRow::SendProposal => Some(proposal_body().to_string()),
        _ => None,
    }
}

/// The request of a line of the table that succeeds with a token that may send it.
pub fn example_request(rule: &V1Route, token: Option<&str>) -> Request<Body> {
    let path = example_path(rule);
    match example_body(rule) {
        Some(body) => v1_request_with_body(rule.method.clone(), &path, token, body),
        None => v1_request(rule.method.clone(), &path, token),
    }
}

/// A request with this JSON body, with this token when one is given.
pub fn v1_request_with_body(
    method: Method,
    path: &str,
    token: Option<&str>,
    body: String,
) -> Request<Body> {
    let mut request = v1_request(method, path, token);
    let content_type = "application/json".parse().expect("the type is a header");
    request.headers_mut().insert(CONTENT_TYPE, content_type);
    *request.body_mut() = Body::from(body);
    request
}

/// Every answer is JSON with `data` or `error` and never both, a list also has `next_cursor`, an error has
/// only its own keys, and no answer sets a cookie or lets another site read it. Without an envelope are
/// the published format of a patch, whole, and a 304, which is empty.
pub fn assert_v1_answer(answer: &Answer, case: &str) {
    assert_eq!(answer.header(SET_COOKIE), None, "{case}");
    for name in answer.headers.keys() {
        assert!(
            !name.as_str().starts_with("access-control-"),
            "{case}: {name}"
        );
    }
    if answer.status == StatusCode::NOT_MODIFIED {
        assert!(answer.body.is_empty(), "{case}");
        return;
    }
    assert_eq!(
        answer.header(CONTENT_TYPE),
        Some("application/json"),
        "{case}"
    );
    if answer.status == StatusCode::OK && answer.body == SCHEMA_PATCH_CONTRACT.as_bytes() {
        return;
    }
    let body = answer.json();
    let mut keys: Vec<&String> = body.as_object().expect("an object").keys().collect();
    keys.sort_unstable();
    if answer.status.is_success() {
        let expected_keys: &[&str] = if body["data"].is_array() {
            &["data", "next_cursor"]
        } else {
            &["data"]
        };
        assert_eq!(keys, expected_keys, "{case}");
        return;
    }
    assert_eq!(keys, ["error"], "{case}");
    let error = body["error"].as_object().expect("the error is an object");
    let mut error_keys: Vec<&str> = error.keys().map(String::as_str).collect();
    error_keys.sort_unstable();
    // Where an input goes wrong is told when it is known.
    if error["code"] == "invalid_schema" {
        error_keys.retain(|key| !["line", "column", "op_index"].contains(key));
    }
    let expected_keys: &[&str] = if error["code"] == "invalid_fields" {
        &["code", "fields", "message"]
    } else {
        &["code", "message"]
    };
    assert_eq!(error_keys, expected_keys, "{case}");
    assert!(error["message"].is_string(), "{case}");
}
