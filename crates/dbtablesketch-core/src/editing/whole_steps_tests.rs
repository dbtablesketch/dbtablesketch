//! Steps that change the whole diagram go back whole or not at all (RT-05.5), and a redo makes again
//! what its undo took back and nothing else (RT-05.6).

use serde_json::{Value, json};

use super::changes::{Change, DiagramChange, DiagramValue};
use super::changes_tests::{diagram, run};
use super::own_undo_tests::SharedDiagram;
use crate::file_format::write_document;
use crate::model::{Diagram, Dialect};

/// The operations of Restore version, with a version that has one table and other names.
fn restore_older_version() -> Value {
    let mut version = diagram();
    run(
        &mut version,
        json!([
            { "op": "table.delete", "id": "posts" },
            { "op": "table.update", "id": "users", "set": { "name": "people" } },
        ]),
    );
    json!([{ "op": "document.replace", "json": write_document(&version) }])
}

fn with_operations(operations: Value) -> Diagram {
    let mut document = diagram();
    run(&mut document, operations);
    document
}

fn comment_users(comment: &str) -> Value {
    json!([{ "op": "table.update", "id": "users", "set": { "comment": comment } }])
}

// AC: RT-05.5
#[test]
fn a_restore_goes_back_while_nobody_changed_the_diagram_since() {
    let mut shared = SharedDiagram::new();
    shared.omar_applies(comment_users("People"));
    let before = shared.diagram();
    shared.apply(restore_older_version());
    let restored = shared.diagram();
    assert_eq!(restored.schema.tables.len(), 1);
    shared.undo();
    assert_eq!(shared.diagram(), before);
    shared.redo();
    assert_eq!(shared.diagram(), restored);
}

// AC: RT-05.5
#[test]
fn a_restore_stays_after_any_batch_of_somebody_else() {
    let mut shared = SharedDiagram::new();
    // Omar's own change came before the version, so it is not he who is in the way.
    shared.omar_applies(comment_users("People"));
    shared.apply(comment_users("Persons"));
    shared.apply(restore_older_version());
    shared
        .other_applies(
            "sara",
            json!([{ "op": "note.add", "note": { "id": "saras", "content": "Hello" } }]),
        )
        .expect("Sara's batch runs");
    let failure = shared.undo_nothing();
    assert_eq!(failure["code"], "conflict");
    assert_eq!(
        failure["details"],
        json!({ "id": "diagram", "user_id": "sara", "whole": "diagram" })
    );
}

// AC: RT-05.5
#[test]
fn a_restore_that_was_undone_is_not_made_again_over_somebody_elses_change() {
    let mut shared = SharedDiagram::new();
    shared.apply(restore_older_version());
    shared.undo();
    shared.omar_applies(comment_users("People"));
    let failure = shared.redo_nothing();
    assert_eq!(failure["details"]["user_id"], "omar");
    assert!(!shared.status().can_redo);
}

#[test]
fn a_restore_keeps_no_second_copy_of_the_document() {
    let mut document = diagram();
    let changes = run(&mut document, restore_older_version());
    let [
        Change::Diagram(DiagramChange {
            before: DiagramValue::Whole(Some(before)),
            after: DiagramValue::Whole(None),
        }),
    ] = &changes[..]
    else {
        panic!("one change with the document before it: {changes:?}");
    };
    assert_eq!(**before, diagram());
}

// AC: RT-05.5
#[test]
fn a_dialect_change_goes_back_whole_beside_changes_of_other_things() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "dialect.change", "dialect": "mysql" }]));
    assert_eq!(shared.diagram().dialect, Dialect::Mysql);
    shared.omar_applies(comment_users("People"));
    shared.undo();
    assert_eq!(shared.diagram(), with_operations(comment_users("People")));
}

// AC: RT-05.5
#[test]
fn a_dialect_change_stays_whole_once_somebody_changed_a_type_it_set() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "dialect.change", "dialect": "mysql" }]));
    let text = json!({ "name": "text", "params": [], "array_dims": 0 });
    shared.omar_applies(json!([
        { "op": "column.update", "id": "users-mood", "set": { "type": text } },
    ]));
    let failure = shared.undo_nothing();
    assert_eq!(failure["code"], "conflict");
    assert_eq!(
        failure["details"],
        json!({ "id": "users-mood", "user_id": "omar", "whole": "step" })
    );
    assert_eq!(shared.diagram().dialect, Dialect::Mysql);
}

