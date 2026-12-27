//! Undoing an object that was added or deleted after somebody else changed the document (RT-05.3,
//! RT-05.4). Every undo here leaves a document that reads back and fits together
//! (`SharedDiagram::undo`).

use serde_json::{Value, json};

use super::changes_tests::{diagram, run};
use super::own_undo_tests::{SharedDiagram, require_sound};
use super::run_operations;
use crate::file_format::write_document;
use crate::model::{ColumnType, Diagram};
use crate::protocol::ErrorCode;
use crate::validation::validate_document;

/// A new table with one column.
fn table_add(id: &str, name: &str) -> Value {
    json!({ "op": "table.add", "table": { "id": id, "name": name, "color": "#16a34a",
        "columns": [{ "id": format!("{id}-id"), "name": "id" }] } })
}

/// A relationship from the user of a post to a column.
fn relationship_add(id: &str, table_id: &str, column_id: &str) -> Value {
    json!({ "op": "relationship.add", "relationship": {
        "id": id, "kind": "many_to_one",
        "from": { "table_id": "posts", "column_ids": ["posts-user"] },
        "to": { "table_id": table_id, "column_ids": [column_id] },
    } })
}

/// Omar puts the diagram back as it was at first, with every object.
fn restore_first_version() -> Value {
    json!([{ "op": "document.replace", "json": write_document(&diagram()) }])
}

/// Each of Omar's changes, made alone, keeps the object that `mine` added.
fn assert_stays(mine: &Value, kind: &str, id: &str, omars: Vec<Value>) {
    for omars in omars {
        let mut shared = SharedDiagram::new();
        shared.apply(json!([mine]));
        shared.omar_applies(json!([omars]));
        let failure = shared.undo_nothing();
        assert_eq!(failure["code"], "conflict", "{omars}");
        assert_eq!(
            failure["details"],
            json!({ "id": id, "kind": kind, "user_id": "omar" }),
            "{omars}"
        );
        require_sound(&shared.diagram());
    }
}

// AC: RT-05.3
#[test]
fn an_added_table_stays_once_somebody_changed_it_or_added_to_it() {
    assert_stays(
        &table_add("tags", "tags"),
        "table",
        "tags",
        vec![
            json!({ "op": "table.update", "id": "tags", "set": { "comment": "Topics" } }),
            json!({ "op": "column.add", "table_id": "tags",
                "column": { "id": "tags-name", "name": "name" } }),
            json!({ "op": "column.update", "id": "tags-id", "set": { "comment": "Key" } }),
            relationship_add("tagged", "tags", "tags-id"),
        ],
    );
}

// AC: RT-05.3
#[test]
fn an_added_column_stays_once_somebody_changed_it_or_uses_it() {
    assert_stays(
        &json!({ "op": "column.add", "table_id": "users",
            "column": { "id": "email", "name": "email" } }),
        "column",
        "email",
        vec![
            json!({ "op": "column.update", "id": "email", "set": { "comment": "Work" } }),
            json!({ "op": "check.add", "parent_id": "email",
                "check": { "id": "omars", "name": null, "expression": "email <> ''" } }),
            json!({ "op": "index.add", "table_id": "users", "index": {
                "id": "by-email", "name": null, "kind": "index", "method": null, "comment": "",
                "parts": [{ "column_id": "email", "order": "asc" }] } }),
            relationship_add("contact", "users", "email"),
            json!({ "op": "records.set", "table_id": "users",
                "records": { "columns": ["email"], "rows": [["a@example.com"]] } }),
        ],
    );
}

// AC: RT-05.3
#[test]
fn an_added_group_stays_with_its_members_once_somebody_changed_it_or_joined_it() {
    let mine = json!({ "op": "group.add", "group": { "id": "mine", "name": "Mine" },
        "member_ids": ["posts"] });
    assert_stays(
        &mine,
        "group",
        "mine",
        vec![
            json!({ "op": "group.update", "id": "mine", "set": { "name": "Ours" } }),
            json!({ "op": "group.set_members", "id": "mine", "member_ids": ["posts", "note"] }),
        ],
    );
}

#[test]
fn an_added_object_that_nobody_changed_goes_with_the_place_somebody_gave_it() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([table_add("tags", "tags")]));
    shared.omar_applies(json!([
        { "op": "layout.move", "moves": [{ "id": "tags", "x": 700, "y": 80 }] },
        { "op": "table.update", "id": "users", "set": { "comment": "People" } },
    ]));
    shared.undo();
    let mut expected = diagram();
    expected.schema.tables[0].comment = "People".to_string();
    assert_eq!(shared.diagram(), expected);
}

