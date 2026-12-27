//! A batch as an editor sends it, and running it on the open document.

use std::sync::Arc;

use dbtablesketch_core::live::{
    BatchFailure, CodeConflict, EarlierBatch, LiveBatch, LiveDocument, find_reason, find_replaced,
};
use dbtablesketch_core::model::Id;
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode};
use dbtablesketch_core::timestamps::iso_timestamp;
use serde::Serialize;
use serde_json::value::{RawValue, to_raw_value};
use serde_json::{Map, Value, json};
use time::OffsetDateTime;

use super::repository::{BatchContent, NewBatch, StoredBatch};
use crate::error::AppError;
use crate::features::access::level::LEVEL_TOO_LOW_MESSAGE;
use crate::features::auth::clock::uuid_v7_at;
use crate::features::diagrams::service::list_fields_of;

/// The message when other servers were faster each time.
const TOO_MANY_CHANGES_MESSAGE: &str =
    "Too many changes came in at the same moment. Make the change again.";

/// The message for a batch that is too large or makes the diagram so.
const DIAGRAM_TOO_LARGE_MESSAGE: &str = "The diagram would be larger than this server takes.";

/// The message for a batch of typed code.
const CODE_NOT_SUPPORTED_MESSAGE: &str = "This server does not take changes of the code yet.";

/// A batch as its sender wrote it.
#[derive(Clone, Debug)]
pub struct SentBatch {
    /// The id its sender gave it, unique in the diagram.
    pub batch_id: String,
    /// The connection it came from; `None` for a document saved without one.
    pub connection_id: Option<String>,
    /// The last revision the sender had received.
    pub base_revision: i64,
    /// The ids it made in the sender's core, in order.
    pub created_ids: Vec<Id>,
    /// The list of operations.
    pub operations: Box<RawValue>,
}

impl SentBatch {
    /// The batch that puts this document in the place of the diagram's at `base_revision`, for one
    /// that was saved as a whole (RT-07.4).
    pub(super) fn of_saved_document(
        base_revision: i64,
        document: &str,
        now: OffsetDateTime,
    ) -> Result<Self, AppError> {
        let operations = json!([{ "op": "document.replace", "json": document }]);
        Ok(Self {
            batch_id: uuid_v7_at(now),
            connection_id: None,
            base_revision,
            created_ids: Vec::new(),
            operations: to_raw_value(&operations).map_err(AppError::internal)?,
        })
    }
}

/// Why a batch was refused, written as the protocol has it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(untagged)]
pub enum RefusalCode {
    /// The core's own code.
    Core(ErrorCode),
    /// A code of the server's.
    Server(&'static str),
}

/// A batch that was not taken: nothing changed, and only its sender is told.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct RefusedBatch {
    /// The id its sender gave it.
    pub batch_id: String,
    /// Why, for the editor.
    pub code: RefusalCode,
    /// Why, for the person.
    pub message: String,
    /// What it is about, with `user_id` when somebody else's change is the reason.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Map<String, Value>>,
}

impl RefusedBatch {
    /// The sender may not change the diagram.
    pub(super) fn level_too_low(batch_id: &str) -> Self {
        Self {
            batch_id: batch_id.to_owned(),
            code: RefusalCode::Server("forbidden"),
            message: LEVEL_TOO_LOW_MESSAGE.to_owned(),
            details: None,
        }
    }

    /// The batch, or the diagram after it, is larger than `DBTABLESKETCH_MAX_DIAGRAM_BYTES`.
    pub(super) fn diagram_too_large(batch_id: &str) -> Self {
        Self {
            batch_id: batch_id.to_owned(),
            code: RefusalCode::Server("diagram_too_large"),
            message: DIAGRAM_TOO_LARGE_MESSAGE.to_owned(),
            details: None,
        }
    }

    /// The batch holds typed code, which the server cannot put into the diagram's text yet.
    pub(super) fn code_not_supported(batch_id: &str) -> Self {
        Self::of_failure(
            batch_id,
            CoreFailure::new(ErrorCode::Unsupported, CODE_NOT_SUPPORTED_MESSAGE),
            None,
        )
    }

