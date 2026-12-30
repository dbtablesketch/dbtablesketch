//! What a patch would do to a diagram that is there (`patch.review`, decision D30), asked of a `Core` of
//! its own. Nothing is stored, and no patch ends the process.

use std::sync::Arc;

use dbtablesketch_core::protocol::{Bytes, CoreFailure, ErrorCode};
use serde_json::{Value, json};

use super::core_session::{CoreSession, SNAP_STEP};
use super::import_thread::run_on_import_thread;
use crate::error::AppError;
use crate::features::auth::clock::Clock;

/// The core's review of these operations on the document, or why it refuses them. With `gives_ids` each
/// object they make gets a new id, else it keeps the one the writer gave it. What they add is bounded on a
/// server that stores documents of up to `max_diagram_bytes`. The caller holds a place of
/// [`ImportPlaces`](super::import_places::ImportPlaces).
pub async fn review_patch(
    document: Arc<str>,
    operations: Vec<Value>,
    gives_ids: bool,
    clock: Arc<dyn Clock>,
    max_diagram_bytes: usize,
) -> Result<Result<Value, CoreFailure>, AppError> {
    run_on_import_thread(move || {
        let session = CoreSession::new(clock, max_diagram_bytes);
        review(&document, operations, gives_ids, session)
    })
    .await?
}

/// As [`review_patch`], on the thread it is called on. A failure of the core itself says nothing of the
/// patch, whose words its message could hold.
fn review(
    document: &str,
    operations: Vec<Value>,
    gives_ids: bool,
    mut session: CoreSession,
) -> Result<Result<Value, CoreFailure>, AppError> {
    let opening = json!({
        "bytes": Bytes::marker_of(document.as_bytes()),
        "format": "dbtablesketch",
    });
    session
        .request("open", opening)
        .map_err(|_| AppError::internal("the core did not open a stored document"))?;
    let patch = json!({ "ops": operations, "gives_ids": gives_ids, "snap_step": SNAP_STEP });
    match session.request("patch.review", patch) {
        Err(failure)
            if matches!(
                failure.code,
                ErrorCode::Internal | ErrorCode::NoDocument | ErrorCode::Cancelled
            ) =>
        {
            Err(AppError::internal("the core did not review a patch"))
        }
        reviewed => Ok(reviewed),
    }
}
