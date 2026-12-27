//! The paths of discussions, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{add_message, start_thread};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// The largest body with a message, in bytes: 10,000 characters beyond the basic plane written as
/// escapes, 12 bytes each, and the ids.
pub const MAX_MESSAGE_BODY_BYTES: usize = 128 * 1024;

/// Starting a thread and answering in it, below a diagram (DS-01).
pub fn discussion_routes() -> Router<AppState> {
    DiagramRouter::from_rules(ROUTE_RULES)
        .route_with_body_limit(
            Method::POST,
            "/discussions",
            MAX_MESSAGE_BODY_BYTES,
            start_thread,
        )
        .route_with_body_limit(
            Method::POST,
            "/discussions/{thread_id}/messages",
            MAX_MESSAGE_BODY_BYTES,
            add_message,
        )
        .into_router()
}
