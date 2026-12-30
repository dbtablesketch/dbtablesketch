//! A diagram's document made from what a program sends. A `Core` of its own takes the very requests that
//! the app sends for a link (`new-diagram-from-text.ts` and `open-diagram-link.ts`), so the diagram is
//! the one the app would make (D2 of the api-creating plan).

use std::sync::Arc;

use dbtablesketch_core::CoreEnvironment;
use dbtablesketch_core::dbml;
use dbtablesketch_core::file_format::{FileProblemCode, read_document, write_document};
use dbtablesketch_core::import::sql::detect_sql_dialect;
use dbtablesketch_core::import::{ImportWarning, LARGEST_IMPORT_BYTES, SkippedStatement};
use dbtablesketch_core::model::{Diagram, Dialect};
use dbtablesketch_core::protocol::{Bytes, CoreFailure, ErrorCode};
use serde::Deserialize;
use serde_json::{Value, json};

use super::core_session::{CoreSession, SNAP_STEP, ServerEnvironment};
use super::import_thread::run_on_import_thread;
use crate::error::AppError;
use crate::features::auth::clock::Clock;

/// The name of a diagram that is given none (AP-06.3).
const DEFAULT_DIAGRAM_NAME: &str = "Imported diagram";

/// The dialect of a text that shows none, as in the app.
const DEFAULT_DIALECT: Dialect = Dialect::Mysql;

/// The label of the one step a patch makes. A document keeps no history, so nobody sees it.
const PATCH_LABEL: &str = "Make the diagram";

/// What a diagram is made from.
#[derive(Debug)]
pub enum DiagramInput {
    /// A script of SQL.
    Sql(String),
    /// A text of DBML.
    Dbml(String),
    /// A whole document (D7), which keeps its own dialect.
    Document(Value),
    /// The operations of a patch (PG-04.3), which [`read_patch`](super::patch_input::read_patch) gives.
    Patch(Vec<Value>),
}

impl DiagramInput {
    /// Refuses a text over the import limit (IM-06.2) without reading any of it. A patch was looked at
    /// when it was read, and a document has the limit of a diagram.
    pub fn check_size(&self) -> Result<(), MakingError> {
        match self {
            Self::Sql(text) | Self::Dbml(text) if text.len() > LARGEST_IMPORT_BYTES => {
                Err(refused(
                    RefusalReason::TooLarge,
                    "The text is larger than an import takes",
                ))
            }
            _ => Ok(()),
        }
    }
}

/// How much the diagram has.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DiagramCounts {
    /// Its tables.
    pub tables: usize,
    /// The columns of all its tables.
    pub columns: usize,
    /// Its relationships.
    pub relationships: usize,
    /// The indexes of all its tables.
    pub indexes: usize,
}

/// A diagram that is made and not stored yet.
#[derive(Debug)]
pub struct MadeDiagram {
    /// Its document, as the app saves one.
    pub document: String,
    /// The dialect it has: the one asked for, or the one detected.
    pub dialect: Dialect,
    /// How much it has.
    pub counts: DiagramCounts,
    /// The warnings of the import log (IM-04.1), by line.
    pub warnings: Vec<ImportWarning>,
    /// The statements the import did not read, by line.
    pub skipped: Vec<SkippedStatement>,
}

/// Why an input makes no diagram.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RefusalReason {
    /// It is over the import limit (IM-06.2).
    TooLarge,
    /// It cannot be read, or one of its operations cannot be made.
    Unreadable,
    /// An operation names an object that no operation before it made.
    UnknownObject,
    /// An operation clashes with what the operations before it made.
    Conflict,
    /// The document is not one of a diagram (SV-06.7).
    NotADocument,
    /// The document is of a format newer than the core reads (SV-06.7).
    DocumentTooNew,
    /// The diagram's name or description has a zero byte, which PostgreSQL takes in no text.
    ZeroByte,
    /// It holds no table.
    NoTables,
    /// It is a patch, which shows no dialect, and none is named.
    NoDialect,
}

/// An input that makes no diagram, with where it goes wrong as far as that is known.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RefusedInput {
    /// Why.
    pub reason: RefusalReason,
    /// The core's words, which can quote the input.
    pub message: String,
    /// The line, from 1.
    pub line: Option<u64>,
    /// The column, from 1.
    pub column: Option<u64>,
    /// The operation of a patch, from 0.
    pub operation_index: Option<u64>,
}

/// Why no diagram was made.
#[derive(Debug)]
pub enum MakingError {
    /// The input is at fault.
    Refused(RefusedInput),
    /// The server is.
    Failed(AppError),
    /// The same request made a diagram before, which the token cannot read any more (AP-06.6).
    FirstDiagramGone,
}

