//! What the server says of itself to an agent, and what it does when one asks.

use std::borrow::Cow;

use axum::http::request::Parts;
use rmcp::handler::server::common::reject_cursor;
use rmcp::model::{
    CacheScope, CallToolRequestParams, CallToolResponse, CustomRequest, CustomResult, ErrorCode,
    Implementation, ListToolsResult, PaginatedRequestParams, ProtocolVersion, ServerCapabilities,
    ServerConfig,
};
use rmcp::service::RequestContext;
use rmcp::{ErrorData, RoleServer, ServerHandler};

use super::revisions::{INITIALIZE_METHOD, NEWEST_REVISION_WITH_INITIALIZE, SPOKEN_REVISIONS};
use super::tool_answer::tool_answer;
use super::tool_list::ToolList;
use crate::error::INTERNAL_ERROR_MESSAGE;
use crate::features::api::token_bearer::TokenBearer;

/// The name agents and their programs show (MC-01.1).
pub const SERVER_NAME: &str = "DBTableSketch";

/// How long a program may keep the list of the tools. It changes only with the version of the server.
const TOOL_LIST_FRESH_MILLISECONDS: u64 = 5 * 60 * 1000;

/// Answers the requests of the protocol. `rmcp` makes one for each request.
#[derive(Clone)]
pub struct McpServerHandler {
    server_version: String,
    tool_list: ToolList,
}

impl McpServerHandler {
    /// A handler of the server that runs this version and offers these tools.
    pub fn new(server_version: String, tool_list: ToolList) -> Self {
        Self {
            server_version,
            tool_list,
        }
    }
}

/// Whom the request acts for, as the check in front of `rmcp` left it.
fn bearer_of(context: &RequestContext<RoleServer>) -> Result<&TokenBearer, ErrorData> {
    let request_parts = context.extensions.get::<Parts>();
    request_parts
        .and_then(|parts| parts.extensions.get::<TokenBearer>())
        .ok_or_else(|| {
            tracing::error!("a request to /mcp came in without a token check");
            ErrorData::internal_error(INTERNAL_ERROR_MESSAGE, None)
        })
}

/// What is not offered keeps the answer of `rmcp`, an unknown method: prompts, resources,
/// `subscriptions/listen`, whose answer would be a stream, and the rest.
impl ServerHandler for McpServerHandler {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_protocol_version(NEWEST_REVISION_WITH_INITIALIZE)
            .with_server_info(Implementation::new(
                SERVER_NAME,
                self.server_version.clone(),
            ))
    }

    fn supported_protocol_versions(&self) -> Cow<'static, [ProtocolVersion]> {
        Cow::Borrowed(SPOKEN_REVISIONS)
    }

    /// The tools the token may call, on one page. Another token may get another list, so no cache may
    /// share it (MC-07.2).
    async fn list_tools(
        &self,
        page: Option<PaginatedRequestParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<ListToolsResult, ErrorData> {
        reject_cursor(page.as_ref())?;
        let tools = self.tool_list.listed_for(bearer_of(&context)?.scope);
        Ok(ListToolsResult::with_all_items(tools)
            .with_ttl_ms(TOOL_LIST_FRESH_MILLISECONDS)
            .with_cache_scope(CacheScope::Private))
    }

    async fn call_tool(
        &self,
        call: CallToolRequestParams,
        context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, ErrorData> {
        let bearer = bearer_of(&context)?.clone();
        let arguments = call.arguments.unwrap_or_default();
        let Some(outcome) = self.tool_list.call(&call.name, bearer, arguments).await else {
            return Err(ErrorData::invalid_params(
                "Unknown tool. Call tools/list for the names of the tools.",
                None,
            ));
        };
        tool_answer(&call.name, outcome).map(Into::into)
    }

    /// A method nobody here knows. `rmcp` also hands over `initialize` with parameters of another form,
    /// which is told so: a client would take an unknown method for a server without it (MC-01.4).
    async fn on_custom_request(
        &self,
        request: CustomRequest,
        _context: RequestContext<RoleServer>,
    ) -> Result<CustomResult, ErrorData> {
        if request.method == INITIALIZE_METHOD {
            return Err(ErrorData::invalid_params(
                "The parameters are wrong. Send protocolVersion, capabilities and clientInfo with initialize.",
                None,
            ));
        }
        Err(ErrorData::new(
            ErrorCode::METHOD_NOT_FOUND,
            "Unknown method. This server has tools only: call tools/list or tools/call.",
            None,
        ))
    }
}
