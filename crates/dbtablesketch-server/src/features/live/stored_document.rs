//! A stored document with the batches after it.

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::live::{CodeBatch, LiveBatch, LiveDocument};
use dbtablesketch_core::model::Id;
use serde_json::Value;

use super::repository::BatchContent;
use crate::error::AppError;

/// The document at `document_revision` with the batches run on it, which come in order right after
/// it. Takes many milliseconds on a large diagram, so callers run it with
/// `tokio::task::spawn_blocking`.
///
/// A batch ran before it was stored, so one that fails means that the stored rows are damaged. The
/// error says no more, since it goes to the log.
pub fn run_stored_batches(
    document: &str,
    document_revision: i64,
    batches: &[BatchContent],
) -> Result<LiveDocument, AppError> {
    let read = read_document(document.as_bytes())
        .map_err(|_| AppError::internal("a stored document is not readable"))?;
    let revision = u64::try_from(document_revision).map_err(AppError::internal)?;
    let mut live_document = LiveDocument::new(read.diagram, revision);
    for content in batches {
        run_stored_batch(&mut live_document, content)?;
    }
    Ok(live_document)
}

/// Runs the batch that comes right after the document, and reads no code for it. After a failure, which means what it does in
/// [`run_stored_batches`], the document must not be used any more.
pub fn run_stored_batch(
    live_document: &mut LiveDocument,
    content: &BatchContent,
) -> Result<(), AppError> {
    let not_readable = || AppError::internal("a stored batch is not readable");
    let run = match (&content.operations, &content.schema_change) {
        (Some(operations), None) => {
            let operations: Value =
                serde_json::from_str(operations.get()).map_err(|_| not_readable())?;
            let batch = LiveBatch {
                operations: &operations,
                created_ids: &content.created_ids,
                updated_at: &content.updated_at,
                code_changes: content.code_changes.as_deref(),
            };
            live_document.run(batch, &mut Id::new)
        }
        (None, Some(schema_change)) => live_document.run_code(CodeBatch {
            schema_change,
            code_changes: content.code_changes.as_deref().ok_or_else(not_readable)?,
            created_ids: &content.created_ids,
            updated_at: &content.updated_at,
            first_text: content.first_text.as_deref(),
        }),
        _ => return Err(not_readable()),
    };
    let run = run.map_err(|_| AppError::internal("a stored batch does not run on its document"))?;
    if run.created_ids != content.created_ids {
        return Err(AppError::internal("a stored batch lacks an id it made"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use dbtablesketch_core::defaults::{NewDiagram, new_diagram};
    use dbtablesketch_core::file_format::write_compact_json;
    use dbtablesketch_core::model::Dialect;
    use serde_json::json;

    use super::*;

    fn document() -> String {
        let diagram = new_diagram(NewDiagram {
            id: "diagram".to_owned(),
            name: "Library".to_owned(),
            dialect: Dialect::Postgresql,
            settings: &serde_json::Map::new(),
            now: "2026-12-27T00:00:00.000Z".to_owned(),
            app_version: "0.0.0".to_owned(),
        })
        .expect("a new diagram");
        write_compact_json(&diagram)
    }

    fn content(batch: Value) -> BatchContent {
        serde_json::from_value(batch).expect("the batch is read")
    }

    #[test]
    fn a_batch_of_a_version_without_code_still_runs() {
        let batch = content(json!({
            "operations": [{ "op": "diagram.update", "set": { "name": "Archive" } }],
            "created_ids": [], "updated_at": "2026-12-27T10:00:00.000Z",
        }));
        assert!(batch.code_changes.is_none() && !batch.is_code_written_again);
        let run = run_stored_batches(&document(), 4, &[batch]).expect("the batch runs");
        assert_eq!(run.diagram().name, "Archive");
        assert_eq!(run.revision(), 5);
    }

    #[test]
    fn typed_code_runs_in_the_text_that_was_stored_with_it() {
        let batch = content(json!({
            "schema_change": { "name": "Archive" }, "first_text": "// Of another version\n",
            "code_changes": [{ "from": 3, "to": 3, "insert": "Written. " }],
            "created_ids": [], "updated_at": "2026-12-27T10:00:00.000Z",
        }));
        let run = run_stored_batches(&document(), 4, &[batch]).expect("the batch runs");
        let text = run.diagram().dbml_text.as_deref();
        assert_eq!(text, Some("// Written. Of another version\n"));
        assert_eq!(run.diagram().name, "Archive");
    }

    #[test]
    fn a_batch_with_neither_kind_of_change_is_damaged() {
        let batch = content(json!({ "created_ids": [], "updated_at": "2026-12-27T10:00:00.000Z" }));
        assert!(run_stored_batches(&document(), 4, &[batch]).is_err());
    }
}