#[cfg(feature = "import")]
const TWO_TABLES: &str = "CREATE TABLE tags (id integer PRIMARY KEY);
CREATE TABLE places (id integer PRIMARY KEY);";

// AC: RT-05.5
#[cfg(feature = "import")]
#[test]
fn an_import_goes_back_whole_and_comes_again_with_its_ids() {
    let mut shared = SharedDiagram::new();
    shared.import(TWO_TABLES);
    let imported = shared.diagram();
    assert_eq!(imported.schema.tables.len(), 4);
    shared.undo();
    assert_eq!(shared.diagram(), diagram());
    shared.redo();
    assert_eq!(shared.diagram(), imported);
    shared.omar_applies(comment_users("People"));
    shared.undo();
    assert_eq!(shared.diagram(), with_operations(comment_users("People")));
}

// AC: RT-05.5
#[cfg(feature = "import")]
#[test]
fn an_import_stays_whole_once_somebody_changed_one_of_its_tables() {
    let mut shared = SharedDiagram::new();
    shared.import(TWO_TABLES);
    let tags = shared.diagram().schema.tables[2].id.clone();
    shared.omar_applies(json!([
        { "op": "table.update", "id": tags, "set": { "comment": "Topics" } },
    ]));
    let failure = shared.undo_nothing();
    assert_eq!(failure["code"], "conflict");
    assert_eq!(failure["details"]["user_id"], "omar");
    assert_eq!(failure["details"]["whole"], "step");
    assert_eq!(shared.diagram().schema.tables.len(), 4);
}

// AC: RT-05.6
#[test]
fn a_redo_makes_again_only_what_its_undo_took_back() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "table.update", "id": "posts", "set": { "name": "texts", "comment": "Mine" } },
    ]));
    let omars = json!([{ "op": "table.update", "id": "posts", "set": { "name": "articles" } }]);
    shared.omar_applies(omars);
    let both = shared.diagram();
    shared.undo();
    assert_eq!(shared.table("posts").comment, "");
    shared.redo();
    assert_eq!(shared.diagram(), both);
    shared.undo();
    let posts = shared.table("posts");
    assert_eq!([&*posts.name, &*posts.comment], ["articles", ""]);
}

// AC: RT-05.6
#[test]
fn a_redo_leaves_what_somebody_set_after_the_undo() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "table.update", "id": "posts", "set": { "name": "texts", "comment": "Mine" } },
    ]));
    shared.undo();
    shared.omar_applies(json!([
        { "op": "table.update", "id": "posts", "set": { "name": "articles" } },
    ]));
    shared.redo();
    let posts = shared.table("posts");
    assert_eq!([&*posts.name, &*posts.comment], ["articles", "Mine"]);
}

// AC: RT-05.6
#[test]
fn a_redo_deletes_no_table_that_somebody_changed_after_the_undo() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "table.delete", "id": "users" }]));
    shared.undo();
    shared.omar_applies(comment_users("People"));
    let failure = shared.redo_nothing();
    assert_eq!(
        failure["details"],
        json!({ "id": "users", "kind": "table", "user_id": "omar" })
    );
    assert_eq!(shared.diagram(), with_operations(comment_users("People")));
}

#[test]
fn a_redo_says_which_relationship_does_not_come_again() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "table.update", "id": "posts", "set": { "comment": "Mine" } },
        { "op": "relationship.add", "relationship": {
            "id": "mood-of", "name": "mood_of", "kind": "many_to_one",
            "from": { "table_id": "posts", "column_ids": ["posts-id"] },
            "to": { "table_id": "users", "column_ids": ["users-mood"] },
        } },
    ]));
    shared.undo();
    shared.omar_applies(json!([{ "op": "table.delete", "id": "users" }]));
    let result = shared.redo();
    assert_eq!(
        result["not_restored"],
        json!([{ "id": "mood-of", "name": "mood_of" }])
    );
    assert_eq!(shared.table("posts").comment, "Mine");
}