impl From<AppError> for MakingError {
    fn from(error: AppError) -> Self {
        Self::Failed(error)
    }
}

impl From<CoreFailure> for MakingError {
    fn from(failure: CoreFailure) -> Self {
        let number = |name: &str| failure.details.as_ref()?.get(name)?.as_u64();
        let operation_index = number("op_index");
        let reason = match failure.code {
            ErrorCode::Internal | ErrorCode::NoDocument | ErrorCode::Cancelled => {
                return Self::Failed(AppError::internal(failure.message));
            }
            ErrorCode::TooLarge => RefusalReason::TooLarge,
            ErrorCode::NotFound if operation_index.is_some() => RefusalReason::UnknownObject,
            ErrorCode::Conflict if operation_index.is_some() => RefusalReason::Conflict,
            _ => RefusalReason::Unreadable,
        };
        Self::Refused(RefusedInput {
            reason,
            line: number("line"),
            column: number("column"),
            operation_index,
            message: failure.message,
        })
    }
}

/// Makes the document of a new diagram from the input. The name wins over one in the input, and without
/// a dialect the text's own is detected; a document has its own, and the one given is not looked at.
/// Nothing is stored, and no input ends the process. The document can be longer than
/// `max_diagram_bytes`, but a patch that would make one far longer is refused before it is made.
pub async fn make_diagram(
    input: DiagramInput,
    name: Option<String>,
    dialect: Option<Dialect>,
    clock: Arc<dyn Clock>,
    max_diagram_bytes: usize,
) -> Result<MadeDiagram, MakingError> {
    input.check_size()?;
    run_on_import_thread(move || {
        let session = CoreSession::new(clock, max_diagram_bytes);
        make_document(&input, name.as_deref(), dialect, session)
    })
    .await?
}

/// As [`make_diagram`], on the thread it is called on.
fn make_document(
    input: &DiagramInput,
    name: Option<&str>,
    dialect: Option<Dialect>,
    mut session: CoreSession,
) -> Result<MadeDiagram, MakingError> {
    let log = match input {
        DiagramInput::Document(document) => {
            let diagram = copy_of_document(document, name, &mut session.environment)?;
            // Also one without tables: whatever `/schema-full` answers can be sent back (AP-05.2).
            return made_diagram(write_document(&diagram), &diagram, ImportLog::default());
        }
        DiagramInput::Sql(text) => {
            let dialect = dialect.or_else(|| detect_sql_dialect(text));
            session.import_text(text, "sql", name, dialect)?
        }
        DiagramInput::Dbml(text) => {
            let dialect = dialect.or_else(|| dbml::named_dialect(&dbml::parse(text)));
            session.import_text(text, "dbml", name, dialect)?
        }
        DiagramInput::Patch(operations) => {
            let dialect = dialect.ok_or_else(|| {
                refused(
                    RefusalReason::NoDialect,
                    "A patch needs the dialect of its diagram",
                )
            })?;
            session.apply_patch(operations, name, dialect)?;
            ImportLog::default()
        }
    };
    let document = session.document()?;
    drop(session);
    let diagram = read_document(document.as_bytes())
        .map_err(|_| AppError::internal("the document of a made diagram is not readable"))?
        .diagram;
    if diagram.schema.tables.is_empty() {
        return Err(without_tables(None));
    }
    made_diagram(document, &diagram, log)
}

/// The diagram with its document, unless it has a text that a database cannot store.
fn made_diagram(
    document: String,
    diagram: &Diagram,
    log: ImportLog,
) -> Result<MadeDiagram, MakingError> {
    // These two are stored beside the document too. Inside it, JSON writes a zero byte in words.
    if [&diagram.name, &diagram.description]
        .iter()
        .any(|text| text.contains('\0'))
    {
        return Err(refused(
            RefusalReason::ZeroByte,
            "The name or the description has a zero byte",
        ));
    }
    Ok(MadeDiagram {
        document,
        dialect: diagram.dialect,
        counts: counts_of(diagram),
        warnings: log.warnings,
        skipped: log.skipped,
    })
}

