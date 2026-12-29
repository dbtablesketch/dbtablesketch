//! What a review says beside its lists (`09-core-interface.md`, Tools): the issues a patch adds and
//! takes away, and which of the values it was written for somebody has changed since.

use std::collections::{HashMap, HashSet};

use serde_json::Value;

use super::review_digest::ObjectsById;
use crate::file_format::write_compact_json;
use crate::model::Id;
use crate::tools::{id_of, json_object, objects_of};
use crate::validation::{Issue, IssueList};

/// The issues of `issues` that `others` does not have, by code and objects: a message also has names,
/// which a rename changes without making another issue of it.
pub(super) fn issues_only_in(issues: &IssueList, others: &IssueList) -> IssueList {
    IssueList {
        errors: only_in(&issues.errors, &others.errors),
        warnings: only_in(&issues.warnings, &others.warnings),
    }
}

fn only_in(issues: &[Issue], others: &[Issue]) -> Vec<Issue> {
    fn key(issue: &Issue) -> (&str, &[Id]) {
        (&issue.code, &issue.object_ids)
    }
    // Counted, since one object can have the same issue twice.
    let mut counts: HashMap<_, usize> = HashMap::new();
    for other in others {
        *counts.entry(key(other)).or_default() += 1;
    }
    let mut found = Vec::new();
    for issue in issues {
        match counts.get_mut(&key(issue)) {
            Some(count) if *count > 0 => *count -= 1,
            _ => found.push(issue.clone()),
        }
    }
    found
}

/// The fields of `first_changes`, the lists of an earlier review, whose value in the diagram is not
/// `before` any more, with both values. An object that is gone has no value to compare.
pub(super) fn edited_since(first_changes: &Value, current: &ObjectsById<'_>) -> Value {
    let mut edited = Vec::new();
    for lists in [first_changes, &first_changes["schemas"]] {
        for entry in objects_of(&lists["changed"]) {
            let kind = entry["kind"].as_str().unwrap_or_default();
            let Some(object) = current.get(&(kind, id_of(entry))) else {
                continue;
            };
            let mut changes = Vec::new();
            for change in objects_of(&entry["changes"]) {
                let (field, before) = (&change["field"], &change["before"]);
                let now = current_value(object, field.as_str().unwrap_or_default(), before);
                // As text: a browser writes 40 where a value here is 40.0.
                if write_compact_json(&now) != write_compact_json(before) {
                    changes.push(json_object(&[
                        ("field", field),
                        ("before", before),
                        ("now", &now),
                    ]));
                }
            }
            if changes.is_empty() {
                continue;
            }
            let mut edited_object = json_object(&[
                ("kind", &entry["kind"]),
                ("id", &entry["id"]),
                ("name", &object["name"]),
                ("changes", &Value::Array(changes)),
            ]);
            if !entry["table_id"].is_null() {
                edited_object["table_id"] = entry["table_id"].clone();
            }
            edited.push(edited_object);
        }
    }
    Value::Array(edited)
}

/// The value a changed field has now. Of a table's columns only those named in `before` count: a
/// column added since changes nothing about their order.
fn current_value(object: &Value, field: &str, before: &Value) -> Value {
    if field != "column_order" {
        return object[field].clone();
    }
    let named_ids: HashSet<&str> = objects_of(before)
        .iter()
        .filter_map(Value::as_str)
        .collect();
    let columns = objects_of(&object["columns"])
        .iter()
        .map(|column| &column["id"]);
    columns
        .filter(|id| id.as_str().is_some_and(|id| named_ids.contains(id)))
        .cloned()
        .collect()
}
