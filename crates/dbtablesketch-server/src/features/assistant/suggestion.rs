//! The changes an answer suggests (AI-03, AI-05). They come in parts, one call of `suggest_changes`
//! each, and the core runs every part on a copy of the diagram, after the parts before it, whole or not
//! at all. Nothing is stored: a suggestion that was checked is a list of operations for the browser.
//!
//! Nothing here has a `Debug`, so that no suggestion can reach a log line by accident.

use std::sync::Arc;

use dbtablesketch_core::editing::{REFUSED_IN_PROPOSALS, REFUSED_OPERATIONS};
use dbtablesketch_core::file_format::{read_document, write_document};
use dbtablesketch_core::import::LARGEST_IMPORT_BYTES;
use dbtablesketch_core::model::Diagram;
use dbtablesketch_core::protocol::{Bytes, CoreFailure};
use serde_json::{Value, json};
use tokio::task::spawn_blocking;

use super::schema_for_a_model::AskedDiagram;
use crate::error::AppError;
use crate::features::auth::clock::Clock;
use crate::features::diagram_making::import_places::ImportPlaces;
use crate::features::diagram_making::patch_input::{PatchProblem, read_patch};
use crate::features::diagram_making::patch_review::review_patch;

/// The most tables a suggestion may add (AI-03.6).
pub const MOST_ADDED_TABLES: usize = 500;

/// The most bytes the operations of a suggestion may have together (AI-03.6), as the model wrote them.
pub const LARGEST_SUGGESTION_BYTES: usize = LARGEST_IMPORT_BYTES;

/// How often parts that failed go back to the model in one answer (AI-03.3).
pub const MOST_FAILED_TURNS: usize = 3;

/// Why a part without any effect is refused.
const CHANGES_NOTHING: &str = "It changes nothing.";

/// The most characters of a reason, which can quote what the model wrote.
const LONGEST_REASON: usize = 2_000;

/// A part that did not fit the diagram.
#[derive(Clone, PartialEq, Eq)]
pub struct RefusedPart {
    /// The operation it stopped at, from 0, when it was one of them.
    pub operation_index: Option<u64>,
    /// Why, with the names of the diagram's objects in it.
    pub reason: String,
}

impl RefusedPart {
    fn whole(reason: impl Into<String>) -> Self {
        Self {
            operation_index: None,
            reason: reason.into(),
        }
    }
}

/// What became of a part.
pub enum PartOutcome {
    /// It fits, and the suggestion has it now.
    Kept {
        /// How many tables the suggestion adds by now.
        added_table_count: usize,
    },
    /// It did not fit, and the model may send it again.
    SendAgain(RefusedPart),
    /// It did not fit, and the model had its tries.
    LeftOut(RefusedPart),
}

/// A suggestion with all its parts.
pub struct CheckedSuggestion {
    /// The operations in order, with the ids that the new objects have from now on and the places of
    /// what has none from the model.
    pub operations: Vec<Value>,
    /// How many tables it adds.
    pub added_table_count: usize,
}

/// The parts of one answer so far.
pub struct SuggestionSoFar {
    /// The diagram as it is stored, without its text of code mode.
    document: Arc<str>,
    clock: Arc<dyn Clock>,
    import_places: Arc<ImportPlaces>,
    /// The largest document the server stores (SV-05.8).
    max_diagram_bytes: usize,
    /// The operations of the parts that were kept, with the ids the model gave.
    operations: Vec<Value>,
    operation_bytes: usize,
    part_count: usize,
    /// The document with these parts, as the core's review has it.
    document_with_parts: Value,
    added_table_count: usize,
    has_part_in_this_turn: bool,
    has_failed_in_this_turn: bool,
    failed_turn_count: usize,
    /// What failed in the last turn that had a part, and may come again.
    waiting_parts: Vec<RefusedPart>,
    left_out_parts: Vec<RefusedPart>,
}

impl SuggestionSoFar {
    /// A suggestion without any part. Writes the whole document, so on a large diagram it takes many
    /// milliseconds.
    pub fn new(
        asked_diagram: &AskedDiagram,
        clock: Arc<dyn Clock>,
        import_places: Arc<ImportPlaces>,
        max_diagram_bytes: usize,
    ) -> Self {
        let mut diagram = asked_diagram.diagram.clone();
        // A review answers the document without it, and it would be read for nothing.
        diagram.dbml_text = None;
        let document = write_document(&diagram);
        Self {
            document_with_parts: Bytes::marker_of(document.as_bytes()),
            document: document.into(),
            clock,
            import_places,
            max_diagram_bytes,
            operations: Vec::new(),
            operation_bytes: 0,
            part_count: 0,
            added_table_count: 0,
            has_part_in_this_turn: false,
            has_failed_in_this_turn: false,
            failed_turn_count: 0,
            waiting_parts: Vec::new(),
            left_out_parts: Vec::new(),
        }
    }

