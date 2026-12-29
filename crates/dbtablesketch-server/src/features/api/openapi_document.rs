//! The description of `/v1` (AP-11), written by hand. `tests/openapi_document.rs` compares it with the
//! table of the routes.

use axum::http::header::CONTENT_TYPE;
use axum::response::IntoResponse;

/// The OpenAPI 3.1 document, as the repository has it.
pub const OPENAPI_DOCUMENT: &str = include_str!("../../../openapi/v1.json");

/// `GET /v1/openapi.json` (AP-11.1): 200 with the document, for anybody and also while the API is
/// closed (AP-10.8).
pub async fn read_openapi_document() -> impl IntoResponse {
    ([(CONTENT_TYPE, "application/json")], OPENAPI_DOCUMENT)
}
