//! The one path of the protocol, and who gets in.

use std::sync::Arc;

use axum::Router;
use axum::extract::{DefaultBodyLimit, FromRef, OriginalUri};
use axum::middleware::{from_fn, from_fn_with_state};
use rmcp::transport::streamable_http_server::session::never::NeverSessionManager;
use rmcp::transport::{StreamableHttpServerConfig, StreamableHttpService};

use super::revisions::refuse_other_revisions;
use super::server_handler::McpServerHandler;
use super::tool_list::{ToolList, tool_definitions};
use super::tools::registered_tools;
use crate::error::AppError;
use crate::features::api::closed_api::refuse_while_closed;
use crate::features::api::request_limit::RequestLimitService;
use crate::features::api::token_bearer::{TokenCheck, require_token};
use crate::features::api_tokens::api_token::ApiTokenScope;
use crate::features::api_tokens::service::ApiTokenService;
use crate::features::auth::guards::{refuse_cross_origin_requests, require_setup};
use crate::features::instance::service::InstanceSettingsService;
use crate::state::AppState;

/// The path agents connect to.
pub const MCP_PATH: &str = "/mcp";

/// The protocol, nested at [`MCP_PATH`]: every request stands alone and is answered with one JSON object
/// (MC-01.1). A path below it answers 404 as JSON, never the app's page, also without a token, so that a
/// client that looks for a sign-in there finds none (MC-05.2). A body may be as large as a diagram may
/// (SV-05.8).
///
/// In front of it stand the checks of `/v1`, for every method of HTTP and before anything of the body is
/// read: the origin (MC-01.5), setup, the admin's switch (MC-01.6), the token (MC-05.1) and the limit,
/// whose count is the one of `/v1` (MC-06.1). A token of any scope comes in, and each tool looks at the
/// scope it needs, see [`ToolList`]. The person is in the request's extensions, as a
/// [`TokenBearer`](crate::features::api::token_bearer::TokenBearer). While the admin allows it, a request
/// without a token comes in too and finds the one tool for anybody (MC-02.5).
pub fn mcp_routes(state: &AppState) -> Router {
    // `rmcp` would answer only `localhost` otherwise, and this server is reached under any name.
    let config = StreamableHttpServerConfig::default()
        .with_legacy_session_mode(false)
        .with_json_response(true)
        .disable_allowed_hosts()
        .with_max_request_body_bytes(state.max_diagram_bytes);
    let handler = McpServerHandler::new(
        state.running_build.version_text(),
        ToolList::new(tool_definitions(), &registered_tools(state)),
    );
    let protocol = StreamableHttpService::new(
        move || Ok(handler.clone()),
        Arc::new(NeverSessionManager::default()),
        config,
    );
    let token_check = TokenCheck {
        api_tokens: ApiTokenService::from_ref(state),
        needed_scope: ApiTokenScope::Read,
        can_allow_anonymous: true,
        request_limit: RequestLimitService::from_ref(state),
    };
    let instance_settings = InstanceSettingsService::from_ref(state);
    // The last layer is the first to see a request.
    Router::new()
        .route_service("/", protocol)
        .route_layer(from_fn(refuse_other_revisions))
        .route_layer(DefaultBodyLimit::max(state.max_diagram_bytes))
        .route_layer(from_fn_with_state(token_check, require_token))
        .route_layer(from_fn_with_state(instance_settings, refuse_while_closed))
        .fallback(unknown_mcp_path)
        .layer(from_fn_with_state(state.clone(), require_setup))
        .layer(from_fn_with_state(
            state.clone(),
            refuse_cross_origin_requests,
        ))
}

async fn unknown_mcp_path(OriginalUri(original_uri): OriginalUri) -> AppError {
    AppError::NotFound {
        message: format!("No MCP endpoint at {}", original_uri.path()),
    }
}
