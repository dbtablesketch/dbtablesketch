//! `get_diagram_link` (MC-03.4): where a diagram opens, by the rules of `/v1` (AP-03.2).

use async_trait::async_trait;
use axum::extract::FromRef;

use super::named_diagram::{PATHS_SENTENCE, find_diagram, take_diagram_id};
use crate::error::AppError;
use crate::features::api::dto::{PublicAddresses, V1DiagramBody};
use crate::features::api::token_bearer::TokenBearer;
use crate::features::diagrams::service::DiagramService;
use crate::features::mcp::arguments::Arguments;
use crate::features::mcp::marked_text::{AnswerMark, LONGEST_SHOWN_NAME, quoted, shortened};
use crate::features::mcp::tool_answer::ToolFailure;
use crate::features::mcp::tool_list::McpTool;
use crate::state::AppState;

const PUBLIC_SENTENCE: &str = "This diagram is public: anybody with the shared link can look at it. The \
    embed address is for the src of an iframe, and the Markdown link for a README. Only people with \
    access can open the editor's address.";

const PRIVATE_SENTENCE: &str = "This diagram is private: only people with access can open this address, \
    and there is no shared link. A person can make it public under Share in the editor.";

/// The tool, over the service of `/v1`.
pub struct DiagramLinkTool {
    diagram_service: DiagramService,
    public_addresses: PublicAddresses,
}

impl DiagramLinkTool {
    /// The tool of this server.
    pub fn new(state: &AppState) -> Self {
        Self {
            diagram_service: DiagramService::from_ref(state),
            public_addresses: PublicAddresses::from_ref(state),
        }
    }

    fn links_text(&self, diagram: &V1DiagramBody) -> Result<String, AppError> {
        let name = shortened(&diagram.name, LONGEST_SHOWN_NAME);
        let mut lines = vec![
            format!("- name: {}", quoted(&name)),
            format!("- editor: {}", diagram.url),
        ];
        let sentence = match (&diagram.share_url, &diagram.embed_url) {
            (Some(share_url), Some(embed_url)) => {
                lines.push(format!("- shared link: {share_url}"));
                lines.push(format!("- embed address: {embed_url}"));
                lines.push(format!(
                    "- Markdown link: {}",
                    markdown_link(&name, share_url)
                ));
                PUBLIC_SENTENCE
            }
            _ => PRIVATE_SENTENCE,
        };
        let marked = AnswerMark::random()?.around(&lines.join("\n"))?;
        let mut paragraphs = vec![sentence, marked.trim_end()];
        if self.public_addresses.are_paths() {
            paragraphs.push(PATHS_SENTENCE);
        }
        Ok(paragraphs.join("\n\n"))
    }
}

#[async_trait]
impl McpTool for DiagramLinkTool {
    fn name(&self) -> &'static str {
        "get_diagram_link"
    }

    async fn answer(
        &self,
        bearer: TokenBearer,
        mut arguments: Arguments,
    ) -> Result<String, ToolFailure> {
        let diagram_id = take_diagram_id(&mut arguments);
        let diagram_id = arguments.finish(diagram_id)?;
        let entry = find_diagram(&self.diagram_service, &bearer, &diagram_id).await?;
        let diagram = V1DiagramBody::from_entry(entry, &self.public_addresses)?;
        Ok(self.links_text(&diagram)?)
    }
}

/// The link as Share > Copy as Markdown writes it (SH-04.1): the name on one line, with the characters
/// escaped that would end it.
fn markdown_link(name: &str, address: &str) -> String {
    let lines = name.split(['\r', '\n']).map(str::trim);
    let one_line = lines
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    let mut link_text = String::with_capacity(one_line.len());
    for character in one_line.chars() {
        if matches!(character, '[' | ']' | '\\') {
            link_text.push('\\');
        }
        link_text.push(character);
    }
    format!("[{link_text}]({address})")
}

#[cfg(test)]
mod tests {
    use super::markdown_link;

    // AC: MC-03.4
    #[test]
    fn mc_03_4_a_name_does_not_end_the_markdown_link() {
        for (name, link_text) in [
            ("orders [v2]", r"orders \[v2\]"),
            ("a\\b", r"a\\b"),
            ("]( [x](y)", r"\]( \[x\](y)"),
            ("Online\r\n\r\nshop", "Online shop"),
            ("Größe (v2) & more", "Größe (v2) & more"),
        ] {
            assert_eq!(
                markdown_link(name, "/s/abc"),
                format!("[{link_text}](/s/abc)")
            );
        }
    }
}
