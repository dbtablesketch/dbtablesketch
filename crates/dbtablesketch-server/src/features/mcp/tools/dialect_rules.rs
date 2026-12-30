//! `get_dialect_rules` (MC-03.5): what an agent may write, the column types of a database or the format of
//! a patch. The types are the core's catalog and the format is the published contract (AL-03), so
//! neither is said a second time here.

use std::borrow::Cow;

use async_trait::async_trait;
use dbtablesketch_core::export::dialect_types_text;
use dbtablesketch_core::import::LARGEST_IMPORT_BYTES;
use dbtablesketch_core::model::Dialect;
use serde::Deserialize;

use crate::error::FieldError;
use crate::features::api::reference::{DIALECT_INVALID, SCHEMA_PATCH_CONTRACT};
use crate::features::api::token_bearer::TokenBearer;
use crate::features::mcp::arguments::Arguments;
use crate::features::mcp::tool_answer::ToolFailure;
use crate::features::mcp::tool_list::McpTool;
use crate::features::proposals::proposal_texts::{MESSAGE_MAX_CHARACTERS, TITLE_MAX_CHARACTERS};

const PART_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("part"),
    code: "part_invalid",
    message: "Give types or patch.",
};

const BYTES_PER_MEGABYTE: usize = 1024 * 1024;

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
enum RulesPart {
    Types,
    Patch,
}

/// The tool, which needs nothing of the server.
#[derive(Debug)]
pub struct DialectRulesTool;

#[async_trait]
impl McpTool for DialectRulesTool {
    fn name(&self) -> &'static str {
        "get_dialect_rules"
    }

    async fn answer(
        &self,
        _: TokenBearer,
        mut arguments: Arguments,
    ) -> Result<String, ToolFailure> {
        let dialect: Option<Dialect> = arguments.take_choice(DIALECT_INVALID);
        let part: Option<RulesPart> = arguments.take_choice(PART_INVALID);
        let (dialect, part) = arguments.finish(dialect.zip(part))?;
        Ok(match part {
            RulesPart::Types => dialect_types_text(dialect),
            RulesPart::Patch => patch_rules(),
        })
    }
}

/// The contract as it is published, behind the limits it does not hold.
fn patch_rules() -> String {
    let largest_input_megabytes = LARGEST_IMPORT_BYTES / BYTES_PER_MEGABYTE;
    format!(
        "The format of a patch, the same for every database. propose_diagram_changes takes \"proposal\" \
         of $defs, create_diagram and visualize_schema the whole schema. Limits: a title has 1 to \
         {TITLE_MAX_CHARACTERS} characters, a message at most {MESSAGE_MAX_CHARACTERS}, and an input at \
         most {largest_input_megabytes} MB.\n\n{SCHEMA_PATCH_CONTRACT}"
    )
}
