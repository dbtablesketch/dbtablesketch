//! What the server says of itself to an agent, and what it does when one asks.

use std::borrow::Cow;

use rmcp::model::{
    CallToolRequestParams, CallToolResponse, Implementation, ProtocolVersion, ServerCapabilities,
    ServerConfig,
};
use rmcp::service::RequestContext;
use rmcp::{ErrorData, RoleServer, ServerHandler};

use super::revisions::{NEWEST_REVISION_WITH_INITIALIZE, SPOKEN_REVISIONS};

/// The name agents and their programs show (MC-01.1).
pub const SERVER_NAME: &str = "DBTableSketch";

/// Answers the requests of the protocol. `rmcp` makes one for each request.
#[derive(Clone, Debug)]
pub struct McpServerHandler {
    server_version: String,
}

impl McpServerHandler {
    /// A handler of the server that runs this version.
    pub fn new(server_version: String) -> Self {
        Self { server_version }
    }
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

    async fn call_tool(
        &self,
        _call: CallToolRequestParams,
        _context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, ErrorData> {
        Err(ErrorData::invalid_params(
            "Unknown tool. Call tools/list for the names of the tools.",
            None,
        ))
    }
}
