//! Every operation through [`LiveDocument`] on two copies, the second with the ids of the first, and
//! what a batch that fails leaves behind.

use std::collections::BTreeSet;

use serde_json::{Value, json};

use super::{BatchFailure, LiveBatch, LiveDocument, RunBatch};
use crate::editing::changes_tests::{diagram, operations_of_every_kind};
use crate::editing::run_operations;
use crate::file_format::write_document;
use crate::model::{Diagram, Id};
use crate::operations::OPERATION_TYPES;
use crate::protocol::{CoreFailure, ErrorCode};

const LATER: &str = "2026-12-27T10:00:00.000Z";

/// Runs the operations with ids that count up from `made-1`.
fn run(document: &mut LiveDocument, operations: &Value) -> Result<RunBatch, CoreFailure> {
    let mut id_count = 0;
    let batch = LiveBatch {
        operations,
        created_ids: &[],
        updated_at: LATER,
        code_changes: None,
    };
    document.run(batch, &mut || {
        id_count += 1;
        format!("made-{id_count}")
    })
}

fn run_with_ids(
    document: &mut LiveDocument,
    operations: &Value,
    created_ids: &[Id],
) -> Result<RunBatch, CoreFailure> {
    let batch = LiveBatch {
        operations,
        created_ids,
        updated_at: LATER,
        code_changes: None,
    };
    document.run(batch, &mut || panic!("the batch brings every id it needs"))
}

fn run_within(
    document: &mut LiveDocument,
    operations: &Value,
    most_bytes: usize,
) -> Result<RunBatch, BatchFailure> {
    let mut id_count = 0;
    let batch = LiveBatch {
        operations,
        created_ids: &[],
        updated_at: LATER,
        code_changes: None,
    };
    let mut make_id = || {
        id_count += 1;
        format!("made-{id_count}")
    };
    document.run_within(batch, &mut make_id, most_bytes)
}

/// A table with a column, an index and sample data as `objects.paste` takes it.
fn copied_table() -> String {
    let text = json!({ "name": "text", "params": [], "array_dims": 0 });
    json!({
        "format": "dbtablesketch-clipboard", "format_version": 1, "dialect": "postgresql",
        "schema": {
            "schemas": [],
            "enums": [{ "id": "copied-enum", "schema_id": null, "name": "status", "values": [],
                "comment": "" }],
            "tables": [{
                "id": "copied", "name": "users", "schema_id": null, "group_id": "copied-group",
                "columns": [
                    { "id": "copied-id", "name": "id", "type": text },
                    { "id": "copied-status", "name": "status",
                      "type": { "enum_id": "copied-enum", "array_dims": 0 } },
                ],
                "indexes": [{ "id": "copied-index", "name": null, "kind": "index",
                    "method": null, "comment": "",
                    "parts": [{ "column_id": "copied-status", "order": "asc" }] }],
                "records": { "columns": ["copied-id"], "rows": [["a"]] },
            }],
            "relationships": [],
            "groups": [{ "id": "copied-group", "name": "People", "color": null, "comment": "" }],
            "notes": [],
        },
        "layout": { "tables": {}, "groups": {}, "notes": {}, "relationships": {} },
    })
    .to_string()
}

