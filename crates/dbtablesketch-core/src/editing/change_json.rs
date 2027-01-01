//! The changes of a step as the operation `changes.revert` carries them (`09-core-interface.md`,
//! Live editing: Undo): `{ kind, id, field, before, after }` for a field, and
//! `{ kind, id, parent_id, position, before, after }` with the whole object or null for one that
//! came or went. An undo in the core itself never takes this way.

use serde_json::{Map, Value, json};

use super::changes::{
    CellChange, Change, DiagramChange, DiagramValue, DocumentObject, ListOwner, ObjectChange,
    ObjectPlace, OwnerPlace, Place, PlaceChange, RecordsChange, list_of, position_of,
};
use crate::document_lookup::{
    ObjectKind, find_table_position, require_check, require_column, require_index,
};
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};

/// A change that was read for the document as it is.
#[derive(Debug)]
pub enum ChangeToRevert {
    /// The change.
    Known(Change),
    /// Its object is gone, or what held it.
    Gone(Id),
}

/// The changes as `changes.revert` takes them, oldest first; none when one of them put another
/// document in the place of the whole one.
pub fn write_changes(document: &Diagram, changes: &[Change]) -> Option<Vec<Value>> {
    let mut written = Vec::new();
    for change in changes {
        match change {
            Change::Object(change) => write_object(change, &mut written),
            Change::Place(change) => {
                let place = change.before.as_ref().or(change.after.as_ref())?;
                let to_json = |place: &Option<Place>| place.as_ref().map(Place::to_json);
                written.push(json!({
                    "kind": place.kind().name(), "id": change.id, "field": "layout",
                    "before": to_json(&change.before), "after": to_json(&change.after),
                }));
            }
            Change::Records(change) => written.push(json!({
                "kind": "table", "id": change.table.id, "field": "records",
                "before": change.before, "after": change.after,
            })),
            Change::Cell(change) => written.push(json!({
                "kind": "table", "id": change.table.id, "field": "cell",
                "row": change.row, "column_id": change.column_id,
                "before": change.before, "after": change.after,
            })),
            Change::Diagram(change) => written.push(json!({
                "kind": "diagram", "id": document.id, "field": change.after.field(),
                "before": write_value(&change.before)?, "after": write_value(&change.after)?,
            })),
        }
    }
    Some(written)
}

fn write_value(value: &DiagramValue) -> Option<Value> {
    Some(match value {
        DiagramValue::Name(text) | DiagramValue::Description(text) => json!(text),
        DiagramValue::Dialect(dialect) => json!(dialect),
        DiagramValue::Settings(settings) => json!(settings),
        DiagramValue::IsLocked(is_locked) => json!(is_locked),
        DiagramValue::Whole(_) => return None,
    })
}

fn write_object(change: &ObjectChange, written: &mut Vec<Value>) {
    let (Some(before), Some(after)) = (&change.before, &change.after) else {
        let Some(object) = change.before.as_ref().or(change.after.as_ref()) else {
            return;
        };
        let parent_id = match &change.owner {
            OwnerPlace::Diagram => None,
            OwnerPlace::Table(table) => Some(&table.id),
            OwnerPlace::Column { column, .. } => Some(&column.id),
        };
        let to_json =
            |object: &Option<DocumentObject>| object.as_ref().map(DocumentObject::to_json);
        written.push(json!({
            "kind": object.kind().name(), "id": object.id(), "parent_id": parent_id,
            "position": change.position_before,
            "before": to_json(&change.before), "after": to_json(&change.after),
        }));
        return;
    };
    let mut write_field = |field: &str, old: Value, new: Value| {
        written.push(json!({
            "kind": after.kind().name(), "id": after.id(), "field": field,
            "before": old, "after": new,
        }));
    };
    let (fields_before, fields_after) = (before.to_json(), after.to_json());
    for (field, value) in fields_before.as_object().into_iter().flatten() {
        if *value != fields_after[field] {
            write_field(field, value.clone(), fields_after[field].clone());
        }
    }
    if change.position_before != change.position_after {
        let (before, after) = (change.position_before, change.position_after);
        write_field("position", json!(before), json!(after));
    }
}

/// Reads one of the changes of `changes.revert`, `number` in its list. A field is read with the
/// other fields its object has now, so the change says nothing about those.
pub fn read_change(
    document: &mut Diagram,
    given: &Value,
    number: usize,
) -> Result<ChangeToRevert, CoreFailure> {
    read_known_or_gone(document, given).ok_or_else(|| {
        CoreFailure::with_details(
            ErrorCode::InvalidOp,
            format!("changes.revert: change {number} is not a change of an object or a field"),
            Map::from_iter([("change_index".to_string(), json!(number))]),
        )
    })
}

