//! The digest of a review (`09-core-interface.md`, Planned requests; D30, Against a newer document):
//! one short text for everything a review lists. Two reviews with the same digest list the same
//! changes, so what was seen is what is applied. It holds nothing of the layout: somebody who only
//! moves a table does not make it another one.

use std::collections::HashMap;

use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

use crate::file_format::write_compact_json;
use crate::tools::{
    LAYOUT_FIELDS, NAMED_SCHEMA_LISTS, OBJECT_LISTS, ObjectLists, id_of, json_object, objects_of,
};

/// The objects of a schema section by kind and id, those in a table or column too.
pub(super) type ObjectsById<'section> = HashMap<(&'section str, &'section str), &'section Value>;

pub(super) fn objects_by_id(schema_section: &Value) -> ObjectsById<'_> {
    let mut objects = HashMap::new();
    collect_objects(schema_section, NAMED_SCHEMA_LISTS, &mut objects);
    collect_objects(schema_section, OBJECT_LISTS, &mut objects);
    objects
}

fn collect_objects<'section>(
    parent: &'section Value,
    lists: ObjectLists,
    objects: &mut ObjectsById<'section>,
) {
    for &(list_name, kind) in lists {
        for object in objects_of(&parent[list_name]) {
            objects.insert((kind, id_of(object)), object);
            collect_objects(object, OBJECT_LISTS, objects);
        }
    }
}

/// The SHA-256, in lowercase hex, of what a review lists: `answer` with its lists and `schemas`. An
/// added or removed object counts with all its fields but its looks, a changed one with the old and
/// new values.
///
/// The text that is hashed is compact JSON with sorted keys (`serde_json`'s maps are sorted) and
/// numbers as JavaScript writes them, and each list is a map by kind and id: neither the order of
/// the operations nor `40` against `40.0` makes a difference.
pub(super) fn review_digest(
    answer: &Value,
    before: &ObjectsById<'_>,
    after: &ObjectsById<'_>,
) -> String {
    let mut listed = Map::new();
    for lists in [answer, &answer["schemas"]] {
        for (list_name, objects) in [
            ("added", Some(after)),
            ("changed", None),
            ("removed", Some(before)),
        ] {
            for entry in objects_of(&lists[list_name]) {
                let kind = entry["kind"].as_str().unwrap_or_default();
                let id = id_of(entry);
                let whole_object = objects.and_then(|objects| objects.get(&(kind, id)));
                let mut content = json_object(&[
                    ("entry", entry),
                    ("object", whole_object.copied().unwrap_or(&Value::Null)),
                ]);
                if let Value::Object(fields) = &mut content["object"] {
                    for field in LAYOUT_FIELDS {
                        fields.remove(field);
                    }
                }
                listed.insert(format!("{list_name} {kind} {id}"), content);
            }
        }
    }
    let hash = Sha256::digest(write_compact_json(&listed));
    hash.iter().map(|byte| format!("{byte:02x}")).collect()
}
