//! A sent patch, run once on a copy of its diagram before anything is stored (PR-01.2, PR-01.3). The core
//! judges it (`patch.review`): it runs the operations, gives what they make its ids and lists what
//! changes. This only asks it, where no input can end the process, and says why a patch is refused.

use std::sync::Arc;

use dbtablesketch_core::file_format::{read_document, write_compact_json};
use dbtablesketch_core::protocol::{Bytes, CoreFailure, ErrorCode};
use serde_json::{Value, json};

use super::proposal::ChangeCounts;
use crate::error::AppError;
use crate::features::auth::clock::Clock;
use crate::features::diagram_making::{CoreSession, SNAP_STEP, run_on_import_thread};

/// The lists of a review that are kept with the proposal, to tell later what was edited since (PR-05.2).
const KEPT_LISTS: [&str; 4] = ["added", "changed", "removed", "schemas"];

/// The most characters of one word of a refusal. A longer one can only be quoted from the patch or the
/// diagram.
const LONGEST_WORD: usize = 100;

/// The most characters of a refusal.
const LONGEST_MESSAGE: usize = 400;

/// What stands for the characters left out.
const LEFT_OUT: char = '\u{2026}';

/// A patch that runs on its diagram and changes it. Not `Debug`, so nothing of it is in a log line.
pub struct TriedPatch {
    /// The operations as JSON, with the ids of what they make and the places of new objects. They give the
    /// same diagram whenever they run on the same document.
    pub patch: String,
    /// The listed changes with their old values, as JSON.
    pub first_changes: String,
    /// How many changes it has.
    pub counts: ChangeCounts,
    /// The document with the patch, without its DBML text.
    pub document: String,
}

/// Runs the operations, which [`read_patch`](crate::features::diagram_making::patch_input::read_patch)
/// gives, on a copy of the document. 422 `invalid_schema` with the operation and the core's words when one
/// does not run, 422 `no_changes` when nothing differs afterwards, neither in the schema nor in the
/// layout. 413 `diagram_too_large` when the diagram with it would be longer than `max_diagram_bytes` and
/// than it is, since nobody could apply it, and 413 `schema_too_large`, before the memory is used, for one
/// that adds far more than that. It takes a processor as an import does, so whoever calls it holds one of the
/// [`ImportPlaces`](crate::features::diagram_making::import_places::ImportPlaces).
pub async fn try_patch(
    document: String,
    operations: Vec<Value>,
    clock: Arc<dyn Clock>,
    max_diagram_bytes: usize,
) -> Result<TriedPatch, AppError> {
    run_on_import_thread(move || review_patch(&document, operations, clock, max_diagram_bytes))
        .await?
}

/// As [`try_patch`], on the thread it is called on.
fn review_patch(
    document: &str,
    operations: Vec<Value>,
    clock: Arc<dyn Clock>,
    max_diagram_bytes: usize,
) -> Result<TriedPatch, AppError> {
    let operations = Value::Array(operations);
    let (mut review, counts) =
        review_operations(document, operations, true, clock, max_diagram_bytes)?;
    let Some(Bytes(tried_document)) = Bytes::from_json(&review["bytes"]) else {
        return Err(AppError::internal("the core wrote no document"));
    };
    let tried_length = stored_length(&tried_document)?;
    // Whoever has a document that is too long already can make it shorter, as with a live batch.
    if tried_length > max_diagram_bytes && tried_length > stored_length(document.as_bytes())? {
        return Err(AppError::DiagramTooLarge);
    }
    let first_changes: Value = KEPT_LISTS
        .into_iter()
        .map(|name| (name.to_owned(), review[name].take()))
        .collect();
    Ok(TriedPatch {
        patch: review["ops"].to_string(),
        first_changes: first_changes.to_string(),
        counts,
        document: String::from_utf8(tried_document).map_err(AppError::internal)?,
    })
}