    /// The typed code does not fit the text of now.
    fn code_conflict(batch_id: &str, conflict: &CodeConflict) -> Self {
        Self {
            batch_id: batch_id.to_owned(),
            code: RefusalCode::Server("code_conflict"),
            message: conflict.message.to_owned(),
            details: Some(conflict.details()),
        }
    }

    /// Another server stored a batch first, each time this one ran.
    pub(super) fn too_many_changes(batch_id: &str) -> Self {
        Self::of_failure(
            batch_id,
            CoreFailure::new(ErrorCode::Conflict, TOO_MANY_CHANGES_MESSAGE),
            None,
        )
    }

    fn of_failure(batch_id: &str, failure: CoreFailure, reason: Option<&EarlierBatch>) -> Self {
        let mut details = failure.details;
        if let Some(user_id) = reason.and_then(|reason| reason.user_id.as_ref()) {
            details
                .get_or_insert_default()
                .insert("user_id".to_owned(), json!(user_id));
        }
        Self {
            batch_id: batch_id.to_owned(),
            code: RefusalCode::Core(failure.code),
            message: failure.message,
            details,
        }
    }
}

/// Runs the batch of `user_id` on the document. `earlier` are the batches after its base revision,
/// in order, and `most_bytes` is how long the document may become. When it is refused the document is
/// as it was. Takes some milliseconds on a large
/// diagram, so callers run it with `tokio::task::spawn_blocking`.
pub(super) fn run_sent_batch(
    live_document: &mut LiveDocument,
    diagram_id: &str,
    user_id: &str,
    sent: &SentBatch,
    earlier: &[Arc<StoredBatch>],
    now: OffsetDateTime,
    most_bytes: usize,
) -> Result<Result<NewBatch, RefusedBatch>, AppError> {
    let base_revision = u64::try_from(sent.base_revision).map_err(AppError::internal)?;
    let earlier = earlier
        .iter()
        .map(|batch| {
            Ok(EarlierBatch {
                revision: u64::try_from(batch.revision).map_err(AppError::internal)?,
                user_id: batch.user_id.clone(),
                written: batch.written.clone(),
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;
    // The text is JSON, but it can hold a number or a depth that no value can have.
    let Ok(operations) = serde_json::from_str::<Value>(sent.operations.get()) else {
        let failure = CoreFailure::new(ErrorCode::InvalidRequest, "The batch cannot be read");
        return Ok(Err(RefusedBatch::of_failure(&sent.batch_id, failure, None)));
    };
    let milliseconds = now.unix_timestamp_nanos() / 1_000_000;
    let updated_at = iso_timestamp(u64::try_from(milliseconds).map_err(AppError::internal)?);
    let batch = LiveBatch {
        operations: &operations,
        created_ids: &sent.created_ids,
        updated_at: &updated_at,
        code_changes: None,
    };
    let run = match live_document.run_within(batch, &mut || uuid_v7_at(now), most_bytes) {
        Ok(run) => run,
        Err(BatchFailure::DocumentTooLarge) => {
            return Ok(Err(RefusedBatch::diagram_too_large(&sent.batch_id)));
        }
        Err(BatchFailure::CodeConflict(conflict)) => {
            return Ok(Err(RefusedBatch::code_conflict(&sent.batch_id, &conflict)));
        }
        Err(BatchFailure::Core(failure)) => {
            let reason = find_reason(&failure, user_id, base_revision, &earlier);
            return Ok(Err(RefusedBatch::of_failure(
                &sent.batch_id,
                failure,
                reason,
            )));
        }
    };
    let replaced = find_replaced(&run.written, user_id, base_revision, &earlier);
    Ok(Ok(NewBatch {
        diagram_id: diagram_id.to_owned(),
        revision: i64::try_from(run.revision).map_err(AppError::internal)?,
        batch_id: sent.batch_id.clone(),
        content: BatchContent {
            operations: sent.operations.clone(),
            created_ids: run.created_ids,
            updated_at: run.updated_at,
            connection_id: sent.connection_id.clone(),
            replaced,
        },
        written: run.written,
        list_fields: list_fields_of(live_document.diagram())?,
        created_at: now,
    }))
}