/// The batches: one for every operation, each for the diagram of `changes_tests`.
pub(crate) fn batches() -> Vec<Value> {
    let mut batches: Vec<Value> = operations_of_every_kind()
        .into_iter()
        .map(|operation| json!([operation]))
        .collect();
    let mut other_version = diagram();
    other_version.name = "First version".to_string();
    other_version.schema.notes.clear();
    batches.extend([
        json!([{ "op": "document.replace", "json": write_document(&other_version) }]),
        json!([{ "op": "diagram.lock", "locked": true }]),
        json!([{ "op": "schema.add", "schema": { "id": "audit", "name": "audit" } }]),
        json!([{ "op": "enum.add", "enum": { "id": "size", "name": "size" } },
            { "op": "enum.delete", "id": "size" }]),
        json!([{ "op": "table.add", "table": { "id": "tags", "name": "tags",
            "columns": [{ "id": "tags-id", "name": "id" }] }, "position": { "x": 9, "y": 8 } }]),
        json!([{ "op": "table.duplicate", "id": "users", "new_id": "users-copy",
            "id_map": { "users-id": "copy-id", "users-mood": "copy-mood" } }]),
        json!([{ "op": "index.add", "table_id": "users", "index": {
            "id": "by-mood", "name": null, "kind": "index", "method": null, "comment": "",
            "parts": [{ "column_id": "users-mood", "order": "asc" }] } }]),
        json!([{ "op": "check.add", "parent_id": "users",
            "check": { "id": "users-check", "name": null, "expression": "id > 0" } }]),
        json!([{ "op": "relationship.add", "relationship": {
            "id": "second-author", "kind": "many_to_one",
            "from": { "table_id": "posts", "column_ids": ["posts-id"] },
            "to": { "table_id": "users", "column_ids": ["users-id"] } } }]),
        json!([{ "op": "relationship.update", "id": "author", "set": { "name": "written_by" } }]),
        json!([{ "op": "group.add", "group": { "id": "all", "name": "All" },
            "member_ids": ["users", "posts"] }]),
        json!([{ "op": "group.update", "id": "texts", "set": { "name": "Words" } }]),
        json!([{ "op": "note.add", "note": { "id": "second-note", "content": "Hi" } }]),
        json!([{ "op": "note.update", "id": "note", "set": { "content": "Read me first" } }]),
        json!([{ "op": "note.delete", "id": "note" }]),
        json!([{ "op": "layout.resize", "id": "users", "width": 300 }]),
        json!([{ "op": "layout.collapse", "ids": ["users"], "collapsed": true }]),
        json!([{ "op": "layout.lock", "ids": ["users"], "locked": true }]),
        json!([{ "op": "layout.route", "id": "author", "route": { "from_side": "left",
            "to_side": "right", "vertical_xs": [200], "horizontal_ys": [] } }]),
        json!([{ "op": "layout.flow", "id": "author", "reversed": true }]),
        json!([{ "op": "objects.delete", "ids": ["users", "note"] }]),
        json!([{ "op": "objects.paste", "json": copied_table(), "name_copies": true,
            "position": { "x": 0, "y": 0 } }]),
        json!([{ "op": "changes.revert", "mode": "fields", "changes": [{
            "kind": "table", "id": "users", "field": "comment", "before": "People", "after": "",
        }] }]),
        // Enum values on a column become an enum of its own, with an id the core makes.
        json!([{ "op": "dialect.change", "dialect": "mysql" },
            { "op": "column.update", "id": "posts-user", "set": { "type": { "name": "set",
                "params": [], "array_dims": 0, "values": ["a", "b"] } } },
            { "op": "dialect.change", "dialect": "postgresql" }]),
    ]);
    batches
}

fn live() -> LiveDocument {
    LiveDocument::new(diagram(), 7)
}

#[test]
fn every_operation_gives_two_copies_that_are_equal_byte_for_byte() {
    let mut names = BTreeSet::new();
    let mut created_id_count = 0;
    for operations in batches() {
        for operation in operations.as_array().expect("a list") {
            names.insert(operation["op"].as_str().expect("a name").to_string());
        }
        let (mut first, mut second) = (live(), live());
        let before = first.to_json();
        let made = run(&mut first, &operations).unwrap_or_else(|failure| {
            panic!("{operations} runs: {failure:?}");
        });
        let repeated = run_with_ids(&mut second, &operations, &made.created_ids)
            .expect("the batch runs again");
        assert_ne!(first.to_json(), before, "{operations}");
        assert_eq!(first.to_json(), second.to_json(), "{operations}");
        assert_eq!(made, repeated, "{operations}");
        assert_eq!((first.revision(), made.revision), (8, 8));
        assert_eq!(first.diagram().meta.updated_at, LATER);
        created_id_count += made.created_ids.len();
    }
    let every_name: BTreeSet<String> = OPERATION_TYPES.map(str::to_string).into();
    assert_eq!(names, every_name);
    assert!(created_id_count > 5, "a paste and an enum make ids");
}

#[test]
fn a_batch_that_fails_leaves_the_document_byte_for_byte_as_it_was() {
    for operations in batches() {
        let mut failing = operations.as_array().expect("a list").clone();
        failing.push(json!({ "op": "table.delete", "id": "nobody" }));
        let mut document = live();
        let before = document.to_json();
        let failure = run(&mut document, &json!(failing)).expect_err("no such table");
        assert_eq!(failure.code, ErrorCode::NotFound, "{operations}");
        let position = failure.details.expect("details")["op_index"].clone();
        assert_eq!(position, json!(failing.len() - 1));
        assert_eq!(document.to_json(), before, "{operations}");
        assert_eq!(document.revision(), 7);
    }
}

