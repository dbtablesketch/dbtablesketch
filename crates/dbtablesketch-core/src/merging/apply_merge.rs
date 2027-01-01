//! `merge.apply` (`09-core-interface.md`, Tools; PG-19.5): the merge that `merge.review` showed, with a
//! side chosen for each conflict, as one undo step that goes back whole.

use serde_json::{Map, Value};

use super::broken_rules::visit_ids;
use super::differences::{find_object, object_lists};
use super::merge_documents::Merge;
use super::three_documents::{MINE, ThreeDocuments};
use crate::core::CoreEnvironment;
use crate::editing::{Replacement, replace_as_one_step, require_unlocked};
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;
use crate::tools::{id_of, objects_of, positions_by_id};

pub(crate) fn merge_apply_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let mine = state.require_editable_document("merge.apply")?;
    require_unlocked(mine)?;
    #[cfg(feature = "live")]
    if state.live.is_some() {
        return Err(CoreFailure::new(
            ErrorCode::Unsupported,
            "A diagram that is edited live has nothing to merge",
        ));
    }
    let (Some(choices), Some(label)) = (
        payload.get("choices").and_then(Value::as_object),
        payload.get("label").and_then(Value::as_str),
    ) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "merge.apply needs choices and a label for the undo history",
        ));
    };
    let documents = ThreeDocuments::read(payload, mine)?;
    let sides = documents.sides();
    let mut merge = Merge::new(sides);
    merge.choose(choices)?;
    let mut merged = merge.document();
    let mine = sides[MINE];
    if merged["dbml_text"] == mine["dbml_text"] {
        // The text of code mode stays and follows the change.
        merged["dbml_text"] = Value::Null;
    }
    let replacement = Replacement {
        touched: touched_ids(mine, &merged),
        is_schema_changed: mine["schema"] != merged["schema"],
        document: serde_json::from_value::<Diagram>(merged).map_err(|error| {
            CoreFailure::new(
                ErrorCode::Internal,
                format!("The merged diagram cannot be read: {error}"),
            )
        })?,
    };
    replace_as_one_step(state, environment, label, replacement)
}

/// The ids of everything that is drawn in another way: what changed with all that is in it and all it
/// names, what has another place, and the tables that show a changed enum or schema.
fn touched_ids(mine: &Value, merged: &Value) -> Vec<Id> {
    let mut touched = Map::new();
    let mut shown_in_tables = Map::new();
    touched.insert(id_of(mine).to_string(), Value::Null);
    // Schemas and enums come before the tables that show them.
    for (list_name, kind) in object_lists() {
        let versions = [mine, merged].map(|document| &document["schema"][list_name]);
        let objects = versions.map(objects_of);
        let positions = objects.map(positions_by_id);
        for (version, other) in [(0, 1), (1, 0)] {
            for object in objects[version] {
                let id = id_of(object);
                let places = [mine, merged].map(|document| &document["layout"][list_name][id]);
                if places[0] != places[1] {
                    touched.insert(id.to_string(), Value::Null);
                }
                let mut is_changed =
                    find_object(objects[other], &positions[other], id) != Some(object);
                if is_changed && ["schema", "enum"].contains(&kind) {
                    shown_in_tables.insert(id.to_string(), Value::Null);
                }
                visit_ids("", object, &mut |_, id| {
                    is_changed |= shown_in_tables.contains_key(id)
                });
                if is_changed {
                    visit_ids("", object, &mut |_, id| {
                        touched.insert(id.to_string(), Value::Null);
                    });
                }
            }
        }
    }
    touched.into_iter().map(|(id, _)| id).collect()
}