/// The document's diagram as a new one, of the current format: with an id of its own, which nothing else
/// in a document names, and made now. All the rest stays as it is.
fn copy_of_document(
    document: &Value,
    name: Option<&str>,
    environment: &mut ServerEnvironment,
) -> Result<Diagram, MakingError> {
    let bytes = serde_json::to_vec(document).map_err(AppError::internal)?;
    let too_new = || {
        refused(
            RefusalReason::DocumentTooNew,
            "The document is of a newer format",
        )
    };
    let read = read_document(&bytes).map_err(|problem| match problem.code {
        FileProblemCode::UnreadableNewerVersion => too_new(),
        _ => refused(RefusalReason::NotADocument, &problem.message),
    })?;
    if read.is_read_only {
        return Err(too_new());
    }
    let mut diagram = read.diagram;
    diagram.id = environment.new_id();
    let now = environment.now_text();
    diagram.meta.created_at.clone_from(&now);
    diagram.meta.updated_at = now;
    if let Some(name) = name {
        name.clone_into(&mut diagram.name);
    }
    Ok(diagram)
}

fn refused(reason: RefusalReason, message: &str) -> MakingError {
    MakingError::Refused(RefusedInput {
        reason,
        message: message.to_string(),
        line: None,
        column: None,
        operation_index: None,
    })
}

fn without_tables(line: Option<u64>) -> MakingError {
    MakingError::Refused(RefusedInput {
        reason: RefusalReason::NoTables,
        message: "The input holds no table".to_string(),
        line,
        column: None,
        operation_index: None,
    })
}

fn counts_of(diagram: &Diagram) -> DiagramCounts {
    let tables = &diagram.schema.tables;
    DiagramCounts {
        tables: tables.len(),
        columns: tables.iter().map(|table| table.columns.len()).sum(),
        relationships: diagram.schema.relationships.len(),
        indexes: tables.iter().map(|table| table.indexes.len()).sum(),
    }
}

/// What `import.parse` tells about a text, as far as it is needed here.
#[derive(Debug, Default, Deserialize)]
struct ImportLog {
    import_id: String,
    stats: ImportStats,
    warnings: Vec<ImportWarning>,
    skipped: Vec<SkippedStatement>,
}

/// The part of `stats` that says whether there is a diagram to make.
#[derive(Debug, Default, Deserialize)]
struct ImportStats {
    tables: usize,
}

impl CoreSession {
    fn start_diagram(&mut self, name: Option<&str>, dialect: Dialect) -> Result<(), CoreFailure> {
        let name = name.unwrap_or(DEFAULT_DIAGRAM_NAME);
        self.request("new", json!({ "name": name, "dialect": dialect }))?;
        Ok(())
    }

    /// Reads the text as the format it was sent as, never as another one it looks like.
    fn import_text(
        &mut self,
        text: &str,
        format: &str,
        name: Option<&str>,
        dialect: Option<Dialect>,
    ) -> Result<ImportLog, MakingError> {
        let dialect = dialect.unwrap_or(DEFAULT_DIALECT);
        self.start_diagram(name, dialect)?;
        let reading = self.request(
            "import.parse",
            json!({
                "bytes": Bytes::marker_of(text.as_bytes()),
                "format": format,
                "dialect": dialect,
            }),
        )?;
        let log: ImportLog = serde_json::from_value(reading).map_err(AppError::internal)?;
        if log.stats.tables == 0 {
            // Where the first statement is that could not be read, when there is one.
            let line = log.warnings.iter().find_map(|warning| warning.line);
            return Err(without_tables(line));
        }
        self.request(
            "import.apply",
            json!({
                "import_id": log.import_id,
                "on_conflict": "keep_both",
                "snap_step": SNAP_STEP,
            }),
        )?;
        Ok(log)
    }

    fn apply_patch(
        &mut self,
        operations: &[Value],
        name: Option<&str>,
        dialect: Dialect,
    ) -> Result<(), MakingError> {
        self.start_diagram(name, dialect)?;
        self.request(
            "patch.apply",
            json!({ "label": PATCH_LABEL, "ops": operations, "snap_step": SNAP_STEP }),
        )?;
        if let Some(name) = name {
            // An operation may have named the diagram.
            let naming = json!({ "op": "diagram.update", "set": { "name": name } });
            self.request(
                "apply",
                json!({ "label": PATCH_LABEL, "merge_key": null, "ops": [naming] }),
            )
            .map_err(|_| AppError::internal("the core did not take the name of a new diagram"))?;
        }
        Ok(())
    }

    /// The open diagram's document.
    fn document(&mut self) -> Result<String, MakingError> {
        let written = self.request("serialize", json!({ "format": "dbtablesketch" }))?;
        let Some(Bytes(bytes)) = Bytes::from_json(&written["bytes"]) else {
            return Err(AppError::internal("the core wrote no document").into());
        };
        String::from_utf8(bytes)
            .map_err(AppError::internal)
            .map_err(MakingError::from)
    }
}
