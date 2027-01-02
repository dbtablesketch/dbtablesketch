//! `visualize_schema` (MC-02): a schema an agent wrote becomes a link that opens it as a diagram. It is read
//! first, as the app will read it, so the agent hears what is wrong before a person opens the link. Nothing
//! of it is stored or logged.

use async_trait::async_trait;
use axum::extract::FromRef;
use dbtablesketch_core::model::Dialect;

use super::schema_input::take_diagram_order;
use crate::error::AppError;
use crate::features::api::creating::making_error;
use crate::features::api::dto::PublicAddresses;
use crate::features::api::token_bearer::TokenBearer;
use crate::features::diagram_making::MadeDiagram;
use crate::features::diagram_making::service::DiagramMakingService;
use crate::features::mcp::arguments::Arguments;
use crate::features::mcp::marked_text::AnswerMark;
use crate::features::mcp::schema_link::SchemaLink;
use crate::features::mcp::tool_answer::ToolFailure;
use crate::features::mcp::tool_list::{McpTool, ToolForAnybody};
use crate::state::AppState;

/// The most lines of the input that an answer names.
const MOST_NAMED_LINES: usize = 10;

/// Behind a link that is a path, since the server never guesses its address from a request.
const PATH_SENTENCE: &str = "This is only the path of the link, since the admin of this server has not set \
    its public address: ask them to set DBTABLESKETCH_PUBLIC_URL. Until then, put the address the person \
    opens this server at in front of it.";

/// The tool, over the imports of `/v1`.
pub struct VisualizeSchemaTool {
    diagram_making: DiagramMakingService,
    public_addresses: PublicAddresses,
}

impl VisualizeSchemaTool {
    /// The tool of this server.
    pub fn new(state: &AppState) -> Self {
        Self {
            diagram_making: DiagramMakingService::from_ref(state),
            public_addresses: PublicAddresses::from_ref(state),
        }
    }
}

#[async_trait]
impl McpTool for VisualizeSchemaTool {
    fn name(&self) -> &'static str {
        "visualize_schema"
    }

    async fn answer(&self, _: TokenBearer, arguments: Arguments) -> Result<String, ToolFailure> {
        self.answer_anybody(arguments).await
    }

    fn for_anybody(&self) -> Option<&dyn ToolForAnybody> {
        Some(self)
    }
}

#[async_trait]
impl ToolForAnybody for VisualizeSchemaTool {
    async fn answer_anybody(&self, mut arguments: Arguments) -> Result<String, ToolFailure> {
        let order = take_diagram_order(&mut arguments)?;
        let order = arguments.finish(order)?;
        order.input.check_size().map_err(making_error)?;
        // Before the schema is read, so that nobody takes the server's time for a link they cannot get.
        let link = SchemaLink::new(&self.public_addresses.start_page(), &order.input)?;
        let made = self
            .diagram_making
            .make_without_storing(order)
            .await
            .map_err(making_error)?;
        let address = link.for_dialect(made.dialect)?;
        Ok(link_text(
            &address,
            made.dialect,
            made.counts.tables,
            left_out_sentence(&made),
            self.public_addresses.are_paths(),
        )?)
    }
}

fn link_text(
    address: &str,
    dialect: Dialect,
    table_count: usize,
    left_out: Option<String>,
    is_path: bool,
) -> Result<String, AppError> {
    let tables = if table_count == 1 { "table" } else { "tables" };
    let mut paragraphs = vec![format!(
        "This link opens a diagram with {table_count} {tables} for {}. Give the person the whole link, \
         unchanged: the schema is in it. This server has stored nothing, and the person can save the \
         diagram once it is open.",
        dialect.display_name()
    )];
    paragraphs.extend(left_out);
    let marked = AnswerMark::random()?.around(&format!("- link: {address}"))?;
    paragraphs.push(marked.trim_end().to_owned());
    if is_path {
        paragraphs.push(PATH_SENTENCE.to_owned());
    }
    Ok(paragraphs.join("\n\n"))
}

/// Where the import left something out or changed it, without a word of the input; `None` when it took all.
fn left_out_sentence(made: &MadeDiagram) -> Option<String> {
    let warned = made.warnings.iter().map(|warning| warning.line);
    let skipped = made.skipped.iter().map(|skipped| skipped.line);
    let places: Vec<Option<u64>> = warned.chain(skipped).collect();
    if places.is_empty() {
        return None;
    }
    let mut lines: Vec<u64> = places.into_iter().flatten().collect();
    lines.sort_unstable();
    lines.dedup();
    Some(format!(
        "The diagram does not have everything as you wrote it{}. Check your input before you give the link.",
        lines_text(&lines)
    ))
}

fn lines_text(lines: &[u64]) -> String {
    if lines.is_empty() {
        return String::new();
    }
    let named: Vec<String> = lines
        .iter()
        .take(MOST_NAMED_LINES)
        .map(ToString::to_string)
        .collect();
    let unnamed_count = lines.len().saturating_sub(MOST_NAMED_LINES);
    let more = if unnamed_count > 0 {
        format!(" and {unnamed_count} more")
    } else {
        String::new()
    };
    format!(", see line {}{more}", named.join(", "))
}

#[cfg(test)]
mod tests {
    use dbtablesketch_core::export::LONGEST_AGENT_TEXT;

    use super::*;
    use crate::features::mcp::schema_link::LONGEST_LINK;

    // AC: MC-02.1
    #[test]
    fn mc_02_1_the_lines_that_were_not_kept_are_named_and_not_all_of_many() {
        assert_eq!(lines_text(&[]), "");
        assert_eq!(lines_text(&[2, 14]), ", see line 2, 14");
        let many: Vec<u64> = (1..=12).collect();
        assert_eq!(
            lines_text(&many),
            ", see line 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 2 more"
        );
    }

    // AC: MC-07.6
    #[test]
    fn mc_07_6_the_longest_link_fits_in_an_answer_with_all_that_is_said() {
        let lines: Vec<u64> = (10_000_000..11_000_000).collect();
        let text = link_text(
            &"a".repeat(LONGEST_LINK),
            Dialect::Postgresql,
            1_000_000,
            Some(format!("{} {}", lines_text(&lines), "a".repeat(120))),
            true,
        )
        .expect("a text");
        assert!(text.chars().count() <= LONGEST_AGENT_TEXT, "{}", text.len());
    }
}
