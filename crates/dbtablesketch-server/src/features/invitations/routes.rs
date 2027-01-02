//! The invitation endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;
use axum::routing::post;

use super::handlers::{
    accept_invitation, invite_to_diagram, invite_to_instance, invite_to_team,
    list_instance_invitations, list_team_invitations, read_invitation, revoke_diagram_invitation,
    revoke_instance_invitation, revoke_team_invitation, send_diagram_invitation_again,
    send_instance_invitation_again, send_team_invitation_again, sign_up_with_invitation,
};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::features::teams::route_rules::{TEAM_ROUTE_RULES, TeamRouter};
use crate::state::AppState;

/// Making, listing, revoking and sending again invitations below one team (row B5), the same below one
/// diagram (row A4, listed with who has access) and for the instance (row C2), and what the person with
/// a link sends: `POST /invitations/read`, `/invitations/accept` and `/invitations/sign-up`.
pub fn invitation_routes() -> Router<AppState> {
    let one_team_routes = TeamRouter::from_team_rules(TEAM_ROUTE_RULES)
        .route(Method::GET, "/invitations", list_team_invitations)
        .route(Method::POST, "/invitations", invite_to_team)
        .route(
            Method::DELETE,
            "/invitations/{invitation_id}",
            revoke_team_invitation,
        )
        .route(
            Method::POST,
            "/invitations/{invitation_id}/send-again",
            send_team_invitation_again,
        )
        .into_router();
    let one_diagram_routes = DiagramRouter::from_rules(ROUTE_RULES)
        .route(Method::POST, "/invitations", invite_to_diagram)
        .route(
            Method::DELETE,
            "/invitations/{invitation_id}",
            revoke_diagram_invitation,
        )
        .route(
            Method::POST,
            "/invitations/{invitation_id}/send-again",
            send_diagram_invitation_again,
        )
        .into_router();
    let instance_routes = InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/invitations", list_instance_invitations)
        .route(Method::POST, "/invitations", invite_to_instance)
        .route(
            Method::DELETE,
            "/invitations/{invitation_id}",
            revoke_instance_invitation,
        )
        .route(
            Method::POST,
            "/invitations/{invitation_id}/send-again",
            send_instance_invitation_again,
        )
        .into_router();
    Router::new()
        .merge(one_team_routes)
        .merge(one_diagram_routes)
        .merge(instance_routes)
        .route("/invitations/read", post(read_invitation))
        .route("/invitations/accept", post(accept_invitation))
        .route("/invitations/sign-up", post(sign_up_with_invitation))
}
