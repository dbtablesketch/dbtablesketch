//! What both people are told when their changes meet (RT-01.4 to RT-01.6): names in the place of ids,
//! and both values.

use serde_json::{Value, json};

use super::live_session_tests::Room;

fn update(kind: &str, id: &str, set: Value) -> Value {
    json!([{ "op": format!("{kind}.update"), "id": id, "set": set }])
}

fn varchar(length: u32) -> Value {
    json!({ "name": "varchar", "params": [length], "array_dims": 0 })
}

/// What both are told once Sara's change, the last, took the place of Omar's. It is the same.
fn told_of(omars: Value, saras: Value) -> Vec<Value> {
    let mut room = Room::new();
    room.omar.step(omars);
    room.sara.step(saras);
    let outcome = room.settle();
    assert!(outcome.saras_gone.is_empty() && outcome.omars_gone.is_empty());
    assert_eq!(room.omar.told, room.sara.told);
    room.sara.told
}

/// What Sara is told of her change, which is not applied after Omar's.
fn gone_after(omars: Value, saras: Value) -> Value {
    let mut room = Room::new();
    room.omar.step(omars);
    room.sara.step(saras);
    let mut gone = room.settle().saras_gone;
    assert_eq!(gone.len(), 1);
    gone.remove(0)
}

// AC: RT-01.4
#[test]
fn both_are_told_the_two_values_of_a_field() {
    let set_type =
        |column_type: Value| update("column", "posts-user", json!({ "type": column_type }));
    let mood = json!({ "enum_id": "mood", "array_dims": 0 });
    let told = told_of(set_type(varchar(20)), set_type(mood.clone()));
    let expected = json!({
        "user_id": "omar", "field": "type",
        "object": { "kind": "column", "name": "user_id", "table": "posts" },
        "before": json!({ "name": "varchar", "params": [20.0], "array_dims": 0 }),
        "after": mood, "names": { "mood": "mood" },
    });
    assert_eq!(told, [expected]);
}

// AC: RT-01.4
#[test]
fn the_values_of_the_diagram_its_settings_and_sample_data_are_told() {
    let rename = |name: &str| json!([{ "op": "diagram.update", "set": { "name": name } }]);
    let [told] = &told_of(rename("Shop"), rename("Store"))[..] else {
        panic!("one value");
    };
    assert_eq!(told["object"]["kind"], "diagram");
    assert_eq!(
        (&told["before"], &told["after"]),
        (&json!("Shop"), &json!("Store"))
    );

    let seconds =
        |seconds: u32| json!([{ "op": "settings.update", "set": { "autosave_seconds": seconds } }]);
    let [told] = &told_of(seconds(30), seconds(60))[..] else {
        panic!("one value");
    };
    assert_eq!(told["field"], "settings.autosave_seconds");
    assert_eq!(
        (&told["before"], &told["after"]),
        (&json!(30.0), &json!(60.0))
    );

    let cell = |value: &str| {
        json!([{ "op": "records.update_cells", "table_id": "posts",
            "cells": [{ "row": 1, "column_id": "posts-user", "value": value }] }])
    };
    let [told] = &told_of(cell("a"), cell("b"))[..] else {
        panic!("one value");
    };
    assert_eq!(
        (&told["column"], &told["row"]),
        (&json!("user_id"), &json!(1))
    );
    assert_eq!(
        (&told["before"], &told["after"]),
        (&json!("a"), &json!("b"))
    );
}

// AC: RT-01.5
#[test]
fn a_change_that_a_delete_took_along_is_told_with_what_was_deleted() {
    let told = told_of(
        update("column", "users-id", json!({ "comment": "The key" })),
        json!([{ "op": "table.delete", "id": "users" }]),
    );
    let [told] = &told[..] else {
        panic!("one value: {told:?}");
    };
    assert_eq!(
        told["object"],
        json!({ "kind": "column", "name": "id", "table": "users" })
    );
    assert_eq!(told["deleted"], json!({ "kind": "table", "name": "users" }));
    assert_eq!(
        (&told["before"], &told["after"]),
        (&json!("The key"), &Value::Null)
    );

    let added = json!([{ "op": "column.add", "table_id": "users", "index": 0,
        "column": { "id": "email", "name": "email" } }]);
    let told = told_of(added, json!([{ "op": "table.delete", "id": "users" }]));
    let of_column = told.iter().find(|told| told["object"]["name"] == "email");
    let of_column = of_column.expect("the added column");
    assert_eq!(of_column["field"], Value::Null);
    assert_eq!(of_column["deleted"]["name"], "users");
}

