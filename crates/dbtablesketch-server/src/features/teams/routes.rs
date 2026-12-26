//! The team endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;
use axum::routing::get;

use super::handlers::{
    change_role, create_team, leave_team, list_members, list_teams, read_team, remove_member,
    rename_team,
};
use super::route_rules::{TEAM_ROUTE_RULES, TeamRouter};
use crate::state::AppState;

/// `POST` and `GET /teams` (TM-01.1), and below one team what [`TEAM_ROUTE_RULES`] lists.
pub fn team_routes() -> Router<AppState> {
    let one_team_routes = TeamRouter::from_team_rules(TEAM_ROUTE_RULES)
        .route(Method::GET, "", read_team)
        .route(Method::PATCH, "", rename_team)
        .route(Method::GET, "/members", list_members)
        .route(Method::DELETE, "/members/me", leave_team)
        .route(Method::PATCH, "/members/{user_id}", change_role)
        .route(Method::DELETE, "/members/{user_id}", remove_member)
        .into_router();
    Router::new()
        .route("/teams", get(list_teams).post(create_team))
        .merge(one_team_routes)
}
