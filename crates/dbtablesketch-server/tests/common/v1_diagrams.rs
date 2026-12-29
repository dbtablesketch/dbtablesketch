//! Steps of the tests that read whole diagrams at `/v1`: the repository's own diagrams, stored through
//! the API as their owner stores them.

use std::fs;
use std::path::Path;

use axum::http::{Method, StatusCode};
use serde_json::Value;

use super::sharing_server::SharingServer;

/// The diagram that uses every field of the format.
pub const EVERY_FIELD_PATH: &str = "packages/file-format/fixtures/valid/every-field.dbts.json";

/// Reads a file by its path from the repository's root.
pub fn read_repository_file(relative_path: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(relative_path);
    fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

/// Reads a JSON file by its path from the repository's root.
pub fn read_repository_json(relative_path: &str) -> Value {
    serde_json::from_str(&read_repository_file(relative_path)).expect("the file is JSON")
}

/// Where `/v1` answers the schema of this document.
pub fn schema_path(document: &Value) -> String {
    let id = document["id"].as_str().expect("a document has an id");
    format!("/v1/diagrams/{id}/schema")
}

/// Stores the document as a diagram of the owner's.
pub async fn create_diagram(server: &SharingServer, document: &Value) {
    let body = document.to_string();
    let owner_token = Some(server.owner_token.as_str());
    let created = server
        .send(Method::POST, "/api/diagrams", Some(&body), owner_token)
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
}

/// Deletes it again.
pub async fn delete_diagram(server: &SharingServer, document: &Value) {
    let path = format!(
        "/api/diagrams/{}",
        document["id"].as_str().expect("a document has an id")
    );
    let owner_token = Some(server.owner_token.as_str());
    let deleted = server.send(Method::DELETE, &path, None, owner_token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
}
