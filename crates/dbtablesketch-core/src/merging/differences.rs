//! What differs between two versions of an object, a list or a whole schema section, each change once:
//! an object that came or went is one change with all that is in it, as compare counts them (VH-05).

use serde_json::Value;

use crate::tools::{
    LAYOUT_FIELDS, NAMED_SCHEMA_LISTS, OBJECT_LISTS, id_of, json_object, objects_of,
    positions_by_id, shared_ids,
};

/// Every list that holds objects with an id, and the kind of its objects. Tables come before
/// relationships.
pub(super) fn object_lists() -> impl Iterator<Item = (&'static str, &'static str)> {
    NAMED_SCHEMA_LISTS.iter().chain(OBJECT_LISTS).copied()
}

pub(super) fn is_object_list(field: &str) -> bool {
    object_lists().any(|(list_name, _)| list_name == field)
}

/// Whether two values are the same. The module in the browser may read a fraction with its last bit
/// off, so a place that nobody moved could differ in it.
pub(super) fn is_same(one: &Value, two: &Value) -> bool {
    match (one, two) {
        (Value::Number(one), Value::Number(two)) => {
            let (one, two) = (
                one.as_f64().unwrap_or_default(),
                two.as_f64().unwrap_or_default(),
            );
            one == two
                || (one.fract() != 0.0 && (one - two).abs() <= one.abs() * 4.0 * f64::EPSILON)
        }
        (Value::Array(one), Value::Array(two)) => {
            one.len() == two.len() && one.iter().zip(two).all(|(one, two)| is_same(one, two))
        }
        (Value::Object(one), Value::Object(two)) => {
            one.len() == two.len()
                && one
                    .iter()
                    .zip(two)
                    .all(|(one, two)| one.0 == two.0 && is_same(one.1, two.1))
        }
        _ => one == two,
    }
}

/// The object with this id in a list whose positions are known.
pub(super) fn find_object<'document>(
    objects: &'document [Value],
    positions: &serde_json::Map<String, Value>,
    id: &str,
) -> Option<&'document Value> {
    let position = positions.get(id)?.as_u64()?;
    objects.get(position as usize)
}

/// Collects the changes from one version to another.
#[derive(Default)]
pub(super) struct Differences {
    /// Whether the order of a table's columns is a change.
    pub(super) has_column_order: bool,
    /// The side that made the changes that are found next.
    pub(super) by: &'static str,
    /// The changes found, each `{ change, by, kind, id, name, fields }`.
    pub(super) found: Vec<Value>,
}

impl Differences {
    pub(super) fn add(&mut self, change: &str, kind: &str, object: &Value, fields: Vec<Value>) {
        self.found.push(json_object(&[
            ("change", &change.into()),
            ("by", &self.by.into()),
            ("kind", &kind.into()),
            ("id", &object["id"]),
            ("name", &object["name"]),
            ("fields", &Value::Array(fields)),
        ]));
    }

    /// Compares two lists of objects of `kind`.
    pub(super) fn compare_lists(&mut self, kind: &str, before: &Value, after: &Value) {
        let (objects_before, objects_after) = (objects_of(before), objects_of(after));
        let positions_before = positions_by_id(objects_before);
        let positions_after = positions_by_id(objects_after);
        for object in objects_after {
            match find_object(objects_before, &positions_before, id_of(object)) {
                Some(object_before) => self.compare_objects(kind, object_before, object),
                None => self.add("added", kind, object, Vec::new()),
            }
        }
        for object in objects_before {
            if !positions_after.contains_key(id_of(object)) {
                self.add("removed", kind, object, Vec::new());
            }
        }
    }

    /// Compares two versions of an object, whose looks are no change, and what is in it.
    pub(super) fn compare_objects(&mut self, kind: &str, before: &Value, after: &Value) {
        if before == after {
            return;
        }
        let mut fields = Vec::new();
        for (field, value) in after.as_object().into_iter().flatten() {
            let field = field.as_str();
            if !LAYOUT_FIELDS.contains(&field)
                && !is_object_list(field)
                && !is_same(&before[field], value)
            {
                fields.push(field.into());
            }
        }
        let (columns_before, columns) = (&before["columns"], &after["columns"]);
        if self.has_column_order
            && shared_ids(columns_before, columns) != shared_ids(columns, columns_before)
        {
            fields.push("column_order".into());
        }
        if !fields.is_empty() {
            self.add("changed", kind, after, fields);
        }
        for (list_name, kind) in object_lists() {
            if after[list_name].is_array() {
                self.compare_lists(kind, &before[list_name], &after[list_name]);
            }
        }
    }
}

/// How many changes compare counts between two schema sections. It does not list named schemas.
pub(super) fn count_changes(before: &Value, after: &Value) -> usize {
    let mut differences = Differences {
        has_column_order: true,
        ..Differences::default()
    };
    for (list_name, kind) in OBJECT_LISTS.iter().copied() {
        differences.compare_lists(kind, &before[list_name], &after[list_name]);
    }
    differences.found.len()
}
