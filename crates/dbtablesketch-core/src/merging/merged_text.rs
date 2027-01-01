//! The text of code mode in a merge (PG-19.9, CM-03.7). The text of `mine` stays where it was changed, and
//! the merged changes are written into it as after every step. Only where the other text alone was changed
//! is that one taken, with its comments; the reader then compares it with the merged diagram, as it does
//! with the text of an opened file. So it has to be one without errors, when `mine` changed what it says.

use serde_json::Value;

use super::three_documents::{MINE, OTHER, SIDE_NAMES, Sides, refused};
use crate::protocol::CoreFailure;
use crate::session::CoreState;

/// What a text says of its diagram.
const FIELDS_OF_TEXT: [&str; 3] = ["schema", "name", "description"];

/// Takes the text out of the merged document when it is the one of `mine`, which then follows the change.
///
/// Refused when that text has errors and cannot follow: nobody can say where relationships stand in it
/// then (CM-13.4), and a text that was never read without one says later, when it is mended, that
/// everything merged was deleted. The other text is refused with errors for the same reason, when `mine`
/// changed the diagram: once mended it would say that this was deleted.
///
/// False while the other text is read first; the request is then handled again after it.
pub(super) fn leave_own_text(
    state: &mut CoreState,
    sides: Sides<'_>,
    merged: &mut Value,
) -> Result<bool, CoreFailure> {
    let [base, mine, _] = sides;
    if merged["dbml_text"] != mine["dbml_text"] {
        return is_other_text_safe(state, base, mine, merged);
    }
    merged["dbml_text"] = Value::Null;
    let choice = "code_relationships";
    let is_choice_changed = merged["settings"][choice] != mine["settings"][choice];
    let is_text_changed = is_any_changed(mine, merged);
    let is_lost = is_text_changed && !state.code.was_readable;
    if state.code.has_errors() && (is_choice_changed || is_lost) {
        return Err(refused_for_errors(MINE));
    }
    Ok(true)
}

fn is_other_text_safe(
    state: &mut CoreState,
    base: &Value,
    mine: &Value,
    merged: &Value,
) -> Result<bool, CoreFailure> {
    let dialect = serde_json::from_value(merged["dialect"].clone());
    let (Some(text), Ok(dialect)) = (merged["dbml_text"].as_str(), dialect) else {
        return Ok(true);
    };
    if !is_any_changed(base, mine) {
        return Ok(true);
    }
    match state.code.has_errors_in_other(text, dialect) {
        Some(true) => Err(refused_for_errors(OTHER)),
        Some(false) => Ok(true),
        None => Ok(false),
    }
}

fn is_any_changed(before: &Value, after: &Value) -> bool {
    let mut fields = FIELDS_OF_TEXT.into_iter();
    fields.any(|field| before[field] != after[field])
}

/// Says which of the two texts has to be mended first.
fn refused_for_errors(side: usize) -> CoreFailure {
    let mut failure = refused(
        "code_has_errors",
        "The code has errors, so the merged changes cannot be written into it",
    );
    if let Some(details) = &mut failure.details {
        details.insert("side".to_string(), SIDE_NAMES[side].into());
    }
    failure
}
