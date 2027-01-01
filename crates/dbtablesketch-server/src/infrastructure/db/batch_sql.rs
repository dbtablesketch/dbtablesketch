//! The statements of the confirmed batches, the same on both databases, and their rows.

use time::OffsetDateTime;

use super::stored_time;
use crate::error::AppError;
use crate::features::live::repository::{BATCH_LIFETIME, BatchesAfter, StoredBatch};

/// The columns of [`BatchRow`] of the batch `$2` of the diagram `$1`.
pub(super) const SELECT_KNOWN_BATCH: &str = "SELECT diagram_batches.revision, \
     diagram_batches.batch_id, diagram_batches.user_id, users.name, diagram_batches.batch, \
     diagram_batches.written_fields \
     FROM diagram_batches LEFT JOIN users ON users.id = diagram_batches.user_id \
     WHERE diagram_batches.diagram_id = $1 AND diagram_batches.batch_id = $2";

/// The name of the person `$1` who makes a batch.
pub(super) const SELECT_SENDER_NAME: &str = "SELECT name FROM users WHERE id = $1";

/// Moves the diagram `$8` on to the revision `$1` with the name `$2`, the description `$3`, the
/// dialect `$4`, the table count `$5`, whether it is locked `$6` and the time `$7`, while it has the
/// revision before. Answers its `visibility` and `share_id`.
pub(super) const MOVE_REVISION_ON: &str = "UPDATE diagrams SET revision = $1, name = $2, \
     description = $3, dialect = $4, table_count = $5, is_locked = $6, \
     updated_at = $7 WHERE id = $8 AND revision = $1 - 1 RETURNING visibility, share_id";

pub(super) const INSERT_BATCH: &str = "INSERT INTO diagram_batches \
     (diagram_id, revision, batch_id, user_id, batch, written_fields, created_at) \
     VALUES ($1, $2, $3, $4, $5, $6, $7)";

/// The revision of the diagram `$1` and each batch after the revision `$2`, in one statement so that
/// they belong together. One row without a batch when there is none.
pub(super) const SELECT_BATCHES_AFTER: &str = "SELECT diagrams.revision, \
     diagram_batches.revision, diagram_batches.batch_id, diagram_batches.user_id, \
     users.name, diagram_batches.batch, diagram_batches.written_fields \
     FROM diagrams LEFT JOIN diagram_batches \
     ON diagram_batches.diagram_id = diagrams.id AND diagram_batches.revision > $2 \
     LEFT JOIN users ON users.id = diagram_batches.user_id \
     WHERE diagrams.id = $1 ORDER BY diagram_batches.revision";

/// Stores the document `$1` of the revision `$2` of the diagram `$3` unless the stored one is as new.
pub(super) const WRITE_DOCUMENT: &str = "UPDATE diagram_documents SET document = $1, \
     revision = $2 WHERE diagram_id = $3 AND revision < $2 \
     AND $2 <= (SELECT diagrams.revision FROM diagrams WHERE diagrams.id = $3)";

/// Deletes the batches of the diagram `$1` that are in its stored document and older than `$2`.
pub(super) const DELETE_OLD_BATCHES: &str = "DELETE FROM diagram_batches \
     WHERE diagram_id = $1 AND created_at < $2 \
     AND revision <= (SELECT diagram_documents.revision FROM diagram_documents \
     WHERE diagram_documents.diagram_id = $1)";

/// Deletes up to `$2` batches of any diagram that are in its stored document and older than `$1`.
pub(super) const DELETE_SOME_OLD_BATCHES: &str = "DELETE FROM diagram_batches \
     WHERE (diagram_id, revision) IN (SELECT old_batches.diagram_id, old_batches.revision \
     FROM diagram_batches AS old_batches \
     JOIN diagram_documents ON diagram_documents.diagram_id = old_batches.diagram_id \
     WHERE old_batches.created_at < $1 AND old_batches.revision <= diagram_documents.revision \
     LIMIT $2)";

/// Deletes the batches of the diagram `$1` that are in its stored document and have `$2` bytes or more
/// in the batches after them. Neither database reads the texts for their length.
pub(super) const DELETE_BATCHES_OVER: &str = "DELETE FROM diagram_batches \
     WHERE diagram_id = $1 \
     AND revision <= (SELECT MAX(sized_batches.revision) FROM (SELECT revision, \
     SUM(octet_length(batch) + octet_length(written_fields)) OVER (ORDER BY revision DESC \
     ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS newer_bytes \
     FROM diagram_batches WHERE diagram_id = $1) AS sized_batches \
     WHERE sized_batches.newer_bytes >= $2) \
     AND revision <= (SELECT diagram_documents.revision FROM diagram_documents \
     WHERE diagram_documents.diagram_id = $1)";

/// A batch as [`SELECT_KNOWN_BATCH`] reads it: `revision`, `batch_id`, `user_id`, the person's
/// name, `batch` and `written_fields`.
pub(super) type BatchRow = (i64, String, Option<String>, Option<String>, String, String);

/// A row of [`SELECT_BATCHES_AFTER`].
pub(super) type BatchAfterRow = (
    i64,
    Option<i64>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
);

pub(super) fn stored_batch(
    (revision, batch_id, user_id, user_name, batch, written_fields): BatchRow,
) -> Result<StoredBatch, AppError> {
    // The causes are left out, since they can hold a part of the batch and go to the log.
    Ok(StoredBatch {
        revision,
        batch_id,
        user_id,
        user_name,
        content: serde_json::from_str(&batch)
            .map_err(|_| AppError::internal("a stored batch is not readable"))?,
        written: serde_json::from_str(&written_fields)
            .map_err(|_| AppError::internal("the written fields of a batch are not readable"))?,
    })
}

/// The batches after `revision`, or that not every change after it is there.
pub(super) fn batches_after(
    revision: i64,
    rows: Vec<BatchAfterRow>,
) -> Result<BatchesAfter, AppError> {
    let Some(&(diagram_revision, ..)) = rows.first() else {
        return Ok(BatchesAfter::Gone);
    };
    let mut batches = Vec::with_capacity(rows.len());
    for (_, batch_revision, batch_id, user_id, user_name, batch, written_fields) in rows {
        if let (Some(batch_revision), Some(batch_id), Some(batch), Some(written_fields)) =
            (batch_revision, batch_id, batch, written_fields)
        {
            batches.push(stored_batch((
                batch_revision,
                batch_id,
                user_id,
                user_name,
                batch,
                written_fields,
            ))?);
        }
    }
    let is_known = revision <= diagram_revision;
    let is_complete = batches
        .iter()
        .map(|batch| batch.revision)
        .eq(revision + 1..=diagram_revision);
    Ok(if is_known && is_complete {
        BatchesAfter::Batches(batches)
    } else {
        BatchesAfter::Gone
    })
}

/// A batch's `created_at`, in whole seconds so that two of them compare as text.
pub(super) fn batch_time(time: OffsetDateTime) -> Result<String, AppError> {
    stored_time(time.replace_nanosecond(0).map_err(AppError::internal)?)
}

/// The time before which a batch is old at `now`, to compare with [`batch_time`].
pub(super) fn old_batch_time(now: OffsetDateTime) -> Result<String, AppError> {
    batch_time(now - BATCH_LIFETIME)
}