    /// Runs the parts of an answer that was cut off again, as one part before all others. They come
    /// from the browser, so anybody could have written them: whatever a part of the model is refused
    /// for, they are refused for too, and they count for the same bounds.
    pub async fn begin_with(
        &mut self,
        operations: Vec<Value>,
    ) -> Result<Result<(), RefusedPart>, AppError> {
        match operations_of_patch(json!({ "ops": operations })) {
            Ok(operations) => self.try_operations(operations).await,
            Err(refused_part) => Ok(Err(refused_part)),
        }
    }

    /// The diagram with the parts so far, in which new objects have the ids their writer gave.
    pub async fn diagram_with_parts(&self) -> Result<Diagram, AppError> {
        let document_with_parts = self.document_with_parts.clone();
        // Reading a large document takes many milliseconds.
        spawn_blocking(move || read_reviewed_document(&document_with_parts))
            .await
            .map_err(AppError::internal)?
    }

    /// Says that the model gets the results of its calls now and answers again. All parts that fail in
    /// one turn go back together, which is one try.
    pub fn next_turn(&mut self) {
        self.has_part_in_this_turn = false;
        self.has_failed_in_this_turn = false;
    }

    /// Tries a part on the diagram with the parts before it, and keeps it whole or not at all.
    pub async fn add_part(&mut self, arguments: &str) -> Result<PartOutcome, AppError> {
        if !self.has_part_in_this_turn {
            self.has_part_in_this_turn = true;
            // The model was asked to send these again, and this turn is its answer to that.
            self.waiting_parts.clear();
        }
        let tried = match operations_of_part(arguments) {
            Ok(operations) => self.try_operations(operations).await?,
            Err(refused_part) => Err(refused_part),
        };
        Ok(match tried {
            Ok(()) => PartOutcome::Kept {
                added_table_count: self.added_table_count,
            },
            Err(refused_part) => self.refuse(refused_part),
        })
    }

    /// Tries a patch alone on the stored diagram, as if this suggestion had no part, and gives it with the
    /// ids of what it makes. It is refused for whatever a part is refused for, and is no part itself.
    pub async fn check_alone(
        &self,
        patch: Value,
    ) -> Result<Result<CheckedSuggestion, RefusedPart>, AppError> {
        let operations = match operations_of_patch(patch) {
            Ok(operations) => operations,
            Err(refused_part) => return Ok(Err(refused_part)),
        };
        let review = match self.review(operations, true).await? {
            Ok(review) => review,
            Err(failure) => return Ok(Err(refused_by_the_core(failure, 0))),
        };
        let added_table_count = added_table_count(&review);
        if added_table_count > MOST_ADDED_TABLES {
            return Ok(Err(too_many_tables(added_table_count)));
        }
        if review["bytes"] == self.stored_document() {
            return Ok(Err(RefusedPart::whole(CHANGES_NOTHING)));
        }
        checked_suggestion(review).map(Ok)
    }

    /// The operations of the parts that were kept by now, in order, with the ids the model gave.
    pub fn operations(&self) -> &[Value] {
        &self.operations
    }

    /// How many parts were kept by now.
    pub fn part_count(&self) -> usize {
        self.part_count
    }

    /// How many tables they add together.
    pub fn added_table_count(&self) -> usize {
        self.added_table_count
    }

    /// The parts that never fit: those the model had its tries for, and those it did not send again.
    pub fn left_out(&self) -> impl Iterator<Item = &RefusedPart> {
        self.left_out_parts.iter().chain(&self.waiting_parts)
    }

    /// All parts as one suggestion, `None` when they change nothing. The objects they make get their ids
    /// here, once.
    pub async fn finish(&self) -> Result<Option<CheckedSuggestion>, AppError> {
        if self.operations.is_empty() || self.document_with_parts == self.stored_document() {
            return Ok(None);
        }
        let review = self
            .review(self.operations.clone(), true)
            .await?
            .map_err(|_| AppError::internal("parts that fitted do not fit together"))?;
        checked_suggestion(review).map(Some)
    }

    fn stored_document(&self) -> Value {
        Bytes::marker_of(self.document.as_bytes())
    }

    async fn try_operations(
        &mut self,
        part: Vec<Value>,
    ) -> Result<Result<(), RefusedPart>, AppError> {
        let part_bytes = serde_json::to_vec(&part).map_err(AppError::internal)?.len();
        let operation_bytes = self.operation_bytes + part_bytes;
        if operation_bytes > LARGEST_SUGGESTION_BYTES {
            return Ok(Err(RefusedPart::whole(
                "All changes together are larger than 10 MB.",
            )));
        }
        let earlier_count = self.operations.len();
        let operations = [self.operations.as_slice(), &part].concat();
        // Always from the stored document on, as the whole suggestion runs in the end.
        let mut review = match self.review(operations.clone(), false).await? {
            Ok(review) => review,
            Err(failure) => return Ok(Err(refused_by_the_core(failure, earlier_count))),
        };
        let added_table_count = added_table_count(&review);
        if added_table_count > MOST_ADDED_TABLES {
            return Ok(Err(too_many_tables(added_table_count)));
        }
        let document_with_part = review["bytes"].take();
        if document_with_part == self.document_with_parts {
            return Ok(Err(RefusedPart::whole(CHANGES_NOTHING)));
        }
        self.operations = operations;
        self.operation_bytes = operation_bytes;
        self.part_count += 1;
        self.document_with_parts = document_with_part;
        self.added_table_count = added_table_count;
        Ok(Ok(()))
    }

