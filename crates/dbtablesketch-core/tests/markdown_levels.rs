//! The two levels of Markdown for AI (AP-04.4). `simple` gives the golden files in
//! `packages/core-protocol/fixtures/export/simple/`, and `detailed` what the export gives without
//! the option, which `export_fixtures.rs` holds to its own golden files (EX-10).
#![cfg(feature = "file-exports")]

use std::fs;
use std::path::Path;

use dbtablesketch_core::export::{exporter_for, write_export};
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::model::Diagram;
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode};
use large_diagram::large_diagram;
use serde_json::{Map, Value, json};

// The examples measure with the same diagram, and need more of it.
#[allow(dead_code)]
#[path = "../examples/large_diagram/mod.rs"]
mod large_diagram;

/// Each golden file with the diagram it is of.
const SIMPLE_CASES: [(&str, &str); 6] = [
    (
        "every-field",
        "file-format/fixtures/valid/every-field.dbts.json",
    ),
    (
        "online-shop-mariadb",
        "core-protocol/fixtures/online-shop/mariadb.dbts.json",
    ),
    (
        "online-shop-mysql",
        "core-protocol/fixtures/online-shop/mysql.dbts.json",
    ),
    (
        "online-shop-postgresql",
        "core-protocol/fixtures/online-shop/postgresql.dbts.json",
    ),
    (
        "online-shop-sqlite",
        "core-protocol/fixtures/online-shop/sqlite.dbts.json",
    ),
    (
        "online-shop-sqlserver",
        "core-protocol/fixtures/online-shop/sqlserver.dbts.json",
    ),
];

/// The bytes of the large fixture, 2,000 tables of 10 columns, at both levels.
const LARGE_DETAILED_BYTES: usize = 1_147_542;
const LARGE_SIMPLE_BYTES: usize = 829_542;

fn read_package_file(relative_path: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages")
        .join(relative_path);
    fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

fn open_diagram(relative_path: &str) -> Diagram {
    read_document(read_package_file(relative_path).as_bytes())
        .expect("the diagram opens")
        .diagram
}

fn markdown_of(diagram: &Diagram, scope: &Value, options: Value) -> Result<String, CoreFailure> {
    let options: Map<String, Value> = serde_json::from_value(options).expect("an object");
    let exporter = exporter_for("markdown_ai").expect("the Markdown exporter");
    let written = write_export(exporter, diagram, Some(scope), &options, 0)?;
    assert_eq!(written.mime, "text/markdown");
    Ok(String::from_utf8(written.bytes).expect("an export is UTF-8"))
}

fn whole_markdown(diagram: &Diagram, options: Value) -> String {
    markdown_of(diagram, &json!("all"), options).expect("the export")
}

// AC: AP-04.4
#[test]
fn simple_markdown_keeps_tables_keys_relationships_and_enums_alone() {
    for (case_name, diagram_path) in SIMPLE_CASES {
        let diagram = open_diagram(diagram_path);
        let expected = read_package_file(&format!(
            "core-protocol/fixtures/export/simple/{case_name}.md"
        ));
        let simple = whole_markdown(&diagram, json!({ "level": "simple" }));
        assert_eq!(simple, expected, "{case_name}");
        assert!(
            simple.len() < whole_markdown(&diagram, json!({})).len(),
            "{case_name} is shorter"
        );
    }
}

// AC: AP-04.4
#[test]
fn detailed_is_the_level_without_the_option() {
    for (case_name, diagram_path) in SIMPLE_CASES {
        let diagram = open_diagram(diagram_path);
        let without_level = whole_markdown(&diagram, json!({}));
        for level in [json!("detailed"), Value::Null] {
            assert_eq!(
                whole_markdown(&diagram, json!({ "level": level })),
                without_level,
                "{case_name} with {level}"
            );
        }
    }
}

// AC: AP-04.4
#[test]
fn simple_markdown_of_some_tables_still_names_the_tables_outside() {
    let diagram = open_diagram("core-protocol/fixtures/online-shop/postgresql.dbts.json");
    let scope = json!({ "ids": ["orders", "order_items"] });
    let simple = markdown_of(&diagram, &scope, json!({ "level": "simple" })).expect("the export");
    assert!(simple.contains("| user_id | `uuid` | FK -> users.id (not in this export) |"));
    assert!(simple.contains("| order_id | `uuid` | FK -> orders.id |"));
    assert!(!simple.contains("## Groups"));
}

// AC: AP-04.4
#[test]
fn simple_markdown_with_ids_lists_the_ids_of_what_it_shows_alone() {
    let diagram = open_diagram("file-format/fixtures/valid/every-field.dbts.json");
    let ids_part = |options: Value| {
        let text = whole_markdown(&diagram, options);
        let (_, ids_part) = text.split_once("## Ids\n").expect("the part with the ids");
        ids_part.to_owned()
    };
    let has_line_of = |part: &str, kind: &str| {
        part.lines()
            .any(|line| line.starts_with(&format!("- {kind} ")))
    };
    let simple = ids_part(json!({ "level": "simple", "with_ids": true }));
    let detailed = ids_part(json!({ "with_ids": true }));
    for kind in ["table", "column", "relationship", "enum"] {
        assert!(has_line_of(&simple, kind), "{kind}");
    }
    for kind in ["index", "check", "group", "note"] {
        assert!(has_line_of(&detailed, kind), "{kind} in full");
        assert!(!has_line_of(&simple, kind), "{kind}");
    }
}

// AC: AP-04.4
#[test]
fn the_large_fixture_has_its_size_at_both_levels() {
    let diagram = large_diagram();
    let detailed = whole_markdown(&diagram, json!({ "level": "detailed" }));
    let simple = whole_markdown(&diagram, json!({ "level": "simple" }));
    assert_eq!(
        (detailed.len(), simple.len()),
        (LARGE_DETAILED_BYTES, LARGE_SIMPLE_BYTES)
    );
}

// AC: AP-04.4
#[test]
fn another_level_is_refused_with_the_names_of_both() {
    let diagram = open_diagram("file-format/fixtures/valid/empty.dbts.json");
    for level in [json!("short"), json!("Simple"), json!(""), json!(1)] {
        let failure = markdown_of(&diagram, &json!("all"), json!({ "level": level }))
            .expect_err("another level fails");
        assert_eq!(failure.code, ErrorCode::InvalidRequest, "{level}");
        assert_eq!(failure.message, "level must be simple or detailed");
    }
}
