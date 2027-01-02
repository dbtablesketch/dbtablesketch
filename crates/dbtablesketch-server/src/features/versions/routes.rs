//! The version endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{delete_version, list_versions, read_version, tag_version};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// The largest body tagging a version takes: 64 KiB, well above the longest name and note, since
/// the document is never sent (VH-01.3).
pub const TAG_BODY_LIMIT_BYTES: usize = 64 * 1024;

/// `POST` (VH-01.3) and `GET /diagrams/{diagram_id}/versions` (VH-02.2), and `GET` (VH-03.3) and
/// `DELETE /diagrams/{diagram_id}/versions/{version_id}` (VH-02.3).
pub fn version_routes() -> Router<AppState> {
    DiagramRouter::from_rules(ROUTE_RULES)
        .route(Method::GET, "/versions", list_versions)
        .route_with_body_limit(Method::POST, "/versions", TAG_BODY_LIMIT_BYTES, tag_version)
        .route(Method::GET, "/versions/{version_id}", read_version)
        .route(Method::DELETE, "/versions/{version_id}", delete_version)
        .into_router()
}
