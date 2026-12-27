//! Taking changes back as an operation (`09-core-interface.md`, Live editing: Undo): what an undo
//! sends to the others. The rules are those of `editing/revert.rs`, which an undo itself runs.

use serde_json::{Map, Value};

use super::{ChangeTracker, Operation, OperationContext};
use crate::document_lookup::{ids_in_table, owned_ids};
use crate::editing::{
    Change, ChangeChecks, ChangeToRevert, DiagramValue, DocumentObject, OwnerPlace, RevertMode,
    read_change, revert_with,
};
use crate::model::Id;
use crate::protocol::{CoreFailure, ErrorCode};

/// `changes.revert { changes, mode }`: takes the changes back, newest first. With `fields` what
/// somebody else changed since stays; with `whole` it fails the batch with `conflict`.
pub struct ChangesRevert;

impl Operation for ChangesRevert {
    fn name(&self) -> &'static str {
        "changes.revert"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let mode = match operation.get("mode").and_then(Value::as_str) {
            Some("fields") => Some(RevertMode::Fields),
            Some("whole") => Some(RevertMode::Whole),
            _ => None,
        };
        let changes = operation.get("changes").and_then(Value::as_array);
        let (Some(mode), Some(changes)) = (mode, changes) else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "changes.revert needs a list of changes and the mode fields or whole",
            ));
        };
        let tracker = &mut *context.change;
        revert_with(
            context.document,
            context.recorder,
            mode,
            &mut |revert, document, recorder| {
                let mut checks = ChangeChecks::new(document);
                for (number, given) in changes.iter().enumerate().rev() {
                    match read_change(document, given, number)? {
                        ChangeToRevert::Known(change) => {
                            checks.add(&change)?;
                            touch_change(tracker, &document.id, &change);
                            revert.take_back(document, recorder, change)?;
                        }
                        ChangeToRevert::Gone(id) => revert.keep(&id, ""),
                    }
                }
                checks.finish()
            },
        )?;
        Ok(())
    }
}

/// Notes the objects the change is about. One that stays is noted too, which draws it once more.
fn touch_change(tracker: &mut ChangeTracker, document_id: &Id, change: &Change) {
    let mut ids: Vec<Id> = Vec::new();
    let is_schema_changed = match change {
        Change::Object(change) => {
            match &change.owner {
                OwnerPlace::Diagram => {}
                OwnerPlace::Table(table) => ids.push(table.id.clone()),
                OwnerPlace::Column { table, column } => {
                    ids.extend([table.id.clone(), column.id.clone()]);
                }
            }
            for object in [&change.before, &change.after].into_iter().flatten() {
                ids.push(object.id().clone());
                add_related_ids(object, &mut ids);
            }
            !matches!(
                change.before.as_ref().or(change.after.as_ref()),
                Some(DocumentObject::Note(_))
            )
        }
        Change::Place(change) => {
            ids.push(change.id.clone());
            false
        }
        Change::Records(change) => {
            ids.push(change.table.id.clone());
            true
        }
        Change::Cell(change) => {
            ids.push(change.table.id.clone());
            true
        }
        Change::Diagram(change) => {
            ids.push(document_id.clone());
            matches!(change.before, DiagramValue::Dialect(_))
        }
    };
    tracker.touch(ids.iter().map(String::as_str));
    if is_schema_changed {
        tracker.mark_schema_changed();
    }
}

/// Adds what is drawn differently when the object comes, goes or changes.
fn add_related_ids(object: &DocumentObject, ids: &mut Vec<Id>) {
    match object {
        DocumentObject::Table(table) => {
            ids.extend(owned_ids(ids_in_table(table)));
            ids.extend(table.group_id.clone());
        }
        DocumentObject::Column(column) => {
            ids.extend(column.checks.iter().map(|check| check.id.clone()));
        }
        DocumentObject::Relationship(relationship) => {
            let ends = [&relationship.from, &relationship.to];
            ids.extend(ends.map(|end| end.table_id.clone()));
        }
        DocumentObject::Note(note) => ids.extend(note.group_id.clone()),
        _ => {}
    }
}
