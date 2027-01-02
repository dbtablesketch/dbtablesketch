//! The grant endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{
    leave_diagram, read_access_list, remove_group_grant, remove_user_grant, set_group_grant,
    set_user_grant,
};
use crate::features::access::route_rules::{DiagramRouter, ROUTE_RULES};
use crate::state::AppState;

/// The list of who has access (TM-04.3), `PUT` and `DELETE` of a person's and of a user group's grant
/// on a diagram (TM-04.1), and leaving it as a guest (TM-06.4).
pub fn grant_routes() -> Router<AppState> {
    DiagramRouter::from_rules(ROUTE_RULES)
        .route(Method::GET, "/access", read_access_list)
        .route(Method::DELETE, "/access/me", leave_diagram)
        .route(Method::PUT, "/access/users/{user_id}", set_user_grant)
        .route(Method::DELETE, "/access/users/{user_id}", remove_user_grant)
        .route(Method::PUT, "/access/groups/{group_id}", set_group_grant)
        .route(
            Method::DELETE,
            "/access/groups/{group_id}",
            remove_group_grant,
        )
        .into_router()
}
