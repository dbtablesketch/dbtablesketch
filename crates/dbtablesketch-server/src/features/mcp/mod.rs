//! The Model Context Protocol at `/mcp` (decision D31): what an agent reads and proposes, over the
//! services `/v1` calls. `rmcp` speaks the protocol; nothing here has a session or a stream.

pub mod revisions;
pub mod routes;
pub mod server_handler;
