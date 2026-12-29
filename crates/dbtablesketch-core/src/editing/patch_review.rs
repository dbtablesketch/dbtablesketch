//! `patch.review` (`09-core-interface.md`, Tools; D30, One patch format): what a patch would do to the
//! open diagram, which stays as it is. The operations run on a copy; the answer has the copy as a
//! file, everything that differs with a digest of it, and the operations that give the same diagram
//! when they run again. `patch.apply` with a digest makes the same review again and applies only what
//! it lists.

use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value, json};

use super::apply::{apply_answer, apply_whole_as_one_step, run_operations};
use super::layout_changes::layout_changes;
use super::link_ids::LinkIds;
use super::link_layout::{GroupsInTheWay, move_unplaced};
use super::link_patch::{
    REFUSED_OPERATIONS, note_positions, require_patch_operations, try_operations,
};
use super::review_comparisons::{edited_since, issues_only_in};
use super::review_digest::{ObjectsById, objects_by_id, review_digest};
use crate::core::CoreEnvironment;
use crate::file_format::write_document;
#[cfg(feature = "live")]
use crate::live::require_edit_access;
use crate::model::{Diagram, Id};
use crate::protocol::{Bytes, CoreFailure, ErrorCode};
use crate::session::CoreState;
use crate::tools::{NAMED_SCHEMA_LISTS, OBJECT_LISTS, require_snap_step, schema_differences};
use crate::validation::validate_document;

const REQUEST: &str = "patch.review";
const APPLY_REQUEST: &str = "patch.apply";

/// The operations a patch for an existing diagram may not hold, besides `REFUSED_OPERATIONS`: what
/// the review does not show (D30, What it can hold).
pub const REFUSED_IN_PROPOSALS: [&str; 5] = [
    "diagram.update",
    "settings.update",
    "dialect.change",
    "records.set",
    "records.update_cells",
];

pub(crate) fn patch_review_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = state.require_editable_document(REQUEST)?;
    let gives_ids = match payload.get("gives_ids") {
        None => false,
        Some(Value::Bool(gives_ids)) => *gives_ids,
        Some(_) => {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                "gives_ids must be true or false",
            ));
        }
    };
    let first_changes = payload.get("first_changes").unwrap_or(&Value::Null);
    if !(first_changes.is_null() || first_changes.is_object()) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "first_changes must have the lists of a review",
        ));
    }
    let TriedPatch { trial, operations } =
        try_patch(payload, REQUEST, gives_ids, state, environment)?;

    let (before, after) = (schema_section(document), schema_section(&trial));
    let objects_before = objects_by_id(&before);
    let mut answer = listed_changes(&before, &after, &objects_before);
    answer["layout_changes"] = layout_changes(document, &trial);
    answer["edited_since"] = edited_since(first_changes, &objects_before);
    let issues_before = &state.issues;
    let issues_after = validate_document(&trial);
    answer["new_issues"] = json!(issues_only_in(&issues_after, issues_before));
    answer["solved_issues"] = json!(issues_only_in(issues_before, &issues_after));
    answer["bytes"] = Bytes(write_document(&trial).into_bytes()).into_json();
    answer["ops"] = Value::Array(operations);
    Ok(answer)
}

/// `patch.apply` with `digest`: the operations a review gave, as one undo step that goes back only
/// whole. They keep their ids. When they would do anything else now than what was seen, nothing is
/// changed.
pub(super) fn apply_reviewed_patch(
    payload: &Map<String, Value>,
    label: &str,
    seen_digest: &Value,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let Some(seen_digest) = seen_digest.as_str() else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "digest must be the digest of a review",
        ));
    };
    #[cfg(feature = "live")]
    require_edit_access(state)?;
    let TriedPatch { trial, operations } =
        try_patch(payload, APPLY_REQUEST, false, state, environment)?;
    let document = state.require_editable_document(APPLY_REQUEST)?;
    let (before, after) = (schema_section(document), schema_section(&trial));
    let changes_now = listed_changes(&before, &after, &objects_by_id(&before));
    if changes_now["digest"] != *seen_digest {
        return Err(CoreFailure::new(
            ErrorCode::Conflict,
            "The diagram was changed since, so these changes are not the ones that were reviewed",
        ));
    }
    let applied = apply_whole_as_one_step(state, environment, label, &operations)?;
    Ok(apply_answer(state, applied))
}