// AC: RT-01.5
#[test]
fn a_change_that_is_not_applied_names_what_was_deleted() {
    let delete_users = json!([{ "op": "table.delete", "id": "users" }]);
    let comment = update("column", "users-id", json!({ "comment": "The key" }));
    let gone = gone_after(delete_users.clone(), comment);
    assert_eq!(gone["deleted"], json!({ "kind": "table", "name": "users" }));
    assert_eq!(gone["written_text"], "The key");

    let bend =
        json!([{ "op": "relationship.update", "id": "author", "set": { "on_delete": "cascade" } }]);
    let gone = gone_after(delete_users, bend);
    let name = "posts.user_id to users.id";
    assert_eq!(
        gone["deleted"],
        json!({ "kind": "relationship", "name": name })
    );
    assert_eq!(gone["written_text"], Value::Null);
}

// AC: RT-01.6
#[test]
fn the_reason_of_a_refused_change_has_names_and_no_ids() {
    let mood = json!({ "type": { "enum_id": "mood", "array_dims": 0 } });
    let mut room = Room::new();
    // Nothing uses it any more, so that Omar's use of it is what keeps it.
    room.omar.step(json!([
        { "op": "enum.add", "enum": { "id": "state-id", "name": "state", "schema_id": "sales" } },
    ]));
    room.settle();
    let state = json!({ "type": { "enum_id": "state-id", "array_dims": 0 } });
    room.omar.step(update("column", "posts-user", state));
    room.sara
        .step(json!([{ "op": "enum.delete", "id": "state-id" }]));
    let gone = room.settle().saras_gone.remove(0);
    assert_eq!(gone["code"], "conflict");
    assert_eq!(gone["message"], "Enum state is still used by 1 columns");
    assert_eq!(gone["details"]["user_id"], "omar");

    let plain = json!({ "type": varchar(9), "default": null });
    let deleted = json!([
        { "op": "column.update", "id": "users-mood", "set": plain },
        { "op": "enum.delete", "id": "mood" },
    ]);
    let gone = gone_after(deleted, update("column", "posts-user", mood));
    assert_eq!(gone["deleted"], json!({ "kind": "enum", "name": "mood" }));
}

// AC: RT-05.5
#[test]
fn an_undo_that_meets_a_change_is_told_as_an_undo() {
    let mut room = Room::new();
    room.sara
        .step(json!([{ "op": "dialect.change", "dialect": "mysql" }]));
    room.settle();
    room.omar
        .step(json!([{ "op": "dialect.change", "dialect": "sqlite" }]));
    room.sara.send("undo", json!({})).expect("an undo");
    let gone = room.settle().saras_gone.remove(0);
    assert_eq!(
        (&gone["turned"], &gone["code"]),
        (&json!("undo"), &json!("conflict"))
    );
    assert_eq!(gone["details"]["user_id"], "omar");
}

// AC: RT-05.5
#[test]
fn whoever_a_whole_document_took_the_change_of_is_told_so() {
    let mut room = Room::new();
    let restored = room.omar.document_json();
    room.omar
        .step(update("column", "users-id", json!({ "name": "key" })));
    room.sara
        .step(json!([{ "op": "document.replace", "json": restored }]));
    room.settle();
    assert_eq!(room.omar.told, room.sara.told);
    let [told] = &room.omar.told[..] else {
        panic!("one value: {:?}", room.omar.told);
    };
    assert_eq!(
        told["deleted"],
        json!({ "kind": "diagram", "name": "Blog" })
    );
    assert_eq!(told["before"], "key");
}
