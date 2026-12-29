//! The paths of API tokens, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;
use axum::routing::{delete, get};

use super::handlers::{
    create_api_token, list_own_api_tokens, list_team_api_tokens, revoke_own_api_token,
    revoke_team_api_token,
};
use crate::features::teams::route_rules::{TEAM_ROUTE_RULES, TeamRouter};
use crate::state::AppState;

/// One's own tokens at `/account/tokens` (row C3), and below one team those that open it (row B5).
pub fn api_token_routes() -> Router<AppState> {
    let one_team_routes = TeamRouter::from_team_rules(TEAM_ROUTE_RULES)
        .route(Method::GET, "/tokens", list_team_api_tokens)
        .route(Method::DELETE, "/tokens/{token_id}", revoke_team_api_token)
        .into_router();
    Router::new()
        .route(
            "/account/tokens",
            get(list_own_api_tokens).post(create_api_token),
        )
        .route("/account/tokens/{token_id}", delete(revoke_own_api_token))
        .merge(one_team_routes)
}
