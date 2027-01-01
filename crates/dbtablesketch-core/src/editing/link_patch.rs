//! `patch.apply` (`09-core-interface.md`, Editing; PG-04.3): the operations of a link, with ids the
//! link chose, as one undo step on a new diagram. The core gives every object a new id and places
//! the tables and notes the link gives no position. With `digest` they are the operations of a review
//! (`patch_review.rs`), for any diagram.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::apply::{
    apply_answer, apply_as_one_step, require_operations, run_operations, with_operation_position,
};
#[cfg(feature = "live")]
use super::growth::growth_of;
use super::link_ids::LinkIds;
use super::link_layout::{GroupsInTheWay, move_unplaced};
use super::patch_fields::require_known_fields;
use super::patch_review::apply_reviewed_patch;
use crate::core::CoreEnvironment;
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;
use crate::tools::require_snap_step;

const REQUEST: &str = "patch.apply";

/// The operations that no patch may hold: those that carry whole objects with ids of their own, and
/// the lock, which only a person sets (DM-12.7).
pub const REFUSED_OPERATIONS: [&str; 4] = [
    "document.replace",
    "objects.paste",
    "changes.revert",
    "diagram.lock",
];

pub(super) fn patch_apply_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = state.require_changeable_document(REQUEST)?;
    let Some(label) = payload.get("label").and_then(Value::as_str) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "patch.apply needs a label for the undo history",
        ));
    };
    if let Some(seen_digest) = payload.get("digest") {
        return apply_reviewed_patch(payload, label, seen_digest, state, environment);
    }
    let snap_step = require_snap_step(payload)?;
    let mut operations = require_patch_operations(payload, REQUEST, &REFUSED_OPERATIONS)?;
    if has_objects(document) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "patch.apply needs a diagram without objects",
        ));
    }

    // Tried on a copy first: what has no position is laid out as the last operation leaves it.
    let mut trial = document.clone();
    let mut placed_ids = HashSet::new();
    try_operations(
        &mut trial,
        &mut operations,
        &mut LinkIds::default(),
        &mut |operation| note_placed(operation, &mut placed_ids),
        environment,
    )?;
    operations.extend(move_unplaced(
        &trial,
        &placed_ids,
        state.view,
        snap_step,
        GroupsInTheWay::OnlyEmpty,
    ));
    let applied = apply_as_one_step(state, environment, label, None, &operations)?;
    Ok(apply_answer(state, applied))
}

/// The operations of a patch: none of `refused_operations`, and no field that nothing would read.
pub(super) fn require_patch_operations(
    payload: &Map<String, Value>,
    request_type: &str,
    refused_operations: &[&str],
) -> Result<Vec<Value>, CoreFailure> {
    let operations = require_operations(payload.get("ops"), request_type)?;
    for (position, operation) in operations.iter().enumerate() {
        let refused_name = refused_operations
            .iter()
            .find(|name| operation["op"] == **name);
        if let Some(name) = refused_name {
            let failure = CoreFailure::with_details(
                ErrorCode::InvalidRequest,
                format!("{request_type} does not take {name}"),
                Map::from_iter([("op".to_string(), json!(name))]),
            );
            return Err(with_operation_position(failure, position));
        }
        require_known_fields(operation)
            .map_err(|failure| with_operation_position(failure, position))?;
    }
    Ok(operations.clone())
}

fn has_objects(document: &Diagram) -> bool {
    let schema = &document.schema;
    !(schema.schemas.is_empty()
        && schema.enums.is_empty()
        && schema.tables.is_empty()
        && schema.relationships.is_empty()
        && schema.groups.is_empty()
        && schema.notes.is_empty())
}

/// Puts the new ids into the operations and runs them on `trial`, one by one. `after_operation` sees
/// each one with its new ids once it ran. Fails with `too_large` at the operation that adds more than
/// the environment lets a patch add.
pub(super) fn try_operations(
    trial: &mut Diagram,
    operations: &mut [Value],
    link_ids: &mut LinkIds,
    after_operation: &mut dyn FnMut(&Value),
    environment: &mut dyn CoreEnvironment,
) -> Result<(), CoreFailure> {
    #[cfg(feature = "live")]
    let mut bytes_left = environment
        .most_bytes_added_by_a_patch()
        .map(|most_bytes| i64::try_from(most_bytes).unwrap_or(i64::MAX));
    for (position, operation) in operations.iter_mut().enumerate() {
        let id_problem = link_ids.rewrite(operation, trial, &mut || environment.new_id());
        let one_operation = std::slice::from_ref(operation);
        let ran = run_operations(trial, one_operation, &mut || environment.new_id(), &[])
            .and_then(|ran| id_problem.map_or(Ok(ran), Err));
        #[cfg(feature = "live")]
        let ran = ran.and_then(|ran| {
            if let Some(bytes_left) = &mut bytes_left {
                *bytes_left -= growth_of(&ran.undo_steps, trial).max(0);
                if *bytes_left < 0 {
                    return Err(CoreFailure::new(
                        ErrorCode::TooLarge,
                        "The patch adds more to the diagram than it may",
                    ));
                }
            }
            Ok(ran)
        });
        ran.map_err(|failure| with_operation_position(link_ids.in_link_words(failure), position))?;
        after_operation(operation);
    }
    Ok(())
}

/// `note_positions` for a link, where a copy of a table goes beside its source: without a position of
/// its own it has one when the source does.
fn note_placed(operation: &Value, placed_ids: &mut HashSet<Id>) {
    let is_placed_copy = operation["op"] == "table.duplicate"
        && operation["id"]
            .as_str()
            .is_some_and(|id| placed_ids.contains(id));
    if is_placed_copy {
        placed_ids.extend(operation["new_id"].as_str().map(str::to_string));
    }
    note_positions(operation, placed_ids);
}

/// Adds the ids of what the operation gives a position.
pub(super) fn note_positions(operation: &Value, placed_ids: &mut HashSet<Id>) {
    if operation.get("position").is_some() {
        let made_ids = [
            &operation["table"]["id"],
            &operation["note"]["id"],
            &operation["new_id"],
        ];
        placed_ids.extend(
            made_ids
                .into_iter()
                .filter_map(Value::as_str)
                .map(str::to_string),
        );
    }
    if operation["op"] == "layout.move" {
        let moves = operation["moves"].as_array().into_iter().flatten();
        placed_ids.extend(
            moves
                .filter_map(|placed| placed["id"].as_str())
                .map(str::to_string),
        );
    }
}
