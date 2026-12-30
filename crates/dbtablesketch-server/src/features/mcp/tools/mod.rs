//! What each tool of `mcp/tools.json` does.

pub mod create_diagram;
pub mod diagram_link;
pub mod diagram_list;
pub mod dialect_rules;
pub mod named_diagram;
pub mod proposal_status;
pub mod proposal_text;
pub mod propose_changes;
pub mod schema;
pub mod schema_input;
pub mod visualize_schema;

use std::sync::Arc;

use super::tool_list::McpTool;
use crate::state::AppState;
use create_diagram::CreateDiagramTool;
use diagram_link::DiagramLinkTool;
use diagram_list::DiagramListTool;
use dialect_rules::DialectRulesTool;
use proposal_status::ProposalStatusTool;
use propose_changes::ProposeChangesTool;
use schema::SchemaTool;
use visualize_schema::VisualizeSchemaTool;

/// Every tool there is, with what it needs of the server. A new one is one more line here.
pub fn registered_tools(state: &AppState) -> Vec<Arc<dyn McpTool>> {
    vec![
        Arc::new(VisualizeSchemaTool::new(state)),
        Arc::new(DiagramListTool::new(state)),
        Arc::new(SchemaTool::new(state)),
        Arc::new(DiagramLinkTool::new(state)),
        Arc::new(DialectRulesTool),
        Arc::new(ProposalStatusTool::new(state)),
        Arc::new(CreateDiagramTool::new(state)),
        Arc::new(ProposeChangesTool::new(state)),
    ]
}
