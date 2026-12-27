//! The document that everybody edits, as the server has it: batches run on it one after the other.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::written_fields::WrittenFields;
use crate::document_lookup::ids_in_table;
use crate::editing::{
    AfterOperation, BatchResult, Change, growth_of, json_bytes, require_operations,
    run_live_operations, undo_all,
};
use crate::file_format::write_compact_json;
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};

/// A batch to run.
#[derive(Debug, Clone, Copy)]
pub struct LiveBatch<'batch> {
    /// The operations, a list as `apply` takes it.
    pub operations: &'batch Value,
    /// The ids the batch made where it ran first, in order.
    pub created_ids: &'batch [Id],
    /// The time of the change, which becomes `meta.updated_at` in every copy.
    pub updated_at: &'batch str,
}

/// What a batch that ran did. Its ids and its time go to every other copy.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunBatch {
    /// The document's revision after the batch.
    pub revision: u64,
    /// The ids the batch really used, in order.
    pub created_ids: Vec<Id>,
    /// The new `meta.updated_at`.
    pub updated_at: String,
    /// What the batch wrote.
    pub written: WrittenFields,
}

/// Why a batch changed nothing.
#[derive(Debug, Clone, PartialEq)]
pub enum BatchFailure {
    /// One of its operations cannot run.
    Core(CoreFailure),
    /// It would make the document longer than it may be.
    DocumentTooLarge,
}

/// How long the document is as [`LiveDocument::to_json`] writes it.
#[derive(Debug, Clone, Copy)]
struct DocumentSize {
    /// Its bytes, or a few more: each batch adds what its changes tell ([`growth_of`]).
    bytes: i64,
    /// Whether nothing was added since the document was written to count them.
    is_exact: bool,
}

impl DocumentSize {
    fn measure(diagram: &Diagram) -> Self {
        Self {
            bytes: json_bytes(diagram),
            is_exact: true,
        }
    }
}

/// A diagram with the number of batches it has had.
#[derive(Debug, Clone)]
pub struct LiveDocument {
    diagram: Diagram,
    revision: u64,
    /// Known once a batch ran within a limit ([`LiveDocument::run_within`]).
    size: Option<DocumentSize>,
}

impl LiveDocument {
    /// The diagram as it was at `revision`.
    pub fn new(diagram: Diagram, revision: u64) -> Self {
        Self {
            diagram,
            revision,
            size: None,
        }
    }

    /// The diagram as it is now.
    pub fn diagram(&self) -> &Diagram {
        &self.diagram
    }

    /// The revision of the last batch.
    pub fn revision(&self) -> u64 {
        self.revision
    }

    /// Counts how long the document is, unless that is known. Whoever opens it does this before the
    /// first batch, which would otherwise wait for it in [`LiveDocument::run_within`].
    pub fn measure(&mut self) {
        let diagram = &self.diagram;
        self.size
            .get_or_insert_with(|| DocumentSize::measure(diagram));
    }

    /// The document as it is stored and compared: compact JSON.
    pub fn to_json(&self) -> String {
        write_compact_json(&self.diagram)
    }

