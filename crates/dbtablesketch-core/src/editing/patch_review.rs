//! `patch.review` (`09-core-interface.md`, Tools; D30, One patch format): what a patch would do to the
//! open diagram, which stays as it is. The operations run on a copy; the answer has the copy as a
//! file, what differs, and the operations that give the same diagram when they run again.

use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value, json};

use super::apply::run_operations;
use super::link_ids::LinkIds;
use super::link_layout::{GroupsInTheWay, move_unplaced};
use super::link_patch::{
    REFUSED_OPERATIONS, note_positions, require_patch_operations, try_operations,
};
use crate::core::CoreEnvironment;
use crate::file_format::write_document;
use crate::model::{Diagram, Id};
use crate::protocol::{Bytes, CoreFailure, ErrorCode};
use crate::session::CoreState;
use crate::tools::{document_differences, require_snap_step};

const REQUEST: &str = "patch.review";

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
    let snap_step = require_snap_step(payload)?;
    let refused_operations = [&REFUSED_OPERATIONS[..], &REFUSED_IN_PROPOSALS].concat();
    let mut operations = require_patch_operations(payload, REQUEST, &refused_operations)?;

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

    let mut answer = document_differences(document, &trial);
    answer["bytes"] = Bytes(write_document(&trial).into_bytes()).into_json();
    answer["ops"] = Value::Array(operations);
    Ok(answer)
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
