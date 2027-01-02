//! Diagrams compared apart from their ids, which are new in each: for the core's test of the shared link
//! and for the server's, which makes diagrams from the same files (AP-06.1).

use std::collections::HashMap;

use serde_json::{Map, Value, json};

/// The value with every id, also as a key, replaced by its number: `id-1`, `id-2` and on in the order
/// the schema holds the objects.
pub fn with_numbered_ids(value: &Value, schema: &Value) -> Value {
    let mut ids = Vec::new();
    for kind in [
        "schemas",
        "enums",
        "tables",
        "relationships",
        "groups",
        "notes",
    ] {
        collect_ids(&schema[kind], &mut ids);
    }
    let numbers: HashMap<String, String> = ids
        .into_iter()
        .enumerate()
        .map(|(index, id)| (id, format!("id-{}", index + 1)))
        .collect();
    replace_ids(value, &numbers)
}

/// The ids of the objects in the value, in the order it holds them.
fn collect_ids(value: &Value, ids: &mut Vec<String>) {
    match value {
        Value::Object(fields) => {
            if let Some(id) = fields.get("id").and_then(Value::as_str) {
                ids.push(id.to_string());
            }
            fields.values().for_each(|field| collect_ids(field, ids));
        }
        Value::Array(items) => items.iter().for_each(|item| collect_ids(item, ids)),
        _ => {}
    }
}

fn replace_ids(value: &Value, numbers: &HashMap<String, String>) -> Value {
    let numbered = |text: &str| numbers.get(text).cloned().unwrap_or(text.to_string());
    match value {
        Value::String(text) => json!(numbered(text)),
        Value::Array(items) => items
            .iter()
            .map(|item| replace_ids(item, numbers))
            .collect(),
        Value::Object(fields) => Value::Object(
            fields
                .iter()
                .map(|(key, field)| (numbered(key), replace_ids(field, numbers)))
                .collect::<Map<_, _>>(),
        ),
        other => other.clone(),
    }
}
