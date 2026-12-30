//! The Model Context Protocol at `/mcp` (decision D31): what an agent reads and proposes, over the
//! services `/v1` calls. `rmcp` speaks the protocol; nothing here has a session or a stream.

pub mod arguments;
pub mod equal_calls;
pub mod marked_text;
pub mod revisions;
pub mod routes;
pub mod schema_link;
pub mod server_handler;
pub mod tool_answer;
pub mod tool_list;
pub mod tools;
