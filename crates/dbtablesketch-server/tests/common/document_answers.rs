//! What the owner of the library reads that is made from its document, for the tests that something else than
//! the document is not in it (DS-01.5, PR-01.5).

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, DATE};
use axum::http::{Method, Request, StatusCode};
use serde_json::Value;

use super::sharing_server::{Answer, FAKE_WEBP, SharingServer, diagram_path};

/// Everything the owner reads that is made from the document, with its name for the messages.
pub async fn answers_from_the_document(
    server: &SharingServer,
    version_id: &str,
) -> Vec<(&'static str, Answer)> {
    let mut answers = Vec::new();
    for (name, path) in [
        ("the diagram", diagram_path()),
        ("the list", "/api/diagrams".to_owned()),
        ("the thumbnail", format!("{}/thumbnail", diagram_path())),
        ("the versions", format!("{}/versions", diagram_path())),
        (
            "a version",
            format!("{}/versions/{version_id}", diagram_path()),
        ),
    ] {
        let mut answer = server
            .send(Method::GET, &path, None, Some(&server.owner_token))
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{name}");
        answer.headers.remove(DATE);
        answers.push((name, answer));
    }
    answers
}

pub async fn upload_thumbnail(server: &SharingServer) {
    let request = Request::put(format!("{}/thumbnail?revision=1", diagram_path()))
        .header(CONTENT_TYPE, "image/webp")
        .header(
            COOKIE,
            format!("dbtablesketch_session={}", server.owner_token),
        )
        .body(Body::from(FAKE_WEBP))
        .expect("the request is valid");
    let uploaded = server.send_request(request).await;
    assert_eq!(uploaded.status, StatusCode::NO_CONTENT);
}

/// The document of a version as the owner reads it.
pub async fn version_document(server: &SharingServer, version_id: &str) -> Value {
    let path = format!("{}/versions/{version_id}", diagram_path());
    let answer = server
        .send(Method::GET, &path, None, Some(&server.owner_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    let document = answer.json()["document"].clone();
    assert!(document.is_object(), "the answer has the document");
    document
}
