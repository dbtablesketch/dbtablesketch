//! The text of code mode in a merge (PG-19.9, CM-03.7). The text of `mine` stays where it was changed, and
//! the merged changes are written into it as after every step. Only where the other text alone was changed
//! is that one taken, with its comments; the reader then compares it with the merged diagram, as it does
//! with the text of an opened file.

use serde_json::Value;

use super::three_documents::refused;
use crate::protocol::CoreFailure;
use crate::session::CoreState;

/// Takes the text out of the merged document when it is the one of `mine`, which then follows the change.
///
/// Refused when that text has errors and cannot follow: nobody can say where relationships stand in it
/// then (CM-13.4), and a text that was never read without one says later, when it is mended, that
/// everything merged was deleted.
pub(super) fn leave_own_text(
    state: &CoreState,
    mine: &Value,
    merged: &mut Value,
) -> Result<(), CoreFailure> {
    if merged["dbml_text"] != mine["dbml_text"] {
        return Ok(());
    }
    merged["dbml_text"] = Value::Null;
    let choice = "code_relationships";
    let is_choice_changed = merged["settings"][choice] != mine["settings"][choice];
    let mut fields_of_text = ["schema", "name", "description"].into_iter();
    let is_text_changed = fields_of_text.any(|field| merged[field] != mine[field]);
    let is_lost = is_text_changed && !state.code.was_readable;
    if state.code.has_errors() && (is_choice_changed || is_lost) {
        return Err(refused(
            "code_has_errors",
            "The code has errors, so the merged changes cannot be written into it",
        ));
    }
    Ok(())
}