#[test]
fn every_operation_is_measured_by_what_it_changes() {
    // A comma is counted for each object that came, whether it has one or not.
    const COMMAS: usize = 40;
    let mut shorter_count = 0;
    for operations in batches() {
        let mut expected = live();
        let before = expected.to_json();
        run(&mut expected, &operations).expect("the batch runs");
        let after = expected.to_json();

        let is_one_operation = operations.as_array().map(Vec::len) == Some(1);
        // The document may be longer between two operations than after the last.
        let room = if is_one_operation { COMMAS } else { 2_000 };
        let mut document = live();
        run_within(&mut document, &operations, after.len() + room)
            .unwrap_or_else(|failure| panic!("{operations} fits: {failure:?}"));
        assert_eq!(document.to_json(), after, "{operations}");

        let mut document = live();
        if after.len() > before.len() {
            let failure = run_within(&mut document, &operations, after.len() - 1);
            assert_eq!(failure, Err(BatchFailure::DocumentTooLarge), "{operations}");
            assert_eq!(document.to_json(), before, "{operations}");
            assert_eq!(document.revision(), 7);
        } else if after.len() < before.len() && is_one_operation {
            // Whoever has a document that is too long can make it shorter.
            run_within(&mut document, &operations, 0)
                .unwrap_or_else(|failure| panic!("{operations} shortens: {failure:?}"));
            shorter_count += 1;
        }
    }
    assert!(shorter_count > 3, "{shorter_count} batches shorten it");
}

#[test]
fn a_small_batch_that_copies_a_table_many_times_ends_at_the_limit() {
    let mut document = live();
    let before = document.to_json();
    let copies: Vec<Value> = (0..1_000)
        .map(|number| {
            json!({ "op": "table.duplicate", "id": "users", "new_id": format!("copy-{number}"),
                "id_map": { "users-id": format!("id-{number}"),
                    "users-mood": format!("mood-{number}") } })
        })
        .collect();
    let failure = run_within(&mut document, &json!(copies), before.len() + 10_000);
    assert_eq!(failure, Err(BatchFailure::DocumentTooLarge));
    assert_eq!(document.to_json(), before);

    // One after the other they add up, until the next one is too much.
    let mut taken_count = 0;
    while run_within(
        &mut document,
        &json!([copies[taken_count]]),
        before.len() + 10_000,
    )
    .is_ok()
    {
        taken_count += 1;
    }
    assert!(taken_count > 1, "{taken_count}");
    assert!(document.to_json().len() <= before.len() + 10_000);
    let one_copy = document.to_json().len() - before.len();
    assert!(one_copy + one_copy / taken_count > 10_000 - 100);
}

#[test]
fn a_failed_batch_puts_an_added_table_back_where_it_was() {
    let mut document = live();
    let table = |id: &str| json!({ "op": "table.add", "table": { "id": id, "name": id } });
    run(&mut document, &json!([table("tags"), table("carts")])).expect("two tables");
    let tables = &document.diagram().schema.tables;
    let added = json!(tables.iter().find(|table| table.id == "tags"));
    // Somebody else's delete moves it to the front.
    let delete = json!([{ "op": "table.delete", "id": "users" }]);
    run(&mut document, &delete).expect("a delete");
    let before = document.to_json();
    let undo = json!({ "op": "changes.revert", "mode": "fields", "changes": [{ "kind": "table",
        "id": "tags", "parent_id": null, "position": 2, "before": null, "after": added }] });
    run(&mut document.clone(), &json!([undo])).expect("the undo alone runs");
    let failing = json!([undo, { "op": "table.delete", "id": "nobody" }]);
    run(&mut document, &failing).expect_err("no such table");
    assert_eq!(document.to_json(), before);
}

#[test]
fn a_batch_needs_a_list_of_known_operations() {
    let mut document = live();
    for (operations, code) in [
        (json!([]), ErrorCode::InvalidRequest),
        (json!({}), ErrorCode::InvalidRequest),
        (json!([{ "id": "users" }]), ErrorCode::InvalidRequest),
        (json!([{ "op": "table.explode" }]), ErrorCode::InvalidOp),
    ] {
        let failure = run(&mut document, &operations).expect_err("refused");
        assert_eq!(failure.code, code, "{operations}");
    }
}