#[test]
fn of_several_added_objects_only_the_changed_one_stays() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        table_add("tags", "tags"),
        table_add("labels", "labels"),
        { "op": "relationship.add", "relationship": {
            "id": "label", "kind": "many_to_one",
            "from": { "table_id": "tags", "column_ids": ["tags-id"] },
            "to": { "table_id": "labels", "column_ids": ["labels-id"] },
        } },
    ]));
    shared.omar_applies(json!([
        { "op": "table.update", "id": "tags", "set": { "comment": "Topics" } },
    ]));
    shared.undo();
    let after = shared.diagram();
    let ids: Vec<&str> = (after.schema.tables.iter())
        .map(|table| table.id.as_str())
        .collect();
    assert_eq!(ids, ["users", "posts", "tags"]);
    assert_eq!(after.schema.relationships.len(), 1, "the new line goes");
    assert!(after.layout.tables.contains_key("tags"), "it has its place");
    assert!(!after.layout.tables.contains_key("labels"));
}

#[test]
fn a_table_that_stays_keeps_the_line_that_came_with_it() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        table_add("tags", "tags"),
        relationship_add("tagged", "tags", "tags-id"),
    ]));
    shared.omar_applies(json!([
        { "op": "table.update", "id": "tags", "set": { "comment": "Topics" } },
    ]));
    let failure = shared.undo_nothing();
    assert_eq!(failure["details"]["kind"], "table");
}

// AC: RT-05.4
#[test]
fn a_deleted_table_comes_back_with_its_id_its_place_and_its_line() {
    let mut shared = SharedDiagram::new();
    let bend = json!([{ "op": "layout.bend", "id": "author", "bend": { "dx": 4, "dy": 5 } }]);
    let omars = json!([
        table_add("tags", "tags"),
        { "op": "table.update", "id": "posts", "set": { "comment": "Texts" } },
        { "op": "group.update", "id": "people", "set": { "name": "Persons" } },
    ]);
    shared.apply(bend.clone());
    shared.apply(json!([{ "op": "table.delete", "id": "users" }]));
    shared.omar_applies(omars.clone());
    let answer = shared.undo();
    assert_eq!(answer.get("not_restored"), None);
    let mut expected = diagram();
    run(&mut expected, bend);
    run(&mut expected, omars);
    assert_eq!(shared.diagram(), expected);
}

// AC: RT-05.4
#[test]
fn a_relationship_without_its_other_end_stays_away_and_is_named() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "relationship.update", "id": "author", "set": { "name": "written_by" } },
        { "op": "layout.bend", "id": "author", "bend": { "dx": 4, "dy": 5 } },
    ]));
    shared.apply(json!([{ "op": "table.delete", "id": "posts" }]));
    shared.omar_applies(json!([{ "op": "table.delete", "id": "users" }]));
    let answer = shared.undo();
    assert_eq!(
        answer["not_restored"],
        json!([{ "id": "author", "name": "written_by" }])
    );
    let after = shared.diagram();
    assert_eq!(after.schema.tables, [diagram().schema.tables[1].clone()]);
    assert!(after.schema.relationships.is_empty());
    assert!(after.layout.relationships.is_empty(), "no shape without it");
}

// AC: RT-05.4
#[test]
fn a_deleted_table_comes_back_beside_one_that_took_its_name() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "table.delete", "id": "users" }]));
    shared.omar_applies(json!([table_add("omars", "users")]));
    shared.undo();
    let issues = validate_document(&shared.diagram()).errors;
    let duplicate = issues
        .iter()
        .find(|issue| issue.code == "duplicate_table_name");
    let ids = &duplicate.expect("an issue about the name").object_ids;
    assert_eq!(ids[..], ["users", "omars"]);
}

// AC: RT-05.4
#[test]
fn a_deleted_table_does_not_come_back_twice() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "table.delete", "id": "posts" }]));
    shared.omar_applies(restore_first_version());
    let failure = shared.undo_nothing();
    assert_eq!(
        failure["details"],
        json!({ "id": "posts", "user_id": "omar" })
    );
    assert_eq!(shared.diagram(), diagram());
    require_sound(&shared.diagram());
}

// AC: RT-05.4
#[test]
fn a_deleted_column_does_not_come_back_twice() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "column.delete", "id": "posts-user" }]));
    shared.omar_applies(restore_first_version());
    let failure = shared.undo_nothing();
    assert_eq!(
        failure["details"],
        json!({ "id": "posts-user", "user_id": "omar" })
    );
    assert_eq!(shared.diagram(), diagram());
    require_sound(&shared.diagram());
}

