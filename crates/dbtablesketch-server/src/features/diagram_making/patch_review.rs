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
        let operations = Value::Array(operations);
        review_on_this_thread(&document, operations, gives_ids, clock, max_diagram_bytes)
    })
    .await?
}

/// As [`review_patch`], on the thread it is called on, for a caller that is on an import's thread already.
/// A failure of the core itself says nothing of the patch, whose words its message could hold.
pub(crate) fn review_on_this_thread(
    document: &str,
    operations: Value,
    gives_ids: bool,
    clock: Arc<dyn Clock>,
    max_diagram_bytes: usize,
) -> Result<Result<Value, CoreFailure>, AppError> {
    let mut session = CoreSession::new(clock, max_diagram_bytes);
    let opening = json!({
        "bytes": Bytes::marker_of(document.as_bytes()),
        "format": "dbtablesketch",
    });
    session
        .request("open", opening)
        .map_err(|_| AppError::internal("the core did not open a stored document"))?;
    let patch = json!({ "ops": operations, "gives_ids": gives_ids, "snap_step": SNAP_STEP });
    refusal_or_own_failure(session.request("patch.review", patch))
}

/// The review, or why the patch is refused. When the core failed for another reason than the patch, that is
/// the server's failure, told without the core's words.
fn refusal_or_own_failure(
    reviewed: Result<Value, CoreFailure>,
) -> Result<Result<Value, CoreFailure>, AppError> {
    match reviewed {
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

#[cfg(test)]
mod tests {
    use super::*;

    // AC: PR-01.2
    #[test]
    fn pr_01_2_a_failure_of_the_core_is_told_without_its_words() {
        let failure = CoreFailure::new(ErrorCode::Internal, "stopped at marmalade");
        let Err(AppError::Internal(cause)) = refusal_or_own_failure(Err(failure)) else {
            panic!("a failure of the core is the server's");
        };
        assert!(!cause.to_string().contains("marmalade"));
    }
}
