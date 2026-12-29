//! The diagram as a model reads it (AI-06.1, AI-06.3, AI-06.4): what `get_schema` with ids gives an
//! agent. The core writes the text, puts the marks around it and keeps it to its longest length.

use std::fmt::Write as _;

use dbtablesketch_core::export::{
    MarkdownAiExporter, distinct_table_names, is_table_names_answer, text_between_marks,
    write_export,
};
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::model::Diagram;
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode};
use serde_json::{Map, Value, json};

use crate::error::AppError;
use crate::features::diagrams::repository::StoredDiagram;

/// How many random bytes a mark has.
const MARK_BYTES: usize = 16;

/// The random value in the marks of one request, which nobody can have typed into the diagram.
pub struct RequestMark(String);

impl RequestMark {
    /// A new value, for a new request.
    pub fn random() -> Result<Self, AppError> {
        let mut random_bytes = [0; MARK_BYTES];
        getrandom::fill(&mut random_bytes)
            .map_err(|_| AppError::internal("the operating system gave no random bytes"))?;
        let mut mark = String::with_capacity(MARK_BYTES * 2);
        for byte in random_bytes {
            write!(mark, "{byte:02x}").map_err(AppError::internal)?;
        }
        Ok(Self(mark))
    }

    /// A value a test knows, of 16 to 64 letters and digits.
    pub fn known(mark: impl Into<String>) -> Self {
        Self(mark.into())
    }

    /// The text between two of these marks, after the sentence that says it is data.
    pub fn around(&self, text: &str) -> Result<String, AppError> {
        text_between_marks(text, &self.0).map_err(not_written)
    }
}

/// The diagram a question is about, read once for the whole question.
pub struct AskedDiagram {
    /// The document with every confirmed change in it.
    pub diagram: Diagram,
    /// The revision of the document.
    pub revision: i64,
}

impl AskedDiagram {
    /// Reads the stored diagram for an editor that has this revision confirmed. A change is stored before
    /// it is confirmed, so an older document means that the database was put back meanwhile: 409
    /// `revision_conflict`. Takes many milliseconds on a large diagram, as the texts below do, so
    /// callers run them with `tokio::task::spawn_blocking`.
    pub fn read(stored: &StoredDiagram, confirmed_revision: i64) -> Result<Self, AppError> {
        if stored.revision < confirmed_revision {
            return Err(AppError::RevisionConflict {
                stored_revision: stored.revision,
            });
        }
        let read = read_document(stored.document.as_bytes())
            .map_err(|_| AppError::internal("a stored document is not readable"))?;
        Ok(Self {
            diagram: read.diagram,
            revision: stored.revision,
        })
    }

    /// The whole schema, or the names of the tables when it is too long.
    pub fn schema_text(&self, mark: &RequestMark) -> Result<SchemaText, AppError> {
        self.text_of(&json!("all"), mark)
    }

    /// These tables in full, or their names when they are too long together. Every id is one of this
    /// diagram's.
    pub fn tables_text(
        &self,
        table_ids: &[&str],
        mark: &RequestMark,
    ) -> Result<SchemaText, AppError> {
        self.text_of(&json!({ "ids": table_ids }), mark)
    }

    /// The tables with these ids that the diagram has, in its order, each with the name that asks for it
    /// alone.
    pub fn named_tables(&self, table_ids: &[String]) -> Vec<(&str, String)> {
        self.diagram
            .schema
            .tables
            .iter()
            .zip(distinct_table_names(&self.diagram))
            .filter(|(table, _)| table_ids.contains(&table.id))
            .map(|(table, name)| (table.id.as_str(), name))
            .collect()
    }

    /// The tables with these names in full, or only their names when they are too long together. When a
    /// name fits no table, or tables of two schemas, it is what the core says about that instead.
    pub fn text_of_tables_named(
        &self,
        names: &[String],
        mark: &RequestMark,
    ) -> Result<String, AppError> {
        match self.write(&json!("all"), Some(names), mark) {
            Ok(bytes) => String::from_utf8(bytes).map_err(AppError::internal),
            Err(failure) if failure.code == ErrorCode::InvalidRequest => Ok(failure.message),
            Err(failure) => Err(not_written(failure)),
        }
    }

    fn text_of(&self, scope: &Value, mark: &RequestMark) -> Result<SchemaText, AppError> {
        let written = self.write(scope, None, mark).map_err(not_written)?;
        let text = String::from_utf8(written).map_err(AppError::internal)?;
        Ok(SchemaText {
            is_names_only: is_table_names_answer(&text),
            text,
        })
    }

    fn write(
        &self,
        scope: &Value,
        table_names: Option<&[String]>,
        mark: &RequestMark,
    ) -> Result<Vec<u8>, CoreFailure> {
        let RequestMark(mark) = mark;
        let options = Map::from_iter([
            ("with_ids".to_owned(), json!(true)),
            ("revision".to_owned(), json!(self.revision)),
            ("mark".to_owned(), json!(mark)),
            ("tables".to_owned(), json!(table_names)),
        ]);
        // The text does not say when it was written.
        write_export(&MarkdownAiExporter, &self.diagram, Some(scope), &options, 0)
            .map(|written| written.bytes)
    }
}

/// A schema between marks.
pub struct SchemaText {
    /// The text, at most `LONGEST_AGENT_TEXT` characters.
    pub text: String,
    /// Whether it has only the names of the tables, since the schema is too long.
    pub is_names_only: bool,
}

/// Names between marks, one on each line and in quotes, so that a line break in one is seen as such.
pub fn names_between_marks<'names>(
    names: impl IntoIterator<Item = &'names str>,
    mark: &RequestMark,
) -> Result<String, AppError> {
    let lines: Vec<String> = names
        .into_iter()
        .map(|name| format!("- {}", json!(name)))
        .collect();
    mark.around(&lines.join("\n"))
}

/// The failure's own message can hold a name, and this one goes to the log.
fn not_written(_: CoreFailure) -> AppError {
    AppError::internal("the core did not write a diagram for a model")
}
