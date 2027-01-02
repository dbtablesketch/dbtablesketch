//! The team endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;
use axum::routing::get;

use super::groups::handlers::{
    add_group_member, change_group, create_group, delete_group, list_groups, remove_group_member,
};
use super::handlers::{
    add_claim_value, change_role, create_team, delete_team, leave_team, list_claim_values,
    list_members, list_teams, read_team, remove_claim_value, remove_member, rename_team,
};
use super::route_rules::{TEAM_ROUTE_RULES, TeamRouter};
use crate::state::AppState;

/// `POST` and `GET /teams` (TM-01.1), and below one team what [`TEAM_ROUTE_RULES`] lists.
pub fn team_routes() -> Router<AppState> {
    let one_team_routes = TeamRouter::from_team_rules(TEAM_ROUTE_RULES)
        .route(Method::GET, "", read_team)
        .route(Method::PATCH, "", rename_team)
        .route(Method::DELETE, "", delete_team)
        .route(Method::GET, "/members", list_members)
        .route(Method::DELETE, "/members/me", leave_team)
        .route(Method::PATCH, "/members/{user_id}", change_role)
        .route(Method::DELETE, "/members/{user_id}", remove_member)
        .route(Method::GET, "/claim-values", list_claim_values)
        .route(Method::POST, "/claim-values", add_claim_value)
        .route(Method::DELETE, "/claim-values", remove_claim_value)
        .route(Method::GET, "/groups", list_groups)
        .route(Method::POST, "/groups", create_group)
        .route(Method::PATCH, "/groups/{group_id}", change_group)
        .route(Method::DELETE, "/groups/{group_id}", delete_group)
        .route(
            Method::PUT,
            "/groups/{group_id}/members/{user_id}",
            add_group_member,
        )
        .route(
            Method::DELETE,
            "/groups/{group_id}/members/{user_id}",
            remove_group_member,
        )
        .into_router();
    Router::new()
        .route("/teams", get(list_teams).post(create_team))
        .merge(one_team_routes)
}
