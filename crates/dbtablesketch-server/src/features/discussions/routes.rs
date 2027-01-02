//! The paths of discussions, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{
    add_message, attach_thread, change_message, delete_message, delete_thread,
    list_mentionable_people, list_threads, mark_all_read, mark_thread_read, read_summary,
    read_thread, set_thread_status, start_thread,
};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// The largest body with a message, in bytes: 10,000 characters beyond the basic plane written as
/// escapes, 12 bytes each, and the ids.
pub const MAX_MESSAGE_BODY_BYTES: usize = 128 * 1024;

/// The discussions of a diagram, below it (DS-01, DS-02.6, DS-03 to DS-06, DS-09.2). `summary`, `people` and
/// `read` go before `{thread_id}`, and none is a UUID, so no thread is ever behind them.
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
        .route_with_body_limit(
            Method::PUT,
            "/discussions/{thread_id}/messages/{message_id}",
            MAX_MESSAGE_BODY_BYTES,
            change_message,
        )
        .route(
            Method::DELETE,
            "/discussions/{thread_id}/messages/{message_id}",
            delete_message,
        )
        .route(Method::DELETE, "/discussions/{thread_id}", delete_thread)
        .route(Method::GET, "/discussions", list_threads)
        .route(Method::GET, "/discussions/summary", read_summary)
        .route(Method::GET, "/discussions/people", list_mentionable_people)
        .route(Method::PUT, "/discussions/read", mark_all_read)
        .route(Method::GET, "/discussions/{thread_id}", read_thread)
        .route(
            Method::PUT,
            "/discussions/{thread_id}/read",
            mark_thread_read,
        )
        .route(
            Method::PUT,
            "/discussions/{thread_id}/status",
            set_thread_status,
        )
        .route(
            Method::PUT,
            "/discussions/{thread_id}/anchor",
            attach_thread,
        )
        .into_router()
}
