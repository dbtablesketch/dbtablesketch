//! Every field of the file's JSON Schema is merged: a field added later without a merge fails here.

use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use serde_json::{Value, json};

use super::merge_documents::merge_documents;

/// The fields that no merge changes: both files are of one diagram and one format.
const NEVER_MERGED: [&str; 3] = ["/format", "/format_version", "/id"];

/// The fields that never ask besides those of the layout, by their last name.
const NEVER_ASK: [&str; 7] = [
    "color",
    "font_size",
    "default_table_color",
    "dbml_text",
    "created_at",
    "updated_at",
    "app_version",
];

fn read_json(path: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages")
        .join(path);
    serde_json::from_slice(&fs::read(path).expect("a readable file")).expect("JSON")
}

/// The blog, which has an object of every kind, with a line shaped by hand.
fn blog() -> Value {
    let mut blog = read_json("core-protocol/fixtures/merge/base.dbts.json");
    blog["layout"]["relationships"]["r-user-posts"] = json!({ "flow_reversed": true });
    blog
}

/// Walks the schema beside a document and collects the place of every field that is merged whole.
struct FieldWalk<'schema> {
    schema: &'schema Value,
    document: &'schema Value,
    fields: Vec<String>,
    lists: BTreeSet<&'schema str>,
    lists_with_objects: BTreeSet<&'schema str>,
}

impl<'schema> FieldWalk<'schema> {
    fn resolve(&self, node: &'schema Value) -> &'schema Value {
        match node["$ref"].as_str() {
            Some(reference) => {
                let pointer = reference.trim_start_matches('#');
                self.schema.pointer(pointer).expect("a definition")
            }
            None => node,
        }
    }

    fn visit(&mut self, definition: &'schema Value, place: &str) {
        let properties = definition["properties"].as_object().expect("properties");
        for (name, node) in properties {
            let place = format!("{place}/{name}");
            let node = self.resolve(node);
            let value = self.document.pointer(&place).unwrap_or(&Value::Null);
            let items = self.resolve(&node["items"]);
            if items["properties"]["id"].is_object() {
                self.lists.insert(name);
                for position in 0..value.as_array().expect("a list").len() {
                    self.lists_with_objects.insert(name);
                    self.visit(items, &format!("{place}/{position}"));
                }
            } else if node["additionalProperties"].is_object() {
                let places = value.as_object().expect("places by id");
                let id = places.keys().next().expect("an object with a place");
                let place_definition = self.resolve(&node["additionalProperties"]);
                self.visit(place_definition, &format!("{place}/{id}"));
            } else if ["settings", "schema", "layout", "meta"].contains(&name.as_str()) {
                self.visit(node, &place);
            } else if name != "id" && !NEVER_MERGED.contains(&place.as_str()) {
                self.fields.push(place);
            }
        }
    }
}

fn every_field(schema: &Value, document: &Value) -> Vec<String> {
    let mut walk = FieldWalk {
        schema,
        document,
        fields: Vec::new(),
        lists: BTreeSet::new(),
        lists_with_objects: BTreeSet::new(),
    };
    walk.visit(schema, "");
    assert_eq!(
        walk.lists, walk.lists_with_objects,
        "the document has an object in every list"
    );
    walk.fields
}

/// The document with another value in the field. What is merged whole may hold anything.
fn with_field(document: &Value, place: &str, value: &str) -> Value {
    let mut document = document.clone();
    let (parent, name) = place.rsplit_once('/').expect("a place in the document");
    document.pointer_mut(parent).expect("the field's object")[name] = value.into();
    document
}

// AC: PG-19.2
#[test]
fn a_field_that_one_side_changed_is_in_the_result() {
    let schema = read_json("file-format/schema/dbtablesketch.schema.json");
    let base = blog();
    let fields = every_field(&schema, &base);
    assert!(fields.len() > 80, "{fields:?}");
    for place in fields {
        let changed = with_field(&base, &place, "one");
        for sides in [[&base, &base, &changed], [&base, &changed, &base]] {
            let merged = merge_documents(sides);
            assert_eq!(merged.document, changed, "{place}");
            assert_eq!(merged.conflicts, Vec::<Value>::new(), "{place}");
            assert!(!merged.other_text_changed, "{place}");
        }
    }
}

// AC: PG-19.3
#[test]
fn a_field_that_both_sides_changed_is_a_conflict_or_stays() {
    let schema = read_json("file-format/schema/dbtablesketch.schema.json");
    let base = blog();
    for place in every_field(&schema, &base) {
        let name = place.rsplit('/').next().expect("a field");
        let mine = with_field(&base, &place, "one");
        let other = with_field(&base, &place, "two");
        let merged = merge_documents([&base, &mine, &other]);
        assert_eq!(merged.document, mine, "{place}");
        assert_eq!(merged.other_text_changed, name == "dbml_text", "{place}");
        if place.starts_with("/layout/") || NEVER_ASK.contains(&name) {
            assert_eq!(merged.conflicts, Vec::<Value>::new(), "{place}");
            continue;
        }
        let field = match place.starts_with("/settings/") {
            true => format!("settings.{name}"),
            false => name.to_string(),
        };
        assert_eq!(merged.conflicts.len(), 1, "{place}");
        let conflict = &merged.conflicts[0];
        assert_eq!(conflict["field"], field, "{place}");
        assert_eq!(conflict["mine"], "one", "{place}");
        assert_eq!(conflict["other"], "two", "{place}");
    }
}
