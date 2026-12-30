//! `get_schema` (MC-03.2, MC-03.3): the Markdown `/v1` answers with, between marks, whole or of some
//! tables, and with ids for whoever writes a patch. The core writes it, keeps it to its longest length
//! and answers the names of the tables in place of a schema that is longer (MC-07.6).

use std::borrow::Cow;

use async_trait::async_trait;
use axum::extract::FromRef;
use dbtablesketch_core::export::{MarkdownAiExporter, SchemaLevel, write_export};
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::protocol::ErrorCode;
use serde_json::{Map, Value, json};

use super::named_diagram::{find_diagram, take_diagram_id};
use crate::error::{AppError, FieldError};
use crate::features::api::answer_form::{LEVEL_INVALID, level_name};
use crate::features::api::token_bearer::TokenBearer;
use crate::features::diagrams::repository::StoredDiagram;
use crate::features::diagrams::service::DiagramService;
use crate::features::mcp::arguments::Arguments;
use crate::features::mcp::marked_text::{AnswerMark, shortened};
use crate::features::mcp::tool_answer::ToolFailure;
use crate::features::mcp::tool_list::McpTool;
use crate::state::AppState;

/// The most tables a call can name. More never fit in an answer, and each is looked for in the diagram.
const MOST_NAMED_TABLES: usize = 500;

/// The most characters of what the core says about names that fit no table: it repeats them.
const LONGEST_NAMES_REFUSAL: usize = 2_000;

const TABLES_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("tables"),
    code: "tables_invalid",
    message: "Give a list of 1 to 500 table names.",
};

const TABLES_NOT_FOUND: FieldError = FieldError {
    field: Cow::Borrowed("tables"),
    code: "table_not_found",
    message: "Each name has to fit one table. Without tables you get the whole diagram, or its table names.",
};

const WITH_IDS_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("with_ids"),
    code: "with_ids_invalid",
    message: "Give true or false.",
};

/// The tool, over the service of `/v1`.
pub struct SchemaTool {
    diagram_service: DiagramService,
}

impl SchemaTool {
    /// The tool of this server.
    pub fn new(state: &AppState) -> Self {
        Self {
            diagram_service: DiagramService::from_ref(state),
        }
    }
}

/// How much of the diagram a call asks for.
struct AskedSchema {
    level: SchemaLevel,
    table_names: Option<Vec<String>>,
    with_ids: bool,
}

#[async_trait]
impl McpTool for SchemaTool {
    fn name(&self) -> &'static str {
        "get_schema"
    }

    async fn answer(
        &self,
        bearer: TokenBearer,
        mut arguments: Arguments,
    ) -> Result<String, ToolFailure> {
        let diagram_id = take_diagram_id(&mut arguments);
        let level = arguments.take_optional(LEVEL_INVALID, |value| {
            SchemaLevel::from_name(value.as_str()?)
        });
        let asked = AskedSchema {
            level: level.unwrap_or(SchemaLevel::Detailed),
            table_names: arguments.take_optional(TABLES_INVALID, read_table_names),
            with_ids: arguments
                .take_optional(WITH_IDS_INVALID, |value| value.as_bool())
                .unwrap_or_default(),
        };
        let diagram_id = arguments.finish(diagram_id)?;
        let entry = find_diagram(&self.diagram_service, &bearer, &diagram_id).await?;
        let stored = self.diagram_service.open_found(&entry).await?;
        // Takes many milliseconds on a large diagram.
        tokio::task::spawn_blocking(move || schema_text(&stored, &asked))
            .await
            .map_err(AppError::internal)?
    }
}

fn read_table_names(value: Value) -> Option<Vec<String>> {
    serde_json::from_value::<Vec<String>>(value)
        .ok()
        .filter(|names| (1..=MOST_NAMED_TABLES).contains(&names.len()))
}

fn schema_text(stored: &StoredDiagram, asked: &AskedSchema) -> Result<String, ToolFailure> {
    let read = read_document(stored.document.as_bytes())
        .map_err(|_| AppError::internal("a stored document is not readable"))?;
    let mark = AnswerMark::random()?;
    let mut options = Map::from_iter([
        ("level".to_owned(), json!(level_name(asked.level))),
        ("tables".to_owned(), json!(asked.table_names)),
        ("with_ids".to_owned(), json!(asked.with_ids)),
        ("revision".to_owned(), json!(stored.revision)),
        ("mark".to_owned(), json!(mark.value())),
    ]);
    let whole = json!("all");
    // The text does not say when it was written.
    let write = |options: &Map<String, Value>| {
        write_export(&MarkdownAiExporter, &read.diagram, Some(&whole), options, 0)
    };
    match write(&options) {
        Ok(written) => Ok(String::from_utf8(written.bytes).map_err(AppError::internal)?),
        Err(failure)
            if failure.code == ErrorCode::InvalidRequest && asked.table_names.is_some() =>
        {
            // Without marks of its own, since all it says goes between marks here: it repeats names.
            options.remove("mark");
            let refusal = write(&options).err().unwrap_or(failure);
            let explanation = mark.around(&shortened(&refusal.message, LONGEST_NAMES_REFUSAL))?;
            Err(ToolFailure {
                error: AppError::InvalidFields(vec![TABLES_NOT_FOUND]),
                explanation: Some(explanation.trim_end().to_owned()),
                next_step: None,
            })
        }
        // The failure's own message can hold a name, and this one goes to the log.
        Err(_) => Err(AppError::internal("the core did not write a diagram for an agent").into()),
    }
}
