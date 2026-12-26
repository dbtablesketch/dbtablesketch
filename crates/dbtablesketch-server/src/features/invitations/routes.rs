//! The invitation endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;
use axum::routing::post;

use super::handlers::{
    accept_invitation, invite, list_invitations, read_invitation, revoke_invitation,
    sign_up_with_invitation,
};
use crate::features::teams::route_rules::{TEAM_ROUTE_RULES, TeamRouter};
use crate::state::AppState;

/// Making, listing and revoking invitations below one team (row B5), and what the person with a
/// link sends: `POST /invitations/read`, `/invitations/accept` and `/invitations/sign-up`.
pub fn invitation_routes() -> Router<AppState> {
    let one_team_routes = TeamRouter::from_team_rules(TEAM_ROUTE_RULES)
        .route(Method::GET, "/invitations", list_invitations)
        .route(Method::POST, "/invitations", invite)
        .route(
            Method::DELETE,
            "/invitations/{invitation_id}",
            revoke_invitation,
        )
        .into_router();
    Router::new()
        .merge(one_team_routes)
        .route("/invitations/read", post(read_invitation))
        .route("/invitations/accept", post(accept_invitation))
        .route("/invitations/sign-up", post(sign_up_with_invitation))
}
