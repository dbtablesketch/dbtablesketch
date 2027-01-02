//! `list_diagrams` (MC-03.1): the page `/v1/diagrams` answers for the same token (AP-02).

use async_trait::async_trait;
use axum::extract::FromRef;
use dbtablesketch_core::export::LONGEST_AGENT_TEXT;
use serde_json::Value;

use super::named_diagram::{PATHS_SENTENCE, is_short_enough};
use crate::error::AppError;
use crate::features::api::cursor::{PageQuery, cursor_text};
use crate::features::api::dto::{PublicAddresses, V1DiagramBody};
use crate::features::api::token_bearer::TokenBearer;
use crate::features::diagrams::repository::DiagramPosition;
use crate::features::diagrams::service::{DiagramPage, DiagramService};
use crate::features::mcp::arguments::Arguments;
use crate::features::mcp::marked_text::{AnswerMark, LONGEST_SHOWN_NAME, quoted, shortened};
use crate::features::mcp::tool_answer::ToolFailure;
use crate::features::mcp::tool_list::McpTool;
use crate::state::AppState;

/// The characters kept free for the sentences around the diagrams, the marks and the cursor, which can
/// name an id of the longest length.
const ROOM_FOR_SENTENCES: usize = 3_000;

/// The tool, over the service of `/v1`.
pub struct DiagramListTool {
    diagram_service: DiagramService,
    public_addresses: PublicAddresses,
}

impl DiagramListTool {
    /// The tool of this server.
    pub fn new(state: &AppState) -> Self {
        Self {
            diagram_service: DiagramService::from_ref(state),
            public_addresses: PublicAddresses::from_ref(state),
        }
    }

    /// The page as text. When not all of it fits in an answer, it ends earlier and its cursor names the
    /// last diagram that is there, so none is lost.
    fn page_text(&self, page: DiagramPage, is_first_page: bool) -> Result<String, AppError> {
        if page.entries.is_empty() {
            let sentence = if is_first_page {
                "There is no diagram that this token opens."
            } else {
                "There are no more diagrams."
            };
            return Ok(sentence.to_owned());
        }
        let mut next_after = page.next_after;
        let mut room = LONGEST_AGENT_TEXT - ROOM_FOR_SENTENCES;
        let mut shown_texts = Vec::new();
        let mut last_shown = None;
        for entry in page.entries {
            let position = DiagramPosition {
                created_at: entry.created_at,
                id: entry.id.clone(),
            };
            let diagram = V1DiagramBody::from_entry(entry, &self.public_addresses)?;
            let text = diagram_text(&diagram);
            let Some(left) = room.checked_sub(text.chars().count() + 1) else {
                next_after = last_shown;
                break;
            };
            room = left;
            shown_texts.push(text);
            last_shown = Some(position);
        }
        let counted = match shown_texts.len() {
            1 => "1 diagram.".to_owned(),
            count => format!("{count} diagrams, the newest first."),
        };
        let marked = AnswerMark::random()?.around(&shown_texts.join("\n"))?;
        let mut paragraphs = vec![counted, marked.trim_end().to_owned()];
        if self.public_addresses.are_paths() {
            paragraphs.push(PATHS_SENTENCE.to_owned());
        }
        paragraphs.push(match next_after {
            Some(position) => format!(
                "There are more: call list_diagrams again with this cursor.\n\ncursor: {}",
                cursor_text(&position)?
            ),
            None => "There are no more diagrams.".to_owned(),
        });
        Ok(paragraphs.join("\n\n"))
    }
}

#[async_trait]
impl McpTool for DiagramListTool {
    fn name(&self) -> &'static str {
        "list_diagrams"
    }

    async fn answer(
        &self,
        bearer: TokenBearer,
        mut arguments: Arguments,
    ) -> Result<String, ToolFailure> {
        let page_query = PageQuery {
            limit: arguments.take("limit").as_ref().map(limit_text),
            cursor: arguments.take("cursor").map(|value| match value {
                Value::String(cursor) => cursor,
                // No cursor looks like it, so it is refused as a wrong one.
                other => other.to_string(),
            }),
        };
        let page_request = arguments.check(page_query.page_request());
        let page_request = arguments.finish(page_request)?;
        let page = self
            .diagram_service
            .list_page(
                &bearer.person,
                bearer.team_id.as_deref(),
                page_request.after.as_ref(),
                page_request.entry_count,
            )
            .await?;
        Ok(self.page_text(page, page_request.after.is_none())?)
    }
}

/// The limit as `/v1` reads one from an address. In JSON `5.0` is a whole number too. A text stays in its
/// quotes, and so is none.
fn limit_text(value: &Value) -> String {
    let text = value.to_string();
    match text.strip_suffix(".0") {
        Some(whole) if value.is_f64() => whole.to_owned(),
        _ => text,
    }
}

/// What the list says of one diagram. The id and the address come from the person who made it as well as
/// the name.
fn diagram_text(diagram: &V1DiagramBody) -> String {
    let identity = if is_short_enough(&diagram.id) {
        format!("id: {}\n  address: {}", quoted(&diagram.id), diagram.url)
    } else {
        "id: too long for these tools".to_owned()
    };
    format!(
        "- name: {}\n  {identity}\n  database: {}\n  tables: {}\n  last change: {}",
        quoted(&shortened(&diagram.name, LONGEST_SHOWN_NAME)),
        diagram.dialect,
        diagram.table_count,
        diagram.updated_at,
    )
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    // AC: MC-03.1
    #[test]
    fn mc_03_1_a_limit_is_read_as_v1_reads_it() {
        for (limit, text) in [
            (json!(5), "5"),
            (json!(5.0), "5"),
            (json!(5.5), "5.5"),
            (json!(-1), "-1"),
            (json!("5"), "\"5\""),
            (json!("5.0"), "\"5.0\""),
            (json!([5]), "[5]"),
        ] {
            assert_eq!(limit_text(&limit), text);
        }
    }
}
