//! A stored document with the batches after it.

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::live::{LiveBatch, LiveDocument};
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

/// Runs the batch that comes right after the document. After a failure, which means what it does in
/// [`run_stored_batches`], the document must not be used any more.
pub fn run_stored_batch(
    live_document: &mut LiveDocument,
    content: &BatchContent,
) -> Result<(), AppError> {
    let operations: Value = serde_json::from_str(content.operations.get())
        .map_err(|_| AppError::internal("a stored batch is not readable"))?;
    let batch = LiveBatch {
        operations: &operations,
        created_ids: &content.created_ids,
        updated_at: &content.updated_at,
        code_changes: None,
    };
    let run = live_document
        .run(batch, &mut Id::new)
        .map_err(|_| AppError::internal("a stored batch does not run on its document"))?;
    if run.created_ids != content.created_ids {
        return Err(AppError::internal("a stored batch lacks an id it made"));
    }
    Ok(())
}