#[test]
fn a_table_with_a_column_that_is_there_again_stays_away() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "table.delete", "id": "posts" }]));
    shared.omar_applies(json!([{ "op": "table.add", "table": {
        "id": "texts-table", "name": "texts",
        "columns": [{ "id": "posts-id", "name": "id" }],
    } }]));
    let failure = shared.undo_nothing();
    assert_eq!(failure["details"]["id"], "posts");
    require_sound(&shared.diagram());
}

#[test]
fn a_check_that_is_there_again_does_not_come_back_with_its_column() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "column.update", "id": "posts-user", "set": { "checks": [] } },
    ]));
    shared.omar_applies(json!([{ "op": "check.add", "parent_id": "posts",
        "check": { "id": "column-check", "name": null, "expression": "true" } }]));
    let failure = shared.undo_nothing();
    assert_eq!(
        failure["details"],
        json!({ "id": "column-check", "user_id": "omar" })
    );
    require_sound(&shared.diagram());
}

// AC: RT-05.4
#[test]
fn a_table_comes_back_without_the_group_and_the_schema_that_are_gone() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "table.update", "id": "users", "set": { "schema_id": "sales" } },
    ]));
    shared.apply(json!([{ "op": "table.delete", "id": "users" }]));
    shared.omar_applies(json!([
        { "op": "group.delete", "id": "people", "members": "keep_members" },
        { "op": "schema.delete", "id": "sales" },
    ]));
    shared.undo();
    let users = shared.table("users");
    assert_eq!((users.group_id, users.schema_id), (None, None));
}

#[test]
fn a_column_comes_back_with_the_type_of_a_new_one_when_its_enum_is_gone() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "column.delete", "id": "users-mood" }]));
    shared.omar_applies(json!([{ "op": "enum.delete", "id": "mood" }]));
    shared.undo();
    let mood = shared.column("users", "users-mood");
    let default_type = shared.diagram().settings.default_column_type;
    assert_eq!((mood.column_type, mood.default), (default_type, None));
}

#[test]
fn a_type_stays_when_the_enum_before_it_is_gone() {
    let mut shared = SharedDiagram::new();
    let text = json!({ "name": "text", "params": [], "array_dims": 0 });
    shared.apply(json!([
        { "op": "column.update", "id": "users-mood", "set": { "type": text, "comment": "Mine" } },
    ]));
    shared.omar_applies(json!([{ "op": "enum.delete", "id": "mood" }]));
    shared.undo();
    let mood = shared.column("users", "users-mood");
    assert_eq!(mood.comment, "");
    assert!(matches!(mood.column_type, ColumnType::Named { name, .. } if name == "text"));
}

#[test]
fn an_index_comes_back_with_the_columns_that_are_left_or_not_at_all() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "index.delete", "id": "by-id" }]));
    shared.apply(json!([{ "op": "index.delete", "id": "by-user" }]));
    shared.omar_applies(json!([{ "op": "column.delete", "id": "posts-id" }]));
    shared.undo();
    let indexes = shared.table("posts").indexes;
    assert_eq!(
        json!(indexes[0].parts),
        json!([{ "column_id": "posts-user", "order": "asc" }])
    );
    let failure = shared.undo_nothing();
    assert_eq!(failure["details"]["id"], "by-id");
}

#[test]
fn sample_data_comes_back_without_the_columns_that_are_gone() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "records.set", "table_id": "posts", "records": null }]));
    shared.omar_applies(json!([{ "op": "column.delete", "id": "posts-user" }]));
    shared.undo();
    let records = json!(shared.table("posts").records);
    assert_eq!(
        records,
        json!({ "columns": ["posts-id"], "rows": [[1.0], [3.0]] })
    );
}

#[test]
fn a_line_never_gets_a_bend_beside_the_shape_somebody_gave_it() {
    let mut shared = SharedDiagram::new();
    let bend = |bend: Value| json!([{ "op": "layout.bend", "id": "author", "bend": bend }]);
    shared.apply(bend(json!({ "dx": 4, "dy": 5 })));
    shared.apply(bend(Value::Null));
    shared.omar_applies(json!([{ "op": "layout.route", "id": "author", "route": {
        "from_side": "left", "to_side": "right", "vertical_xs": [10], "horizontal_ys": [] } }]));
    let failure = shared.undo_nothing();
    assert_eq!(failure["details"]["id"], "author");
    require_sound(&shared.diagram());
}

