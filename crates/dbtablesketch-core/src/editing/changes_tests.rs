//! The changes of a step as data: every kind is taken back, by the id of what it changed and not by
//! where that stood.

use serde_json::{Map, Value, json};

use super::changes::{Change, DocumentObject, undo_all};
use super::run_operations;
use crate::defaults::{NewDiagram, new_diagram};
use crate::model::{Diagram, Dialect};

/// Runs the operations and gives what they changed.
pub(super) fn run(document: &mut Diagram, operations: Value) -> Vec<Change> {
    let operations = operations.as_array().expect("a list of operations");
    let mut id_count = 0;
    let mut new_id = || {
        id_count += 1;
        format!("new-{id_count}")
    };
    run_operations(document, operations, &mut new_id, &[])
        .expect("the operations run")
        .undo_steps
}

/// A PostgreSQL diagram with an object of every kind.
pub(crate) fn diagram() -> Diagram {
    let mut document = new_diagram(NewDiagram {
        id: "diagram".to_string(),
        name: "Blog".to_string(),
        dialect: Dialect::Postgresql,
        settings: &Map::new(),
        now: "2026-12-27T00:00:00.000Z".to_string(),
        app_version: "9.9.9".to_string(),
    })
    .expect("a diagram");
    let mood = json!({ "enum_id": "mood", "array_dims": 0 });
    run(
        &mut document,
        json!([
            { "op": "schema.add", "schema": { "id": "sales", "name": "sales" } },
            { "op": "enum.add", "enum": { "id": "mood", "name": "mood", "schema_id": "sales" } },
            { "op": "table.add", "table": { "id": "users", "name": "users", "columns": [
                { "id": "users-id", "name": "id" },
                { "id": "users-mood", "name": "mood", "type": mood,
                  "default": { "kind": "expression", "value": "'ok'::sales.mood" } },
            ] } },
            { "op": "table.add", "table": {
                "id": "posts", "name": "posts", "schema_id": "sales",
                "columns": [
                    { "id": "posts-id", "name": "id" }, { "id": "posts-user", "name": "user_id" },
                ],
                "records": { "columns": ["posts-id", "posts-user"], "rows": [[1, 2], [3, 4]] },
            } },
            { "op": "index.add", "table_id": "posts", "index": {
                "id": "by-user", "name": null, "kind": "index", "method": null, "comment": "",
                "parts": [
                    { "column_id": "posts-id", "order": "asc" },
                    { "column_id": "posts-user", "order": "asc" },
                ],
            } },
            { "op": "index.add", "table_id": "posts", "index": {
                "id": "by-id", "name": null, "kind": "index", "method": null, "comment": "",
                "parts": [{ "column_id": "posts-id", "order": "asc" }],
            } },
            { "op": "check.add", "parent_id": "posts",
              "check": { "id": "table-check", "name": null, "expression": "user_id > 0" } },
            { "op": "check.add", "parent_id": "posts-user",
              "check": { "id": "column-check", "name": null, "expression": "user_id < 9" } },
            { "op": "relationship.add", "relationship": {
                "id": "author", "kind": "many_to_one",
                "from": { "table_id": "posts", "column_ids": ["posts-user"] },
                "to": { "table_id": "users", "column_ids": ["users-id"] },
            } },
            { "op": "note.add", "note": { "id": "note", "content": "Read me" } },
            { "op": "group.add", "group": { "id": "people", "name": "People" },
              "member_ids": ["users", "note"] },
            { "op": "group.add", "group": { "id": "texts", "name": "Texts" }, "member_ids": [] },
        ]),
    );
    document
}

