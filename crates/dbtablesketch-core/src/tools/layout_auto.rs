//! `layout.auto` (`09-core-interface.md`, Tools; CV-05.2, AI-06.7): lays the whole diagram or some of
//! its tables out with the tidy layout as one undo step named by the request's label.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::auto_layout::{auto_layout_operations, some_tables_operations};
use crate::core::CoreEnvironment;
use crate::editing::apply_as_one_step;
use crate::model::Diagram;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;

/// A request's `snap_step`: a number above 0, or `None` when it is null or left out.
pub(crate) fn require_snap_step(payload: &Map<String, Value>) -> Result<Option<f64>, CoreFailure> {
    match payload.get("snap_step") {
        None | Some(Value::Null) => Ok(None),
        Some(step) => match step.as_f64() {
            Some(step) if step > 0.0 => Ok(Some(step)),
            _ => Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                "snap_step must be a number above 0 or null",
            )),
        },
    }
}

/// The tables that a scope of ids names: those with an id in it, and those of a group with one.
/// `None` for the whole diagram.
fn tables_in_scope<'document>(
    document: &'document Diagram,
    scope: Option<&Value>,
) -> Result<Option<HashSet<&'document str>>, CoreFailure> {
    if scope.and_then(Value::as_str) == Some("all") {
        return Ok(None);
    }
    let ids: Option<HashSet<&str>> = scope
        .and_then(|scope| scope.get("ids"))
        .and_then(Value::as_array)
        .and_then(|ids| ids.iter().map(Value::as_str).collect());
    let Some(ids) = ids else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "layout.auto needs a scope: \"all\" or { ids }",
        ));
    };
    let tables = &document.schema.tables;
    let groups = &document.schema.groups;
    let known_ids: HashSet<&str> = tables
        .iter()
        .map(|table| table.id.as_str())
        .chain(groups.iter().map(|group| group.id.as_str()))
        .collect();
    if let Some(unknown_id) = ids.iter().find(|id| !known_ids.contains(*id)) {
        return Err(CoreFailure::new(
            ErrorCode::NotFound,
            format!("No table or group has the id {unknown_id}"),
        ));
    }
    let is_named = |id: &str| ids.contains(id);
    let named_tables = tables
        .iter()
        .filter(|table| is_named(&table.id) || table.group_id.as_deref().is_some_and(is_named));
    Ok(Some(named_tables.map(|table| table.id.as_str()).collect()))
}

pub(super) fn layout_auto_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = state.require_changeable_document("layout.auto")?;
    let table_ids = tables_in_scope(document, payload.get("scope"))?;
    let Some(label) = payload.get("label").and_then(Value::as_str) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "layout.auto needs a label for the undo history",
        ));
    };
    let snap_step = require_snap_step(payload)?;
    let operations = match table_ids {
        None => auto_layout_operations(document, state.view, snap_step),
        Some(table_ids) => some_tables_operations(document, &table_ids, state.view, snap_step),
    };
    if !operations.is_empty() {
        apply_as_one_step(state, environment, label, None, &operations)?;
    }
    Ok(json!({ "revision": state.revision }))
}
