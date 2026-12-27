//! The path of the live connection, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::open_live_connection;
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// `GET /diagrams/{diagram_id}/live` (RT-04.1).
pub fn live_routes() -> Router<AppState> {
    DiagramRouter::from_rules(ROUTE_RULES)
        .route(Method::GET, "/live", open_live_connection)
        .into_router()
}
