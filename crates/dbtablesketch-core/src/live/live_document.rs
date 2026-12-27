//! The document that everybody edits, as the server has it: batches run on it one after the other.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::written_fields::WrittenFields;
use crate::document_lookup::ids_in_table;
use crate::editing::{BatchResult, require_operations, run_live_operations, undo_all};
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

/// A diagram with the number of batches it has had.
#[derive(Debug, Clone, PartialEq)]
pub struct LiveDocument {
    diagram: Diagram,
    revision: u64,
}

impl LiveDocument {
    /// The diagram as it was at `revision`.
    pub fn new(diagram: Diagram, revision: u64) -> Self {
        Self { diagram, revision }
    }

    /// The diagram as it is now.
    pub fn diagram(&self) -> &Diagram {
        &self.diagram
    }

    /// The revision of the last batch.
    pub fn revision(&self) -> u64 {
        self.revision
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
        let operations = require_operations(Some(batch.operations), "batch")?;
        let result = run_batch(&mut self.diagram, operations, make_id, batch.created_ids)?;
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
) -> Result<BatchResult, CoreFailure> {
    let replaces_document =
        matches!(operations, [operation] if operation["op"] == "document.replace");
    if !replaces_document {
        require_no_text(document)?;
    }
    let result = run_live_operations(document, operations, make_id, created_ids)?;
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
