//! The lock of a diagram (DM-12, D33): it keeps a finished diagram from being changed by mistake. The
//! core refuses every change of a locked diagram but the one that unlocks it, whoever asks: `apply`,
//! undo and redo, code mode, an import and the three ways of a live document.
//!
//! Locking is a change like any other, but no undo step. A table's own lock (TB-14) is another thing.

use serde_json::Value;

use super::apply::{AppliedStep, run_operations};
use super::changes::Change;
use crate::core::CoreEnvironment;
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;

/// The operation that locks and unlocks a diagram.
pub(crate) const LOCK_OPERATION: &str = "diagram.lock";

/// Fails with `locked` when the diagram is.
pub(crate) fn require_unlocked(document: &Diagram) -> Result<(), CoreFailure> {
    if document.settings.locked {
        return Err(CoreFailure::new(
            ErrorCode::Locked,
            "This diagram is locked.",
        ));
    }
    Ok(())
}

/// Fails with `locked` when the diagram is and the batch does anything but lock or unlock it. What
/// counts is the diagram before the first operation.
pub(crate) fn require_runnable(
    document: &Diagram,
    operations: &[Value],
) -> Result<(), CoreFailure> {
    if is_lock_alone(operations) {
        return Ok(());
    }
    require_unlocked(document)
}

/// Whether the operation locks or unlocks the diagram.
pub(crate) fn is_lock(operation: &Value) -> bool {
    operation["op"] == LOCK_OPERATION
}

/// Whether the batch does nothing but lock or unlock the diagram.
pub(crate) fn is_lock_alone(operations: &[Value]) -> bool {
    matches!(operations, [operation] if is_lock(operation))
}

/// The changes that an undo step has: all but that of the lock.
pub(crate) fn without_lock(changes: Vec<Change>) -> Vec<Change> {
    let changes = changes.into_iter();
    changes.filter(|change| !change.is_of_lock()).collect()
}

/// Locks or unlocks the open diagram with a batch that does nothing else, and announces it. The undo
/// history and the DBML text stay as they are. `created_ids` are those of a batch that ran before.
pub(super) fn run_lock_alone(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    operations: &[Value],
    created_ids: &[Id],
) -> Result<AppliedStep, CoreFailure> {
    let document = state.require_editable_document_mut("apply")?;
    let batch = run_operations(
        document,
        operations,
        &mut || environment.new_id(),
        created_ids,
    )?;
    if !batch.undo_steps.is_empty() {
        state.commit_code_change(batch.change.touched(), false, environment);
    }
    Ok(AppliedStep::nothing())
}
