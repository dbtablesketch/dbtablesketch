//! Steps of the tests that make diagrams with `POST /v1/diagrams` (AP-06).

use axum::http::{Method, StatusCode};
use serde_json::Value;

use super::sharing_server::{Answer, SharingServer};
use super::v1_requests::{assert_v1_answer, v1_request_with_body};

/// Where a new diagram is sent.
pub const CREATE_PATH: &str = "/v1/diagrams";

/// Sends the body and checks what every answer has.
pub async fn send_new_diagram(server: &SharingServer, token: &str, body: &Value) -> Answer {
    let request = v1_request_with_body(Method::POST, CREATE_PATH, Some(token), body.to_string());
    let answer = server.send_request(request).await;
    assert_v1_answer(&answer, CREATE_PATH);
    answer
}

/// The new diagram, once it is made.
pub async fn created(server: &SharingServer, token: &str, body: &Value) -> Value {
    let answer = send_new_diagram(server, token, body).await;
    assert_eq!(answer.status, StatusCode::CREATED, "{}", answer.json());
    answer.json()["data"].clone()
}

/// The error a body is refused with, once its status and code are the expected ones.
pub async fn refused(
    server: &SharingServer,
    token: &str,
    body: &Value,
    status: StatusCode,
    code: &str,
) -> Value {
    let answer = send_new_diagram(server, token, body).await;
    let case: String = body.to_string().chars().take(200).collect();
    assert_eq!(answer.status, status, "{case}: {}", answer.json());
    assert_eq!(answer.error_code(), code, "{case}");
    answer.json()["error"].clone()
}

/// The id of a diagram as `/v1` answers it.
pub fn id_of(diagram: &Value) -> &str {
    diagram["id"].as_str().expect("a diagram has an id")
}

/// How many diagrams the server has, of everybody.
pub async fn diagram_count(server: &SharingServer) -> i64 {
    server
        .database
        .count("SELECT COUNT(*) FROM diagrams", &[])
        .await
}

/// The diagram as the editor opens it for a signed-in person.
pub async fn opened_in_editor(
    server: &SharingServer,
    session_token: &str,
    diagram_id: &str,
) -> Value {
    let path = format!("/api/diagrams/{diagram_id}");
    let answer = server
        .send(Method::GET, &path, None, Some(session_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}
