//! A batch as an editor sends it, and running it on the open document.

use std::sync::Arc;

use dbtablesketch_core::live::{
    BatchFailure, CodeConflict, CreatedObject, EarlierBatch, EarlierCode, LiveBatch, LiveDocument,
    OwnWaiting, RunBatch, TypedBatch, find_reason, find_replaced,
};
use dbtablesketch_core::model::{Diagram, Id};
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode, TextChange};
use dbtablesketch_core::timestamps::iso_timestamp;
use serde::Serialize;
use serde_json::value::{RawValue, to_raw_value};
use serde_json::{Map, Value, json};
use time::OffsetDateTime;

use super::code_readings::CodeReading;
use super::recent_batches::code_bytes;
use super::repository::{BatchContent, NewBatch, StoredBatch};
use crate::error::{AppError, DIAGRAM_LOCKED_CODE};
use crate::features::access::level::LEVEL_TOO_LOW_MESSAGE;
use crate::features::auth::clock::uuid_v7_at;
use crate::features::diagrams::diagram_lock::is_same_but_for_lock;
use crate::features::diagrams::service::list_fields_of;
use crate::features::discussions::anchor::{named_objects, names_of_removed, objects_of};

/// The message when other servers were faster each time.
const TOO_MANY_CHANGES_MESSAGE: &str =
    "Too many changes came in at the same moment. Make the change again.";

/// The message for a batch that is too large or makes the diagram so.
const DIAGRAM_TOO_LARGE_MESSAGE: &str = "The diagram would be larger than this server takes.";

/// A batch as its sender wrote it.
#[derive(Clone, Debug)]
pub struct SentBatch {
    /// The id its sender gave it, unique in the diagram.
    pub batch_id: String,
    /// The connection it came from; `None` for a document saved without one.
    pub connection_id: Option<String>,
    /// The last revision the sender had received.
    pub base_revision: i64,
    /// What it changes.
    pub change: SentChange,
}

/// What a sent batch changes.
#[derive(Clone, Debug)]
pub enum SentChange {
    /// The diagram.
    Operations {
        /// The list of operations.
        operations: Box<RawValue>,
        /// The ids they made in the sender's core, in order.
        created_ids: Vec<Id>,
    },
    /// Its DBML text, which was typed.
    Code(SentCode),
}

/// Typed code as its sender wrote it.
#[derive(Clone, Debug, Default)]
pub struct SentCode {
    /// The edits, placed in the text of the `base_revision` with `own_waiting` made.
    pub code_changes: Vec<TextChange>,
    /// The sender's batches that were on their way when they typed it, oldest first.
    pub own_waiting: Vec<OwnWaiting>,
    /// The new objects, in the order the sender's reader met them.
    pub created_objects: Vec<CreatedObject>,
    /// For an undo or a redo of typed code, what the step changed.
    pub reverts: Option<Box<RawValue>>,
}

impl SentChange {
    /// About how long it is, to compare with how long a batch may be.
    pub(super) fn bytes(&self) -> usize {
        match self {
            Self::Operations { operations, .. } => operations.get().len(),
            Self::Code(code) => {
                let own_waiting = code.own_waiting.iter();
                let own_changes = own_waiting.filter_map(|own| own.code_changes.as_deref());
                let created_objects = code.created_objects.iter();
                let names = created_objects.map(|object| object.name.len() + object.id.len());
                code_bytes(&code.code_changes)
                    + own_changes.map(code_bytes).sum::<usize>()
                    + names.sum::<usize>()
                    + code
                        .reverts
                        .as_ref()
                        .map_or(0, |reverts| reverts.get().len())
            }
        }
    }

    /// How much of a text it has the server read on this document.
    pub(super) fn code_reading(&self, live_document: &LiveDocument) -> CodeReading {
        let Self::Operations { operations, .. } = self else {
            return CodeReading::WholeText;
        };
        // Another document can bring a text. One that only names the operation in some other field
        // waits for a place that it does not need, and that is all.
        if operations.get().contains("document.replace") {
            return CodeReading::WholeText;
        }
        match &live_document.diagram().dbml_text {
            None => CodeReading::Nothing,
            Some(_) if live_document.is_code_read() => CodeReading::Blocks,
            Some(_) => CodeReading::WholeText,
        }
    }
}

