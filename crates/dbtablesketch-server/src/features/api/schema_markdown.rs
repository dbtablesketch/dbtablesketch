//! What a database looks like, as Markdown (AP-04.3): the text of Markdown for AI (EX-10) for the whole
//! diagram, which the core writes for the app too.

use dbtablesketch_core::export::{
    ExportContent, ExportInput, Exporter, MarkdownAiExporter, SchemaLevel,
};
use dbtablesketch_core::model::Diagram;
use serde_json::{Map, json};

use crate::error::AppError;

/// The media type of the text. Its characters are named, since the names in it can have any.
pub const MARKDOWN_CONTENT_TYPE: &str = "text/markdown; charset=utf-8";

/// The text for a diagram. Takes many milliseconds on a large one.
pub fn schema_markdown(diagram: &Diagram, level: SchemaLevel) -> Result<String, AppError> {
    let level_name = match level {
        SchemaLevel::Simple => "simple",
        SchemaLevel::Detailed => "detailed",
    };
    let output = MarkdownAiExporter
        .write(&ExportInput {
            document: diagram,
            whole_document: diagram,
            options: &Map::from_iter([("level".to_owned(), json!(level_name))]),
            // The text does not say when it was written.
            exported_at: 0,
        })
        .map_err(|failure| AppError::internal(failure.message))?;
    match output.content {
        ExportContent::Text(text) => Ok(text),
        ExportContent::Files(_) => Err(AppError::internal("Markdown for AI is one text")),
    }
}
