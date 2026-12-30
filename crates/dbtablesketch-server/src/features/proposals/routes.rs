//! The paths of proposals in the app, merged into the API at `/api`. Programs have their own in `/v1`
//! (`features/api/proposals.rs`), which decide nothing (PR-07.2).

use axum::Router;
use axum::http::Method;

use super::handlers::{
    apply_proposal, decline_proposal, delete_proposal, list_proposals, read_proposal,
    reopen_proposal,
};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// The largest body with a reason, in bytes: far more than its 500 characters take as escapes, so that
/// one that is only too long hears so.
pub const MAX_DECLINE_BODY_BYTES: usize = 64 * 1024;

/// The largest body of an apply, in bytes: far more than an id and a digest take.
pub const MAX_APPLY_BODY_BYTES: usize = 4 * 1024;

/// The proposals of a diagram, below it (PR-02.1, PR-04.1, PR-04.5, PR-04.6, PR-06.3).
pub fn proposal_routes() -> Router<AppState> {
    DiagramRouter::from_rules(ROUTE_RULES)
        .route(Method::GET, "/proposals", list_proposals)
        .route(Method::GET, "/proposals/{proposal_id}", read_proposal)
        .route(Method::DELETE, "/proposals/{proposal_id}", delete_proposal)
        .route_with_body_limit(
            Method::POST,
            "/proposals/{proposal_id}/apply",
            MAX_APPLY_BODY_BYTES,
            apply_proposal,
        )
        .route_with_body_limit(
            Method::POST,
            "/proposals/{proposal_id}/decline",
            MAX_DECLINE_BODY_BYTES,
            decline_proposal,
        )
        .route(
            Method::POST,
            "/proposals/{proposal_id}/reopen",
            reopen_proposal,
        )
        .into_router()
}