    async fn review(
        &self,
        operations: Vec<Value>,
        gives_ids: bool,
    ) -> Result<Result<Value, CoreFailure>, AppError> {
        let place = self.import_places.take().await?;
        let review = review_patch(
            self.document.clone(),
            operations,
            gives_ids,
            self.clock.clone(),
            self.max_diagram_bytes,
        );
        // In a task of its own: an answer can be given up at any moment, and its place is taken until
        // the review is over.
        tokio::spawn(async move {
            let _place = place;
            review.await
        })
        .await
        .map_err(AppError::internal)?
    }

    fn refuse(&mut self, refused_part: RefusedPart) -> PartOutcome {
        if !self.has_failed_in_this_turn {
            self.has_failed_in_this_turn = true;
            self.failed_turn_count += 1;
        }
        if self.failed_turn_count <= MOST_FAILED_TURNS {
            self.waiting_parts.push(refused_part.clone());
            return PartOutcome::SendAgain(refused_part);
        }
        // A model that sends the same part once more adds no second line.
        if !self.left_out_parts.contains(&refused_part) {
            self.left_out_parts.push(refused_part.clone());
        }
        PartOutcome::LeftOut(refused_part)
    }
}

/// The diagram in the document of the core's review.
fn read_reviewed_document(document: &Value) -> Result<Diagram, AppError> {
    let not_readable = || AppError::internal("the core's review has no readable document");
    let Bytes(document) = Bytes::from_json(document).ok_or_else(not_readable)?;
    let read = read_document(&document).map_err(|_| not_readable())?;
    Ok(read.diagram)
}

/// The operations in the arguments of a call, which can be anything.
fn operations_of_part(arguments: &str) -> Result<Vec<Value>, RefusedPart> {
    let patch: Value = serde_json::from_str(arguments)
        .map_err(|_| RefusedPart::whole("It is not JSON, or is nested too deep."))?;
    operations_of_patch(patch)
}

/// The operations of a patch, whose shape and size are checked here and each operation by the core.
fn operations_of_patch(patch: Value) -> Result<Vec<Value>, RefusedPart> {
    let operations = read_patch(patch).map_err(|problem| {
        RefusedPart::whole(match problem {
            PatchProblem::TooLarge => "It is larger than 10 MB.",
            PatchProblem::OtherVersion => "It is not of version 1 of the patch format.",
            PatchProblem::WrongShape => {
                "It is not an object with `version` and `ops`, a list of at least one operation, and \
                 nothing else."
            }
            PatchProblem::TooDeep => "Its operations are nested too deep.",
        })
    })?;
    // The core would name the place among the operations of all parts.
    match operations
        .iter()
        .position(|operation| !operation["op"].is_string())
    {
        Some(position) => Err(RefusedPart {
            operation_index: u64::try_from(position).ok(),
            reason: "The operation has no name in `op`.".to_owned(),
        }),
        None => Ok(operations),
    }
}

/// The core's failure for this part alone, which has `earlier_count` operations of other parts before it.
fn refused_by_the_core(failure: CoreFailure, earlier_count: usize) -> RefusedPart {
    let detail = |name: &str| failure.details.as_ref()?.get(name);
    let operation_index = detail("op_index")
        .and_then(Value::as_u64)
        .and_then(|position| position.checked_sub(u64::try_from(earlier_count).ok()?));
    let refused_operation = detail("op")
        .and_then(Value::as_str)
        .filter(|name| REFUSED_OPERATIONS.contains(name) || REFUSED_IN_PROPOSALS.contains(name));
    let reason = match refused_operation {
        Some(name) => format!("A suggestion cannot have the operation {name}."),
        None => shortened(&failure.message, LONGEST_REASON),
    };
    RefusedPart {
        operation_index,
        reason,
    }
}

fn too_many_tables(added_table_count: usize) -> RefusedPart {
    RefusedPart::whole(format!(
        "One answer can add at most {MOST_ADDED_TABLES} tables, and with this part it would add \
         {added_table_count}."
    ))
}

/// The operations of a review that gave ids.
fn checked_suggestion(mut review: Value) -> Result<CheckedSuggestion, AppError> {
    let Value::Array(operations) = review["ops"].take() else {
        return Err(AppError::internal("the core's review has no operations"));
    };
    Ok(CheckedSuggestion {
        operations,
        added_table_count: added_table_count(&review),
    })
}

fn added_table_count(review: &Value) -> usize {
    let added = review["added"].as_array().into_iter().flatten();
    added.filter(|object| object["kind"] == "table").count()
}

/// The text up to this many characters, with three dots when there was more.
pub(super) fn shortened(text: &str, longest: usize) -> String {
    match text.char_indices().nth(longest) {
        Some((end, _)) => format!("{}...", &text[..end]),
        None => text.to_owned(),
    }
}
