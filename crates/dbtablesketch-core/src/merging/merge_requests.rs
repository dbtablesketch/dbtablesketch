//! `merge.review` (`09-core-interface.md`, Tools; PG-19): what a merge would take into the open
//! document and what it has to ask. The document stays as it is.

use serde_json::{Map, Value};

use super::differences::count_changes;
use super::merge_documents::Merge;
use super::three_documents::{MINE, ThreeDocuments};
use crate::core::CoreEnvironment;
use crate::protocol::CoreFailure;
use crate::session::CoreState;
use crate::tools::json_object;

pub(crate) fn merge_review_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let mine = state.require_editable_document("merge.review")?;
    let documents = ThreeDocuments::read(payload, mine)?;
    let sides = documents.sides();
    let mut merge = Merge::new(sides);
    let change_count = count_changes(&sides[MINE]["schema"], &merge.document()["schema"]);
    let is_other_text_left_out = merge.is_other_text_left_out();
    let conflicts = merge.conflicts.into_iter();
    let conflicts = conflicts.map(|conflict| conflict.answer).collect();
    Ok(json_object(&[
        ("merged", &change_count.into()),
        ("conflicts", &Value::Array(conflicts)),
        ("other_text_changed", &is_other_text_left_out.into()),
    ]))
}
