//! The paths of private embeds, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;
use axum::routing::get;

use super::handlers::{create_embed_token, read_embedded_diagram};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// `POST /diagrams/{diagram_id}/embed-tokens` for whoever can open the diagram (SH-05.4), and
/// `GET /embedded-diagrams/{diagram_id}`, the one route that takes such a token (SH-05.5).
pub fn embed_routes() -> Router<AppState> {
    DiagramRouter::from_rules(ROUTE_RULES)
        .route(Method::POST, "/embed-tokens", create_embed_token)
        .into_router()
        .route(
            "/embedded-diagrams/{diagram_id}",
            get(read_embedded_diagram),
        )
}
