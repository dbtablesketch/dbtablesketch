//! What each tool of `mcp/tools.json` does.

pub mod dialect_rules;

use std::sync::Arc;

use super::tool_list::McpTool;
use dialect_rules::DialectRulesTool;

/// Every tool there is. A new one is one more line here.
pub fn registered_tools() -> Vec<Arc<dyn McpTool>> {
    vec![Arc::new(DialectRulesTool)]
}