/// Runs `changes.revert` with changes that no editor sends.
fn revert(document: &mut Diagram, changes: Value) -> Result<(), ErrorCode> {
    let operation = json!({ "op": "changes.revert", "changes": changes, "mode": "fields" });
    run_operations(document, &[operation], &mut || unreachable!(), &[])
        .map(|_| ())
        .map_err(|failure| failure.code)
}

/// The change that deleted an object.
fn deleted(kind: &str, parent_id: Value, object: &Value) -> Value {
    json!({ "kind": kind, "id": object["id"], "parent_id": parent_id, "position": 90,
        "before": object, "after": null })
}

// AC: RT-05.4
#[test]
fn the_operation_brings_no_id_into_the_document_twice() {
    let before = diagram();
    let posts = json!(before.schema.tables[1]);
    let column = json!(before.schema.tables[1].columns[1]);
    let mut twice = posts.clone();
    twice["id"] = json!("twice");
    let mut new_column = column.clone();
    new_column["id"] = json!("new-column");
    new_column["checks"] = json!([]);
    twice["columns"] = json!([new_column, new_column]);
    for part in ["indexes", "checks"] {
        twice[part] = json!([]);
    }
    twice["records"] = Value::Null;
    for (kind, parent_id, object) in [
        ("table", Value::Null, posts),
        ("table", Value::Null, twice),
        ("column", json!("users"), column),
    ] {
        let mut document = before.clone();
        let outcome = revert(&mut document, json!([deleted(kind, parent_id, &object)]));
        assert_eq!(outcome, Err(ErrorCode::Conflict), "{object}");
        assert_eq!(document, before);
    }
}

#[test]
fn the_operation_refuses_an_object_that_breaks_a_rule() {
    let before = diagram();
    let with = |object: Value, field: &str, value: Value| {
        let mut object = object;
        object["id"] = json!("given");
        object[field] = value;
        object
    };
    let schema = &before.schema;
    let table = with(json!(schema.tables[0]), "columns", json!([]));
    let records = |columns: Value| json!({ "columns": columns, "rows": [[1, 2], [3]] });
    let field = |kind: &str, id: &str, field: &str, value: Value| json!({ "kind": kind, "id": id, "field": field, "before": value, "after": value });
    for change in [
        deleted(
            "table",
            Value::Null,
            &with(table.clone(), "color", json!("red")),
        ),
        deleted(
            "table",
            Value::Null,
            &with(table, "records", records(json!(["given", "other"]))),
        ),
        deleted(
            "index",
            json!("posts"),
            &with(json!(schema.tables[1].indexes[0]), "parts", json!([])),
        ),
        deleted(
            "relationship",
            Value::Null,
            &with(
                json!(schema.relationships[0]),
                "to",
                json!({ "table_id": "users", "column_ids": [] }),
            ),
        ),
        field(
            "table",
            "posts",
            "records",
            records(json!(["posts-id", "posts-id"])),
        ),
        field("diagram", "diagram", "name", json!("")),
        field(
            "diagram",
            "diagram",
            "settings",
            with_autosave(&before, json!(0)),
        ),
    ] {
        let mut document = before.clone();
        let outcome = revert(&mut document, json!([change]));
        assert_eq!(outcome, Err(ErrorCode::InvalidOp), "{change}");
        assert_eq!(document, before);
    }
}

fn with_autosave(document: &Diagram, seconds: Value) -> Value {
    let mut settings = json!(document.settings);
    settings["autosave_seconds"] = seconds;
    settings
}

#[test]
fn the_operation_puts_nothing_back_that_does_not_fit() {
    let before = diagram();
    let mut line = json!(before.schema.relationships[0]);
    line["id"] = json!("given");
    line["to"] = json!({ "table_id": "users", "column_ids": ["posts-id"] });
    let mut document = before.clone();
    let outcome = revert(
        &mut document,
        json!([deleted("relationship", Value::Null, &line)]),
    );
    assert_eq!(outcome, Err(ErrorCode::Conflict));
    assert_eq!(document, before);

    // A place of a table under the id of a note.
    let place = json!(before.layout.tables["users"]);
    let change = json!({ "kind": "table", "id": "note", "field": "layout",
        "before": place, "after": null });
    let outcome = revert(&mut document, json!([change]));
    assert_eq!(outcome, Err(ErrorCode::Conflict));
    assert_eq!(document, before);
}
