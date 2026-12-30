//! The one path of the protocol.

use std::sync::Arc;

use axum::Router;
use axum::extract::{DefaultBodyLimit, OriginalUri};
use axum::middleware::from_fn;
use rmcp::transport::streamable_http_server::session::never::NeverSessionManager;
use rmcp::transport::{StreamableHttpServerConfig, StreamableHttpService};

use super::revisions::refuse_other_revisions;
use super::server_handler::McpServerHandler;
use crate::error::AppError;
use crate::state::AppState;

/// The path agents connect to.
pub const MCP_PATH: &str = "/mcp";

/// The protocol, nested at [`MCP_PATH`]: every request stands alone and is answered with one JSON object
/// (MC-01.1). A path below it answers 404 as JSON, never the app's page. A body may be as large as a
/// diagram may (SV-05.8).
pub fn mcp_routes(state: &AppState) -> Router {
    // `rmcp` would answer only `localhost` otherwise, and this server is reached under any name.
    let config = StreamableHttpServerConfig::default()
        .with_legacy_session_mode(false)
        .with_json_response(true)
        .disable_allowed_hosts()
        .with_max_request_body_bytes(state.max_diagram_bytes);
    let handler = McpServerHandler::new(state.running_build.version_text());
    let protocol = StreamableHttpService::new(
        move || Ok(handler.clone()),
        Arc::new(NeverSessionManager::default()),
        config,
    );
    Router::new()
        .route_service("/", protocol)
        .fallback(unknown_mcp_path)
        .layer(from_fn(refuse_other_revisions))
        .layer(DefaultBodyLimit::max(state.max_diagram_bytes))
}

async fn unknown_mcp_path(OriginalUri(original_uri): OriginalUri) -> AppError {
    AppError::NotFound {
        message: format!("No MCP endpoint at {}", original_uri.path()),
    }
}
