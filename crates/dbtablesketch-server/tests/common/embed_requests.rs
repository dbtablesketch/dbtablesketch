//! The requests of private embeds: making a token and reading a diagram with it.

use axum::body::Body;
use axum::http::header::AUTHORIZATION;
use axum::http::{Method, Request, StatusCode};

use super::sharing_server::{Answer, SharingServer};

pub fn embed_tokens_path(diagram_id: &str) -> String {
    format!("/api/diagrams/{diagram_id}/embed-tokens")
}

/// The request of a frame, which has no cookie, with this token or without one.
pub fn embedded_diagram_request(diagram_id: &str, token: Option<&str>) -> Request<Body> {
    let mut request = Request::get(format!("/api/embedded-diagrams/{diagram_id}"));
    if let Some(token) = token {
        request = request.header(AUTHORIZATION, format!("Bearer {token}"));
    }
    request.body(Body::empty()).expect("the request is valid")
}

/// Asks for a token as the person of this session, which must be given.
pub async fn issue_embed_token(
    server: &SharingServer,
    diagram_id: &str,
    session_token: &str,
) -> String {
    let answer = server
        .send(
            Method::POST,
            &embed_tokens_path(diagram_id),
            None,
            Some(session_token),
        )
        .await;
    assert_eq!(answer.status, StatusCode::CREATED);
    answer.json()["token"]
        .as_str()
        .expect("the answer has the token")
        .to_owned()
}

pub async fn read_embedded(
    server: &SharingServer,
    diagram_id: &str,
    token: Option<&str>,
) -> Answer {
    server
        .send_request(embedded_diagram_request(diagram_id, token))
        .await
}
