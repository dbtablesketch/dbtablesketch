//! How much longer changes made the document as it is stored, compact JSON. It is found from the
//! changes alone, so a small change of a large diagram costs little.

use serde::Serialize;

use super::changes::{Change, DiagramValue, DocumentObject, Place};
use crate::file_format::write_compact_json;
use crate::model::Diagram;

/// How many bytes the value takes in the document.
pub(crate) fn json_bytes<Value: Serialize + ?Sized>(value: &Value) -> i64 {
    i64::try_from(write_compact_json(value).len()).unwrap_or(i64::MAX)
}

/// How many bytes the changes, which one operation just made, added to `document`; negative when it
/// became shorter. Never less than the truth, and more by at most one for each object that came or
/// went: the comma beside it is there only in a list with others.
pub(crate) fn growth_of(changes: &[Change], document: &Diagram) -> i64 {
    changes
        .iter()
        .map(|change| growth_of_change(change, document))
        .fold(0, i64::saturating_add)
}

fn growth_of_change(change: &Change, document: &Diagram) -> i64 {
    match change {
        Change::Object(change) => growth_between(
            change.before.as_ref().map(object_bytes),
            change.after.as_ref().map(object_bytes),
        ),
        Change::Place(change) => {
            // The id is the place's key, with a colon behind it.
            let key_bytes = json_bytes(&change.id) + 1;
            growth_between(
                change
                    .before
                    .as_ref()
                    .map(|place| key_bytes + place_bytes(place)),
                change
                    .after
                    .as_ref()
                    .map(|place| key_bytes + place_bytes(place)),
            )
        }
        Change::Records(change) => json_bytes(&change.after) - json_bytes(&change.before),
        Change::Cell(change) => json_bytes(&change.after) - json_bytes(&change.before),
        Change::Diagram(change) => {
            value_bytes(&change.after, document) - value_bytes(&change.before, document)
        }
    }
}

/// The growth of a list or a map in which an entry of `before` bytes became one of `after` bytes.
fn growth_between(before: Option<i64>, after: Option<i64>) -> i64 {
    let comma = i64::from(before.is_none() && after.is_some());
    after.unwrap_or(0) - before.unwrap_or(0) + comma
}

fn object_bytes(object: &DocumentObject) -> i64 {
    match object {
        DocumentObject::Schema(schema) => json_bytes(schema),
        DocumentObject::Enum(named_enum) => json_bytes(named_enum),
        DocumentObject::Table(table) => json_bytes(table),
        DocumentObject::Column(column) => json_bytes(column),
        DocumentObject::Index(index) => json_bytes(index),
        DocumentObject::Check(check) => json_bytes(check),
        DocumentObject::Relationship(relationship) => json_bytes(relationship),
        DocumentObject::Group(group) => json_bytes(group),
        DocumentObject::Note(note) => json_bytes(note),
    }
}

fn place_bytes(place: &Place) -> i64 {
    match place {
        Place::Table(layout) => json_bytes(layout),
        Place::Group(layout) => json_bytes(layout),
        Place::Note(layout) => json_bytes(layout),
        Place::Relationship(layout) => json_bytes(layout),
    }
}

fn value_bytes(value: &DiagramValue, document: &Diagram) -> i64 {
    match value {
        DiagramValue::Name(text) | DiagramValue::Description(text) => json_bytes(text),
        DiagramValue::Dialect(dialect) => json_bytes(dialect),
        DiagramValue::Settings(settings) => json_bytes(settings),
        DiagramValue::IsLocked(is_locked) => json_bytes(is_locked),
        DiagramValue::Whole(Some(diagram)) => json_bytes(diagram),
        // The value after such a change is not kept: it is the document.
        DiagramValue::Whole(None) => json_bytes(document),
    }
}