    /// Runs the batch all or nothing. `make_id` is asked for ids once those of the batch are used up.
    /// After a failure the document is byte for byte what it was.
    ///
    /// A batch that would leave the DBML text beside a schema it does not describe is `unsupported`:
    /// a diagram with a text takes only another document in its place.
    pub fn run(
        &mut self,
        batch: LiveBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<RunBatch, CoreFailure> {
        // A batch without a limit is not measured.
        self.size = None;
        self.run_checked(batch, make_id, &mut |_, _| Ok(()))
    }

    /// [`LiveDocument::run`], but a batch after which the document would be longer than `most_bytes`
    /// fails. One that makes it no longer than it is runs in any case, so that somebody can make a
    /// document smaller that is too long already.
    ///
    /// The size is added up from the changes. The document is written to count it only before the
    /// first batch when nobody did ([`LiveDocument::measure`]), and when a batch seems to be too much.
    pub fn run_within(
        &mut self,
        batch: LiveBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
        most_bytes: usize,
    ) -> Result<RunBatch, BatchFailure> {
        let most_bytes = i64::try_from(most_bytes).unwrap_or(i64::MAX);
        loop {
            let diagram = &self.diagram;
            let size = *self
                .size
                .get_or_insert_with(|| DocumentSize::measure(diagram));
            let most_growth = (most_bytes - size.bytes).max(0);
            let mut growth = json_bytes(batch.updated_at) - json_bytes(&diagram.meta.updated_at);
            let mut is_too_large = false;
            // After each operation, since a few bytes can copy a large table again and again.
            let mut check = |document: &Diagram, changes: &[Change]| {
                growth = growth.saturating_add(growth_of(changes, document));
                is_too_large = growth > most_growth;
                if is_too_large {
                    return Err(CoreFailure::new(
                        ErrorCode::Unsupported,
                        "The document would be too large",
                    ));
                }
                Ok(())
            };
            match self.run_checked(batch, make_id, &mut check) {
                Ok(run) => {
                    self.size = Some(DocumentSize {
                        bytes: size.bytes + growth,
                        is_exact: false,
                    });
                    return Ok(run);
                }
                Err(_) if is_too_large && !size.is_exact => self.size = None,
                Err(_) if is_too_large => return Err(BatchFailure::DocumentTooLarge),
                Err(failure) => return Err(BatchFailure::Core(failure)),
            }
        }
    }

    fn run_checked(
        &mut self,
        batch: LiveBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
        after_operation: AfterOperation<'_>,
    ) -> Result<RunBatch, CoreFailure> {
        let operations = require_operations(Some(batch.operations), "batch")?;
        let created_ids = batch.created_ids;
        let result = run_batch(
            &mut self.diagram,
            operations,
            make_id,
            created_ids,
            after_operation,
        )?;
        self.diagram.meta.updated_at = batch.updated_at.to_string();
        self.revision += 1;
        Ok(RunBatch {
            revision: self.revision,
            created_ids: result.created_ids,
            updated_at: batch.updated_at.to_string(),
            written: WrittenFields::of(&self.diagram, operations, &result.undo_steps),
        })
    }
}

/// Runs a batch on a live document, on the server and in every editor alike: what one of them did
/// otherwise would leave the copies unequal. Its time is for the caller to set.
pub(super) fn run_batch(
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    created_ids: &[Id],
    after_operation: AfterOperation<'_>,
) -> Result<BatchResult, CoreFailure> {
    let replaces_document =
        matches!(operations, [operation] if operation["op"] == "document.replace");
    if !replaces_document {
        require_no_text(document)?;
    }
    let result = run_live_operations(document, operations, make_id, created_ids, after_operation)?;
    let mut outcome = require_ids_once(document, &result.created_ids);
    if outcome.is_ok() && !replaces_document {
        outcome = require_no_text(document);
    }
    if let Err(failure) = outcome {
        undo_all(result.undo_steps, document);
        return Err(failure);
    }
    Ok(result)
}

fn require_no_text(document: &Diagram) -> Result<(), CoreFailure> {
    if document.dbml_text.is_some() {
        return Err(CoreFailure::new(
            ErrorCode::Unsupported,
            "Live editing does not support a diagram with DBML code yet",
        ));
    }
    Ok(())
}

/// Fails with `conflict` when one of the ids a batch made names two objects now. The ids come from
/// a browser, so they may be ones the document has.
fn require_ids_once(document: &Diagram, created_ids: &[Id]) -> Result<(), CoreFailure> {
    if created_ids.is_empty() {
        return Ok(());
    }
    let created: HashSet<&str> = created_ids.iter().map(String::as_str).collect();
    let schema = &document.schema;
    let ids = std::iter::once(&document.id)
        .chain(schema.schemas.iter().map(|namespace| &namespace.id))
        .chain(schema.enums.iter().map(|named_enum| &named_enum.id))
        .chain(
            schema
                .relationships
                .iter()
                .map(|relationship| &relationship.id),
        )
        .chain(schema.groups.iter().map(|group| &group.id))
        .chain(schema.notes.iter().map(|note| &note.id))
        .map(String::as_str)
        .chain(schema.tables.iter().flat_map(ids_in_table));
    let mut seen = HashSet::new();
    for id in ids.filter(|id| created.contains(id)) {
        if !seen.insert(id) {
            return Err(CoreFailure::with_details(
                ErrorCode::Conflict,
                format!("An object with id {id} already exists"),
                Map::from_iter([("id".to_string(), json!(id))]),
            ));
        }
    }
    Ok(())
}