/// The core's review of the operations on the document, and how many changes it lists, on the thread it is
/// called on. With `gives_ids` what they make gets new ids, as when a patch is sent; without, they keep
/// theirs. The refusals are those of [`try_patch`] but `diagram_too_large`.
pub(super) fn review_operations(
    document: &str,
    operations: Value,
    gives_ids: bool,
    clock: Arc<dyn Clock>,
    max_diagram_bytes: usize,
) -> Result<(Value, ChangeCounts), AppError> {
    let mut session = CoreSession::new(clock, max_diagram_bytes);
    session
        .request(
            "open",
            json!({ "bytes": Bytes::marker_of(document.as_bytes()) }),
        )
        .map_err(|_| AppError::internal("the document of a stored diagram is not readable"))?;
    let review = session
        .request(
            "patch.review",
            json!({ "ops": operations, "gives_ids": gives_ids, "snap_step": SNAP_STEP }),
        )
        .map_err(refusal)?;
    let counts = counts_of(&review);
    if [counts.added, counts.changed, counts.removed, counts.layout] == [0; 4] {
        return Err(AppError::NoChanges);
    }
    Ok((review, counts))
}

/// How many bytes a document has as the server writes it, whatever lines and spaces it has now.
fn stored_length(document: &[u8]) -> Result<usize, AppError> {
    let read = read_document(document)
        .map_err(|_| AppError::internal("the document of a proposal is not readable"))?;
    Ok(write_compact_json(&read.diagram).len())
}

/// How many entries the lists of a review have, named schemas counted with the other objects.
fn counts_of(review: &Value) -> ChangeCounts {
    let length = |list: &Value| {
        let length = list.as_array().map_or(0, Vec::len);
        i64::try_from(length).unwrap_or(i64::MAX)
    };
    let with_schemas = |name: &str| length(&review[name]) + length(&review["schemas"][name]);
    ChangeCounts {
        added: with_schemas("added"),
        changed: with_schemas("changed"),
        removed: with_schemas("removed"),
        layout: length(&review["layout_changes"]),
    }
}

/// The answer to a patch the core does not run. The core's words go along, since whoever sends the patch
/// may read the diagram they name. A failure of the core itself is told without them: its cause is
/// written to the log, where nothing of a patch belongs.
fn refusal(failure: CoreFailure) -> AppError {
    let operation_index = failure
        .details
        .as_ref()
        .and_then(|details| details.get("op_index")?.as_u64());
    match failure.code {
        ErrorCode::Internal | ErrorCode::NoDocument | ErrorCode::Cancelled => {
            AppError::internal("the core failed while it tried a patch")
        }
        ErrorCode::TooLarge => AppError::SchemaTooLarge,
        // No operation is at fault: the stored diagram is of a newer version.
        ErrorCode::Unsupported if operation_index.is_none() => AppError::FormatTooNew,
        _ => AppError::InvalidSchema {
            message: shortened(&failure.message).into(),
            line: None,
            column: None,
            operation_index,
        },
    }
}

/// The message with what it quotes cut: an id or a name can be as long as the patch, and the words after
/// it still say what is wrong.
pub(crate) fn shortened(message: &str) -> String {
    let words: Vec<String> = message
        .split(' ')
        .map(|word| cut(word, LONGEST_WORD))
        .collect();
    cut(&words.join(" "), LONGEST_MESSAGE)
}

/// The text, or its beginning when it has more characters than this.
fn cut(text: &str, most_characters: usize) -> String {
    match text.char_indices().nth(most_characters) {
        None => text.to_owned(),
        Some((end, _)) => format!("{}{LEFT_OUT}", &text[..end]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: PR-01.2
    #[test]
    fn pr_01_2_a_refusal_quotes_the_beginning_of_a_long_id() {
        let message = format!("Table {} does not exist", "ü".repeat(LONGEST_WORD + 1));
        let expected = format!("Table {}\u{2026} does not exist", "ü".repeat(LONGEST_WORD));
        assert_eq!(shortened(&message), expected);
        let whole = format!("Table {} does not exist", "ü".repeat(LONGEST_WORD));
        assert_eq!(shortened(&whole), whole);
    }

    // AC: PR-01.2
    #[test]
    fn pr_01_2_a_refusal_has_a_longest_length() {
        let message = shortened(&"many words ".repeat(1_000));
        assert_eq!(message.chars().count(), LONGEST_MESSAGE + 1);
        assert!(message.ends_with(LEFT_OUT));
    }

    // AC: PR-01.2
    #[test]
    fn pr_01_2_a_failure_of_the_core_is_told_without_its_words() {
        let failure = CoreFailure::new(ErrorCode::Internal, "stopped at marmalade");
        let AppError::Internal(cause) = refusal(failure) else {
            panic!("a failure of the core is the server's");
        };
        assert!(!cause.to_string().contains("marmalade"));
    }
}
