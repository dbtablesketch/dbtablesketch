//! The file of every published release opens with everything in it (DR-08.3), as the TypeScript
//! reader's test proves too (`packages/file-format/src/release-files.test.ts`).

mod common;

use common::{fixture_bytes, fixture_names, fixture_text};
use dbtablesketch_core::file_format::{CURRENT_FORMAT_VERSION, read_document, write_document};
use serde_json::{Value, json};

/// Adds the path of every value of `before` that is gone from `after` or different there. List
/// entries are matched by `id`, those without one by position; new fields are fine.
fn collect_missing_fields(before: &Value, after: &Value, path: &str, problems: &mut Vec<String>) {
    match (before, after) {
        (Value::Object(before_fields), Value::Object(after_fields)) => {
            for (name, before_value) in before_fields {
                let field_path = format!("{path}/{name}");
                match after_fields.get(name) {
                    Some(after_value) => {
                        collect_missing_fields(before_value, after_value, &field_path, problems);
                    }
                    None => problems.push(format!("{field_path}: gone")),
                }
            }
        }
        (Value::Array(before_entries), Value::Array(after_entries)) => {
            if before_entries.len() != after_entries.len() {
                problems.push(format!("{path}: different length"));
            }
            for (index, before_entry) in before_entries.iter().enumerate() {
                // An upgrade adds no entries, so an entry with an id also keeps its position.
                let entry_path = match before_entry.get("id").and_then(Value::as_str) {
                    Some(id) => format!("{path}/{id}"),
                    None => format!("{path}/{index}"),
                };
                match after_entries.get(index) {
                    Some(after_entry) => {
                        collect_missing_fields(before_entry, after_entry, &entry_path, problems);
                    }
                    None => problems.push(format!("{entry_path}: gone")),
                }
            }
        }
        _ => {
            if before != after {
                problems.push(format!("{path}: different"));
            }
        }
    }
}

fn missing_fields(before: &Value, after: &Value) -> Vec<String> {
    let mut problems = Vec::new();
    collect_missing_fields(before, after, "", &mut problems);
    problems
}

// AC: DR-08.3
#[test]
fn a_diagram_saved_by_any_release_opens_with_everything_it_had() {
    let names = fixture_names("releases");
    for first_release in ["0.1.0-beta.1.dbts.json", "0.1.0-beta.2.dbts.json"] {
        assert!(
            names.iter().any(|name| name == first_release),
            "{first_release} is there"
        );
    }
    for name in names {
        let saved_text = fixture_text("releases", &name);
        let mut saved: Value = serde_json::from_str(&saved_text).expect("a release file is JSON");
        let saved_version = saved["format_version"]
            .as_u64()
            .and_then(|version| u32::try_from(version).ok())
            .expect("a release file has a format version");

        let opened = read_document(&fixture_bytes("releases", &name))
            .unwrap_or_else(|problem| panic!("{name} opens: {problem}"));
        let is_older_format = saved_version < CURRENT_FORMAT_VERSION;
        assert!(!opened.is_read_only, "{name} can be edited");
        assert!(!opened.diagram.settings.locked, "{name} is unlocked");
        assert_eq!(
            opened.upgraded_from,
            is_older_format.then_some(saved_version),
            "{name}"
        );
        // The notice of the upgrade is the only sentence a person may see.
        assert_eq!(
            opened.warnings.len(),
            usize::from(is_older_format),
            "{name}: {:?}",
            opened.warnings
        );

        // What the upgrade steps change on purpose. Every release is from version 6 on, so
        // `autosave_seconds` keeps its value.
        saved["format_version"] = json!(CURRENT_FORMAT_VERSION);
        let written_text = write_document(&opened.diagram);
        let written: Value = serde_json::from_str(&written_text).expect("the writer gives JSON");
        assert_eq!(
            missing_fields(&saved, &written),
            Vec::<String>::new(),
            "{name} keeps every value"
        );

        let reopened = read_document(written_text.as_bytes())
            .unwrap_or_else(|problem| panic!("{name} written again opens: {problem}"));
        assert_eq!(reopened.warnings, Vec::<String>::new(), "{name}");
        assert_eq!(write_document(&reopened.diagram), written_text, "{name}");
    }
}

// AC: DR-08.3
#[test]
fn a_lost_or_changed_value_is_found_by_its_path() {
    let before = json!({
        "tables": [{ "id": "users", "name": "users" }, { "id": "posts", "params": [10, 2] }],
        "note": null,
    });
    let with_new_field = json!({
        "tables": [
            { "id": "users", "name": "users", "locked": false },
            { "id": "posts", "params": [10, 2] },
        ],
        "note": null,
        "dbml_text": null,
    });
    assert_eq!(
        missing_fields(&before, &with_new_field),
        Vec::<String>::new()
    );
    let with_losses = json!({
        "tables": [{ "id": "users", "name": "people" }, { "id": "posts", "params": [10] }],
    });
    let mut problems = missing_fields(&before, &with_losses);
    problems.sort();
    assert_eq!(
        problems,
        [
            "/note: gone",
            "/tables/posts/params/1: gone",
            "/tables/posts/params: different length",
            "/tables/users/name: different",
        ]
    );
}
