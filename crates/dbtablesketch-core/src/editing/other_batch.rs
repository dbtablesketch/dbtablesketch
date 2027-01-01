//! A batch somebody else made (`09-core-interface.md`, Live editing). It changes the document as
//! `apply` does and is no step of this history: Undo is one's own (D26).

use serde_json::Value;

use super::apply::{apart_from_text, run_operations};
use super::diagram_lock::{is_lock_alone, require_runnable, run_lock_alone};
use crate::code_mode::{ChangeSource, StepDirection};
use crate::core::CoreEnvironment;
use crate::model::Id;
use crate::protocol::CoreFailure;
use crate::session::CoreState;

/// Runs the batch of `user_id`, announces the change and remembers whose it was for every object it
/// touched. `created_ids` are the ids it made when it ran first.
pub(crate) fn apply_other_batch(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    user_id: &str,
    operations: &[Value],
    created_ids: &[Id],
) -> Result<(), CoreFailure> {
    require_runnable(state.require_editable_document("apply")?, operations)?;
    if is_lock_alone(operations) {
        // No step of one's own is about the lock, so none has to know whose it was.
        run_lock_alone(state, environment, operations, created_ids)?;
        return Ok(());
    }
    state.prepare_text_for_change();
    let document = state.require_editable_document_mut("apply")?;
    let (batch, _) = apart_from_text(document, |document| {
        run_operations(
            document,
            operations,
            &mut || environment.new_id(),
            created_ids,
        )
    });
    let change = batch?.change;
    state.history.note_other(user_id, change.touched());
    // Without edits of a step the text follows the change by the reader, and no step gets the edit.
    let source = ChangeSource::History(Vec::new(), StepDirection::Redo);
    state.commit_change(
        change.touched(),
        change.is_schema_changed(),
        source,
        environment,
    );
    Ok(())
}