impl SentBatch {
    /// The batch that puts this document in the place of the diagram's at `base_revision`, for one
    /// that was saved as a whole (RT-07.4). `saved` is the document as the core read it, and `before` the
    /// diagram at that revision.
    ///
    /// When only the lock differs the batch does nothing else, which is all that a locked diagram takes
    /// (DM-12.6). Else a document that is locked locks the diagram after it took its place.
    pub(super) fn of_saved_document(
        base_revision: i64,
        document: &str,
        saved: &Diagram,
        before: &Diagram,
        now: OffsetDateTime,
    ) -> Result<Self, AppError> {
        let is_locked = saved.settings.locked;
        let lock = json!({ "op": "diagram.lock", "locked": is_locked });
        let is_about_lock = is_locked || before.settings.locked;
        let operations = if is_about_lock && is_same_but_for_lock(before, saved) {
            vec![lock]
        } else {
            let replacing = json!({ "op": "document.replace", "json": document });
            let locking = is_locked.then_some(lock);
            [replacing].into_iter().chain(locking).collect()
        };
        Ok(Self {
            batch_id: uuid_v7_at(now),
            connection_id: None,
            base_revision,
            change: SentChange::Operations {
                operations: to_raw_value(&operations).map_err(AppError::internal)?,
                created_ids: Vec::new(),
            },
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
    /// Whether the person's level is the reason, and nothing about the batch.
    pub(super) fn is_for_the_level(&self) -> bool {
        matches!(self.code, RefusalCode::Server("forbidden"))
    }

    /// What a request answers whose batch was refused for the diagram's sake; `None` when the batch itself
    /// is the reason.
    pub(super) fn request_answer(&self) -> Option<AppError> {
        match self.code {
            RefusalCode::Server(DIAGRAM_LOCKED_CODE) => Some(AppError::DiagramLocked),
            RefusalCode::Server("diagram_too_large") => Some(AppError::DiagramTooLarge),
            _ => None,
        }
    }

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
        let code = match failure.code {
            ErrorCode::Locked => RefusalCode::Server(DIAGRAM_LOCKED_CODE),
            code => RefusalCode::Core(code),
        };
        Self {
            batch_id: batch_id.to_owned(),
            code,
            message: failure.message,
            details,
        }
    }
}

/// Runs the batch of `user_id` on the document. `earlier` are the batches after its base revision,
/// in order, and `most_bytes` is how long the document may become. When it is refused the document is
/// as it was. Takes some milliseconds on a large diagram, and hundreds when it reads a whole text, so
/// callers run it with `tokio::task::spawn_blocking` and a place for [`SentChange::code_reading`].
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
    let earlier_batches = earlier
        .iter()
        .map(|batch| {
            Ok(EarlierBatch {
                revision: u64::try_from(batch.revision).map_err(AppError::internal)?,
                user_id: batch.user_id.clone(),
                written: batch.written.clone(),
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;
    let milliseconds = now.unix_timestamp_nanos() / 1_000_000;
    let updated_at = iso_timestamp(u64::try_from(milliseconds).map_err(AppError::internal)?);
    // Whether something goes is known only after the run, and then its name is gone too.
    let objects_before = named_objects(live_document.diagram());
    let run = match &sent.change {
        SentChange::Operations {
            operations,
            created_ids,
        } => read_sent_json(operations).and_then(|operations| {
            let batch = LiveBatch {
                operations: &operations,
                created_ids,
                updated_at: &updated_at,
                code_changes: None,
            };
            live_document.run_within(batch, &mut || uuid_v7_at(now), most_bytes)
        }),
        SentChange::Code(code) => {
            let earlier_code: Vec<EarlierCode<'_>> = earlier
                .iter()
                .zip(&earlier_batches)
                .map(|(stored, batch)| EarlierCode {
                    batch_id: &stored.batch_id,
                    batch,
                    code_changes: stored.content.code_changes.as_deref(),
                })
                .collect();
            let reverts = code.reverts.as_deref().map(read_sent_json).transpose();
            reverts.and_then(|reverts| {
                let batch = TypedBatch {
                    code_changes: &code.code_changes,
                    own_waiting: &code.own_waiting,
                    created_objects: &code.created_objects,
                    reverts: reverts.as_ref(),
                    earlier: &earlier_code,
                    updated_at: &updated_at,
                };
                live_document.run_typed(batch, &mut || uuid_v7_at(now), most_bytes)
            })
        }
    };
    let run = match run {
        Ok(run) => run,
        Err(BatchFailure::DocumentTooLarge) => {
            return Ok(Err(RefusedBatch::diagram_too_large(&sent.batch_id)));
        }
        Err(BatchFailure::CodeConflict(conflict)) => {
            return Ok(Err(RefusedBatch::code_conflict(&sent.batch_id, &conflict)));
        }
        Err(BatchFailure::Core(failure)) => {
            let reason = find_reason(&failure, user_id, base_revision, &earlier_batches);
            return Ok(Err(RefusedBatch::of_failure(
                &sent.batch_id,
                failure,
                reason,
            )));
        }
    };
    let replaced = find_replaced(&run.written, user_id, base_revision, &earlier_batches);
    let RunBatch {
        revision,
        created_ids,
        updated_at,
        written,
        code_changes,
        schema_change,
        is_code_written_again,
        first_text,
    } = run;
    let operations = match &sent.change {
        SentChange::Operations { operations, .. } => Some(operations.clone()),
        SentChange::Code(_) => None,
    };
    let removed_objects = if written.went.is_empty() && !written.is_whole_document {
        Vec::new()
    } else {
        names_of_removed(objects_before, &objects_of(live_document.diagram()))
    };
    Ok(Ok(NewBatch {
        diagram_id: diagram_id.to_owned(),
        revision: i64::try_from(revision).map_err(AppError::internal)?,
        batch_id: sent.batch_id.clone(),
        content: BatchContent {
            operations,
            schema_change,
            code_changes,
            is_code_written_again,
            first_text,
            created_ids,
            updated_at,
            connection_id: sent.connection_id.clone(),
            replaced,
        },
        written,
        list_fields: list_fields_of(live_document.diagram())?,
        removed_objects,
        created_at: now,
        applied_proposal: None,
    }))
}

/// The value of a part of the batch. It is JSON, but it can hold a number or a depth that no value can
/// have.
fn read_sent_json(json: &RawValue) -> Result<Value, BatchFailure> {
    serde_json::from_str(json.get())
        .map_err(|_| CoreFailure::new(ErrorCode::InvalidRequest, "The batch cannot be read").into())
}