fn read_known_or_gone(document: &mut Diagram, given: &Value) -> Option<ChangeToRevert> {
    let id = given["id"].as_str()?;
    let kind = ObjectKind::from_name(given["kind"].as_str()?)?;
    let (before, after) = (&given["before"], &given["after"]);
    let field = given["field"].as_str();
    let change = match field {
        _ if kind == ObjectKind::Diagram => Change::Diagram(DiagramChange {
            before: read_value(field?, before)?,
            after: read_value(field?, after)?,
        }),
        Some("layout") => {
            // Without either the kind of the place is not known.
            let is_place = !(before.is_null() && after.is_null());
            Change::Place(Box::new(PlaceChange {
                id: is_place.then(|| id.to_string())?,
                before: read_place(kind, before)?,
                after: read_place(kind, after)?,
            }))
        }
        Some("records" | "cell") if kind == ObjectKind::Table => {
            let Some(position) = find_table_position(document, id) else {
                return Some(ChangeToRevert::Gone(id.to_string()));
            };
            let table = ObjectPlace::at(&document.schema.tables, position);
            if field == Some("records") {
                Change::Records(Box::new(RecordsChange {
                    table,
                    before: serde_json::from_value(before.clone()).ok()?,
                    after: serde_json::from_value(after.clone()).ok()?,
                }))
            } else {
                Change::Cell(Box::new(CellChange {
                    table,
                    row: read_position(&given["row"])?,
                    column_id: given["column_id"].as_str()?.to_string(),
                    before: serde_json::from_value(before.clone()).ok()?,
                    after: serde_json::from_value(after.clone()).ok()?,
                }))
            }
        }
        _ => return read_object_change(document, kind, id, field, given),
    };
    Some(ChangeToRevert::Known(change))
}

fn read_position(value: &Value) -> Option<usize> {
    usize::try_from(value.as_u64()?).ok()
}

fn read_value(field: &str, value: &Value) -> Option<DiagramValue> {
    let text = || value.as_str().map(str::to_string);
    Some(match field {
        "name" => DiagramValue::Name(text()?),
        "description" => DiagramValue::Description(text()?),
        "dialect" => DiagramValue::Dialect(serde_json::from_value(value.clone()).ok()?),
        "settings" => {
            let mut fields = value.as_object()?.clone();
            // No undo locks a diagram, and an app before format version 9 does not send the field.
            fields.insert("locked".to_string(), Value::from(false));
            DiagramValue::Settings(serde_json::from_value(Value::Object(fields)).ok()?)
        }
        _ => return None,
    })
}

/// The place, or an inner none for null.
fn read_place(kind: ObjectKind, value: &Value) -> Option<Option<Place>> {
    if value.is_null() {
        return Some(None);
    }
    Place::from_json(kind, value.clone()).map(Some)
}

/// The object, which has to have this id, or an inner none for null.
fn read_object(kind: ObjectKind, id: &str, value: Value) -> Option<Option<DocumentObject>> {
    if value.is_null() {
        return Some(None);
    }
    let object = DocumentObject::from_json(kind, value)?;
    (object.id() == id).then_some(Some(object))
}

/// Reads a change of a field of an object that stands in a list, or of the object as a whole.
fn read_object_change(
    document: &mut Diagram,
    kind: ObjectKind,
    id: &str,
    field: Option<&str>,
    given: &Value,
) -> Option<ChangeToRevert> {
    let place = match field {
        Some(_) => find_place(document, kind, given),
        None => find_owner(document, kind, &given["parent_id"]).map(|owner| (owner, 0)),
    };
    let Some((owner, position)) = place else {
        return Some(ChangeToRevert::Gone(id.to_string()));
    };
    let (mut before, mut after) = (given["before"].clone(), given["after"].clone());
    let mut positions = (position, position);
    if let Some(field) = field {
        let mut fields = list_of(document, kind, owner)
            .own_fields_at(position)
            .to_json();
        if field == "position" {
            positions = (read_position(&before)?, read_position(&after)?);
            (before, after) = (fields.clone(), fields);
        } else {
            let mut other_fields = fields.clone();
            *fields.get_mut(field)? = before;
            *other_fields.get_mut(field)? = after;
            (before, after) = (fields, other_fields);
        }
    } else {
        // An object that came has nothing before, and one that went nothing after.
        if before.is_null() == after.is_null() {
            return None;
        }
        let position = read_position(&given["position"])?;
        positions = (position, position);
    }
    Some(ChangeToRevert::Known(Change::Object(ObjectChange {
        owner: OwnerPlace::of(document, owner),
        before: read_object(kind, id, before)?,
        after: read_object(kind, id, after)?,
        position_before: positions.0,
        position_after: positions.1,
    })))
}

/// What holds the object that `given` names by its id, and its position there.
fn find_place(
    document: &mut Diagram,
    kind: ObjectKind,
    given: &Value,
) -> Option<(ListOwner, usize)> {
    let id = given.get("id");
    Some(match kind {
        ObjectKind::Column => {
            let place = require_column(document, id).ok()?;
            (
                ListOwner::Table(place.table_position),
                place.column_position,
            )
        }
        ObjectKind::Index => {
            let place = require_index(document, id).ok()?;
            (ListOwner::Table(place.table_position), place.index_position)
        }
        ObjectKind::Check => {
            let place = require_check(document, id).ok()?;
            (place.list_owner(), place.check_position)
        }
        _ => {
            let position = position_of(document, kind, id?.as_str()?)?;
            (ListOwner::Diagram, position)
        }
    })
}

/// What holds the objects of `kind` that belong to the object `parent_id`.
fn find_owner(document: &Diagram, kind: ObjectKind, parent_id: &Value) -> Option<ListOwner> {
    if !matches!(
        kind,
        ObjectKind::Column | ObjectKind::Index | ObjectKind::Check
    ) {
        return Some(ListOwner::Diagram);
    }
    if let Some(position) = find_table_position(document, parent_id.as_str()?) {
        return Some(ListOwner::Table(position));
    }
    let place = require_column(document, Some(parent_id)).ok()?;
    (kind == ObjectKind::Check).then_some(ListOwner::Column {
        table_position: place.table_position,
        column_position: place.column_position,
    })
}
