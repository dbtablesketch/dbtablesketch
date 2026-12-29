//! The paths of `/v1`.

use axum::Router;
use axum::extract::{DefaultBodyLimit, OriginalUri};
use axum::http::Method;
use axum::middleware::from_fn_with_state;

use super::creating::create_diagram;
use super::handlers::{list_diagrams, read_diagram, read_schema, read_whole_document};
use super::openapi_document::read_openapi_document;
use super::proposals::{read_proposal, send_proposal};
use super::reference::{read_data_types, read_schema_patch_contract};
use super::route_rules::{
    DATA_TYPES_PATH, DIAGRAM_DOCUMENT_PATH, DIAGRAM_PROPOSALS_PATH, DIAGRAM_SCHEMA_PATH,
    DIAGRAMS_PATH, OPENAPI_DOCUMENT_PATH, PROPOSAL_PATH, SCHEMA_PATCH_CONTRACT_PATH,
    V1_ROUTE_RULES, V1Router,
};
use crate::error::AppError;
use crate::features::access::route_rules::DIAGRAM_PATH;
use crate::features::auth::guards::require_setup;
use crate::state::AppState;

/// The path everything of the API for programs is at or below.
pub const V1_PATH: &str = "/v1";

/// The API for programs, nested at [`V1_PATH`]. A path no route takes answers 404 and another method
/// on one that a route takes 405, as JSON (AP-09.2); before setup every path answers `setup_required`.
/// There is no cross-origin check and no `Access-Control-` header: a browser sends no token by itself,
/// and no page of another site can read an answer (AP-09.5). A body may be as large as a diagram may
/// (SV-05.8).
pub fn v1_routes(state: &AppState) -> Router {
    V1Router::from_v1_rules(V1_ROUTE_RULES)
        .route_for_everybody(Method::GET, OPENAPI_DOCUMENT_PATH, read_openapi_document)
        .route_with_token(state, Method::GET, DIAGRAMS_PATH, list_diagrams)
        .route_with_token(state, Method::POST, DIAGRAMS_PATH, create_diagram)
        .route_with_token(state, Method::GET, DIAGRAM_PATH, read_diagram)
        .route_with_token(state, Method::GET, DIAGRAM_SCHEMA_PATH, read_schema)
        .route_with_token(
            state,
            Method::GET,
            DIAGRAM_DOCUMENT_PATH,
            read_whole_document,
        )
        .route_with_token(state, Method::GET, DATA_TYPES_PATH, read_data_types)
        .route_with_token(
            state,
            Method::GET,
            SCHEMA_PATCH_CONTRACT_PATH,
            read_schema_patch_contract,
        )
        .route_with_token(state, Method::POST, DIAGRAM_PROPOSALS_PATH, send_proposal)
        .route_with_token(state, Method::GET, PROPOSAL_PATH, read_proposal)
        .into_router()
        .method_not_allowed_fallback(method_not_allowed)
        .fallback(unknown_v1_path)
        .layer(DefaultBodyLimit::max(state.max_diagram_bytes))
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