/// A patch that ran on a copy of the open diagram.
struct TriedPatch {
    /// The copy with the patch, without its DBML text.
    trial: Diagram,
    /// The operations with their ids and, last, the one that places what had no position.
    operations: Vec<Value>,
}

/// Runs the operations of the payload on a copy of the open diagram and places what they give no
/// position.
fn try_patch(
    payload: &Map<String, Value>,
    request_type: &str,
    gives_ids: bool,
    state: &CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<TriedPatch, CoreFailure> {
    let document = state.require_editable_document(request_type)?;
    let snap_step = require_snap_step(payload)?;
    let refused_operations = [&REFUSED_OPERATIONS[..], &REFUSED_IN_PROPOSALS].concat();
    let mut operations = require_patch_operations(payload, request_type, &refused_operations)?;

    let mut trial = document.clone();
    // The text of code mode describes the diagram as it is, not the copy.
    trial.dbml_text = None;
    let tables = document.schema.tables.iter().map(|table| &table.id);
    let notes = document.schema.notes.iter().map(|note| &note.id);
    // What was there stays where it is, so only what the patch makes can be without a place. A copy
    // of a table is new too: beside its source it could lie on something.
    let mut placed_ids: HashSet<Id> = tables.chain(notes).cloned().collect();
    try_operations(
        &mut trial,
        &mut operations,
        &mut LinkIds::for_document(document, !gives_ids),
        &mut |operation| note_positions(operation, &mut placed_ids),
        environment,
    )
    .map_err(|failure| with_names(failure, document))?;
    let placing = move_unplaced(
        &trial,
        &placed_ids,
        state.view,
        snap_step,
        GroupsInTheWay::AsDrawn,
    );
    if let Some(placing) = placing {
        let one_operation = std::slice::from_ref(&placing);
        run_operations(&mut trial, one_operation, &mut || environment.new_id(), &[])?;
        operations.push(placing);
    }
    Ok(TriedPatch { trial, operations })
}

fn schema_section(diagram: &Diagram) -> Value {
    serde_json::to_value(&diagram.schema).unwrap_or_default()
}

/// The lists of a review from one schema section to another, with their digest.
fn listed_changes(before: &Value, after: &Value, objects_before: &ObjectsById<'_>) -> Value {
    let mut changes = schema_differences(before, after, OBJECT_LISTS);
    changes["schemas"] = schema_differences(before, after, NAMED_SCHEMA_LISTS);
    changes["digest"] = review_digest(&changes, objects_before, &objects_by_id(after)).into();
    changes
}

/// The failure with the names of the diagram's objects in place of their ids in its message. The ids
/// the patch's writer chose stay, and so does the id of an object without a name.
fn with_names(mut failure: CoreFailure, document: &Diagram) -> CoreFailure {
    let schema = json!(document.schema);
    let mut names = HashMap::new();
    collect_names(&schema, "", &mut names);
    let words = failure.message.split(' ').map(|word| {
        let id = word.trim_matches(|character| ",.:;()\"'".contains(character));
        match names.get(id) {
            Some(name) => word.replacen(id, name, 1),
            None => word.to_string(),
        }
    });
    failure.message = words.collect::<Vec<_>>().join(" ");
    failure
}

/// Adds the name of every object in `value` by its id: what is in a table with the table's name
/// before it, as `users.email`.
fn collect_names<'schema>(
    value: &'schema Value,
    table_prefix: &str,
    names: &mut HashMap<&'schema str, String>,
) {
    match value {
        Value::Array(items) => items
            .iter()
            .for_each(|item| collect_names(item, table_prefix, names)),
        Value::Object(fields) => {
            let name = value["name"].as_str().filter(|name| !name.is_empty());
            if let (Some(id), Some(name)) = (value["id"].as_str(), name) {
                names.insert(id, format!("{table_prefix}{name}"));
            }
            let own_prefix = name
                .filter(|_| fields.contains_key("indexes"))
                .map(|name| format!("{name}."));
            let inner_prefix = own_prefix.as_deref().unwrap_or(table_prefix);
            for field in fields.values() {
                collect_names(field, inner_prefix, names);
            }
        }
        _ => {}
    }
}