/// An operation of every kind that changes the diagram.
pub(crate) fn operations_of_every_kind() -> Vec<Value> {
    vec![
        json!({ "op": "diagram.update", "set": { "name": "Shop", "description": "Sells" } }),
        json!({ "op": "settings.update", "set": { "comments_collapsed": true } }),
        json!({ "op": "dialect.change", "dialect": "mysql" }),
        json!({ "op": "schema.update", "id": "sales", "set": { "name": "shop" } }),
        json!({ "op": "schema.delete", "id": "sales" }),
        json!({ "op": "enum.update", "id": "mood", "set": { "name": "feeling" } }),
        json!({ "op": "table.update", "id": "posts", "set": { "name": "texts" } }),
        json!({ "op": "table.delete", "id": "users" }),
        json!({ "op": "column.add", "table_id": "users", "index": 0,
            "column": { "id": "email", "name": "email" } }),
        json!({ "op": "column.update", "id": "posts-user", "set": { "name": "author_id" } }),
        json!({ "op": "column.move", "id": "posts-user", "index": 0 }),
        json!({ "op": "column.delete", "id": "posts-user" }),
        json!({ "op": "column.delete", "id": "posts-id" }),
        json!({ "op": "index.update", "id": "by-user", "set": { "comment": "Fast" } }),
        json!({ "op": "index.move", "id": "by-id", "index": 0 }),
        json!({ "op": "index.delete", "id": "by-user" }),
        json!({ "op": "check.update", "id": "column-check", "set": { "expression": "true" } }),
        json!({ "op": "check.delete", "id": "column-check" }),
        json!({ "op": "check.delete", "id": "table-check" }),
        json!({ "op": "relationship.swap", "id": "author" }),
        json!({ "op": "relationship.delete", "id": "author" }),
        json!({ "op": "group.move", "id": "texts", "index": 0 }),
        json!({ "op": "group.set_members", "id": "texts", "member_ids": ["posts", "users"] }),
        json!({ "op": "group.delete", "id": "people", "members": "keep_members" }),
        json!({ "op": "group.delete", "id": "people", "members": "delete_members" }),
        json!({ "op": "objects.recolor", "ids": ["users", "author", "texts"],
            "color": "#16a34a" }),
        json!({ "op": "objects.recolor", "ids": ["note"], "color": "blue" }),
        json!({ "op": "layout.move", "moves": [{ "id": "users", "x": 5, "y": 6 }] }),
        json!({ "op": "layout.bend", "id": "author", "bend": { "dx": 4, "dy": 5 } }),
        json!({ "op": "records.set", "table_id": "posts", "records": null }),
        json!({ "op": "records.update_cells", "table_id": "posts",
            "cells": [{ "row": 1, "column_id": "posts-user", "value": 7 }] }),
    ]
}

// AC: RT-05.7
#[test]
fn every_kind_of_change_is_taken_back() {
    let before = diagram();
    for operation in operations_of_every_kind() {
        let mut document = before.clone();
        let changes = run(&mut document, json!([operation]));
        assert!(document != before, "{operation} changes the diagram");
        undo_all(changes, &mut document);
        assert!(document == before, "{operation} is taken back");
    }
}

#[test]
fn a_change_finds_its_object_after_the_lists_moved() {
    let mut document = diagram();
    let changes = run(
        &mut document,
        json!([
            { "op": "table.update", "id": "posts", "set": { "color": "#16a34a" } },
            { "op": "column.update", "id": "posts-user", "set": { "comment": "The author" } },
            { "op": "check.update", "id": "column-check", "set": { "expression": "true" } },
            { "op": "records.update_cells", "table_id": "posts",
              "cells": [{ "row": 0, "column_id": "posts-user", "value": 7 }] },
        ]),
    );
    // Somebody else puts the table and its column elsewhere.
    document.schema.tables.reverse();
    document.schema.tables[0].columns.reverse();
    undo_all(changes, &mut document);
    let mut expected = diagram();
    expected.schema.tables.reverse();
    expected.schema.tables[0].columns.reverse();
    assert_eq!(document, expected);
}

#[test]
fn a_change_whose_object_is_gone_takes_nothing_back() {
    let mut document = diagram();
    let changes = run(
        &mut document,
        json!([
            { "op": "table.update", "id": "posts", "set": { "color": "#16a34a" } },
            { "op": "column.update", "id": "posts-user", "set": { "comment": "The author" } },
            { "op": "check.delete", "id": "column-check" },
        ]),
    );
    run(
        &mut document,
        json!([{ "op": "table.delete", "id": "posts" }]),
    );
    let without_posts = document.clone();
    undo_all(changes, &mut document);
    assert_eq!(document, without_posts);
}

#[test]
fn a_change_of_a_table_keeps_no_copy_of_its_parts() {
    let mut document = diagram();
    let changes = run(
        &mut document,
        json!([{ "op": "table.update", "id": "posts", "set": { "name": "texts" } }]),
    );
    let [Change::Object(change)] = &changes[..] else {
        panic!("one change of a table: {changes:?}");
    };
    let table = |object: &Option<DocumentObject>| match object {
        Some(DocumentObject::Table(table)) => table.clone(),
        other => panic!("a table: {other:?}"),
    };
    let (before, after) = (table(&change.before), table(&change.after));
    assert_eq!([&*before.name, &*after.name], ["posts", "texts"]);
    for table in [before, after] {
        assert!(table.columns.is_empty() && table.indexes.is_empty());
        assert!(table.checks.is_empty() && table.records.is_none());
    }
}
