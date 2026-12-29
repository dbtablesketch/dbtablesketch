//! The paths of `/v1`.

use axum::Router;
use axum::extract::{FromRef, OriginalUri};
use axum::http::Method;
use axum::middleware::from_fn_with_state;

use super::handlers::{list_diagrams, read_diagram};
use super::route_rules::{DIAGRAMS_PATH, V1_ROUTE_RULES, V1Router};
use crate::error::AppError;
use crate::features::access::route_rules::DIAGRAM_PATH;
use crate::features::api_tokens::service::ApiTokenService;
use crate::features::auth::guards::require_setup;
use crate::state::AppState;

/// The path everything of the API for programs is at or below.
pub const V1_PATH: &str = "/v1";

/// The API for programs, nested at [`V1_PATH`]. A path no route takes answers 404 and another method
/// on one that a route takes 405, as JSON (AP-09.2); before setup every path answers `setup_required`.
/// There is no cross-origin check and no `Access-Control-` header: a browser sends no token by itself,
/// and no page of another site can read an answer (AP-09.5).
pub fn v1_routes(state: &AppState) -> Router {
    let api_tokens = ApiTokenService::from_ref(state);
    V1Router::from_v1_rules(V1_ROUTE_RULES)
        .route_with_token(&api_tokens, Method::GET, DIAGRAMS_PATH, list_diagrams)
        .route_with_token(&api_tokens, Method::GET, DIAGRAM_PATH, read_diagram)
        .into_router()
        .method_not_allowed_fallback(method_not_allowed)
        .fallback(unknown_v1_path)
        .layer(from_fn_with_state(state.clone(), require_setup))
        .with_state(state.clone())
}

async fn method_not_allowed() -> AppError {
    AppError::MethodNotAllowed
}

async fn unknown_v1_path(OriginalUri(original_uri): OriginalUri) -> AppError {
    AppError::NotFound {
        message: format!("No API endpoint at {}", original_uri.path()),
    }
}