#[test]
fn a_position_past_the_end_is_the_end_in_a_live_batch_only() {
    let moves = [
        json!({ "op": "column.add", "table_id": "users", "index": 99,
            "column": { "id": "email", "name": "email" } }),
        json!({ "op": "column.move", "id": "posts-id", "index": 99 }),
        json!({ "op": "index.move", "id": "by-user", "index": 99 }),
        json!({ "op": "group.move", "id": "people", "index": 99 }),
    ];
    for operation in &moves {
        let mut unchanged = diagram();
        let operations = std::slice::from_ref(operation);
        let failure = run_operations(&mut unchanged, operations, &mut || unreachable!(), &[])
            .expect_err("apply refuses it");
        assert_eq!(failure.code, ErrorCode::InvalidOp, "{operation}");
        assert!(unchanged == diagram());
    }
    let mut document = live();
    run(&mut document, &json!(moves)).expect("a live batch takes them");
    let schema = &document.diagram().schema;
    let last_column = |table: usize| schema.tables[table].columns.last().map(|last| &*last.id);
    assert_eq!(last_column(0), Some("email"));
    assert_eq!(last_column(1), Some("posts-id"));
    let last_index = schema.tables[1].indexes.last();
    assert_eq!(last_index.map(|last| &*last.id), Some("by-user"));
    assert_eq!(schema.groups.last().map(|last| &*last.id), Some("people"));

    for index in [json!(-1), json!(0.5), json!("1"), Value::Null] {
        let operations = json!([{ "op": "column.move", "id": "posts-id", "index": index }]);
        let failure = run(&mut document, &operations).expect_err("no position");
        assert_eq!(failure.code, ErrorCode::InvalidOp, "{operations}");
    }
}

#[test]
fn an_id_of_the_batch_that_the_document_has_is_refused() {
    let paste = json!([{ "op": "objects.paste", "json": copied_table(),
        "position": { "x": 0, "y": 0 } }]);
    let made = run(&mut live(), &paste).expect("a paste").created_ids;
    for taken in [
        "diagram",
        "users",
        "users-id",
        "by-user",
        "note",
        made[0].as_str(),
    ] {
        let mut created_ids = made.clone();
        *created_ids.last_mut().expect("an id") = taken.to_string();
        let mut document = live();
        let before = document.to_json();
        let failure = run_with_ids(&mut document, &paste, &created_ids).expect_err("taken");
        assert_eq!(failure.code, ErrorCode::Conflict);
        assert_eq!(failure.details.expect("details")["id"], json!(taken));
        assert_eq!(document.to_json(), before);
    }
}

#[test]
fn the_ids_a_batch_brings_are_used_first_and_missing_ones_are_made() {
    let paste = json!([{ "op": "objects.paste", "json": copied_table(),
        "position": { "x": 0, "y": 0 } }]);
    let created_ids = ["mine".to_string()];
    let batch = LiveBatch {
        operations: &paste,
        created_ids: &created_ids,
        updated_at: LATER,
        code_changes: None,
    };
    let mut id_count = 0;
    let run = live()
        .run(batch, &mut || {
            id_count += 1;
            format!("servers-{id_count}")
        })
        .expect("a paste");
    assert_eq!(run.created_ids[..2], ["mine", "servers-1"]);
    let unneeded = ["unneeded".to_string()];
    let rename = json!([{ "op": "table.update", "id": "users", "set": { "name": "people" } }]);
    let run = run_with_ids(&mut live(), &rename, &unneeded).expect("a rename");
    assert!(run.created_ids.is_empty(), "only the ids really used");
}

#[test]
fn a_diagram_with_code_takes_only_another_document() {
    let with_code = |code: Option<&str>| -> Diagram {
        let mut document = diagram();
        document.dbml_text = code.map(str::to_string);
        document
    };
    let rename = json!({ "op": "table.update", "id": "users", "set": { "name": "people" } });
    let replace =
        |code| json!({ "op": "document.replace", "json": write_document(&with_code(code)) });
    let mut document = LiveDocument::new(with_code(Some("// mine")), 7);
    let failure = run(&mut document, &json!([rename])).expect_err("the text would be left behind");
    assert_eq!(failure.code, ErrorCode::Unsupported);
    run(&mut document, &json!([replace(Some("// restored"))])).expect("another document");
    assert_eq!(document.diagram().dbml_text.as_deref(), Some("// restored"));
    run(&mut document, &json!([replace(None)])).expect("one without code");
    run(&mut document, &json!([rename])).expect("no text is left");

    let before = document.to_json();
    let both = json!([replace(Some("// restored")), rename]);
    let failure = run(&mut document, &both).expect_err("the text says users");
    assert_eq!(failure.code, ErrorCode::Unsupported);
    assert_eq!(document.to_json(), before);
}
