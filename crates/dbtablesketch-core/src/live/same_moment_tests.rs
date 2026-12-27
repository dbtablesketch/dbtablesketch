//! What a batch wrote, whose value it took the place of and who is the reason of a refusal, for the
//! rows of D26's table of conflicts.

use std::collections::HashSet;

use serde_json::{Value, json};

use super::{
    EarlierBatch, LiveBatch, LiveDocument, NameChange, WrittenCell, WrittenField, WrittenFields,
    WrittenName, find_reason, find_replaced,
};
use crate::editing::changes_tests::diagram;
use crate::file_format::write_document;
use crate::protocol::CoreFailure;

/// A document and the batches it had, each by a person.
struct Order {
    document: LiveDocument,
    batches: Vec<EarlierBatch>,
}

impl Order {
    fn new() -> Self {
        Self {
            document: LiveDocument::new(diagram(), 0),
            batches: Vec::new(),
        }
    }

    fn try_run(&mut self, operations: Value) -> Result<WrittenFields, CoreFailure> {
        let batch = LiveBatch {
            operations: &operations,
            created_ids: &[],
            updated_at: "2026-12-27T10:00:00.000Z",
            code_changes: None,
        };
        let run = self.document.run(batch, &mut || unreachable!())?;
        Ok(run.written)
    }

    /// Runs a batch of `user_id` made after `base_revision` and gives what it replaced.
    fn replaced_by(&mut self, user_id: &str, base_revision: u64, operations: Value) -> Value {
        let written = self.try_run(operations).expect("the batch runs");
        let replaced = find_replaced(&written, user_id, base_revision, &self.batches);
        self.batches.push(EarlierBatch {
            revision: self.document.revision(),
            user_id: Some(user_id.to_string()),
            written,
        });
        json!(replaced)
    }

    /// Runs a batch of `user_id` that fails, and gives whose change is the reason.
    fn reason_for(
        &mut self,
        user_id: &str,
        base_revision: u64,
        operations: Value,
    ) -> Option<String> {
        let failure = self.try_run(operations).expect_err("the batch fails");
        find_reason(&failure, user_id, base_revision, &self.batches)
            .and_then(|batch| batch.user_id.clone())
    }
}

fn update(kind: &str, id: &str, set: Value) -> Value {
    json!([{ "op": format!("{kind}.update"), "id": id, "set": set }])
}

fn written_names(operations: Value) -> Vec<(String, String)> {
    let written = Order::new().try_run(operations).expect("the batch runs");
    let fields = written.fields.into_iter();
    fields.map(|field| (field.id, field.field)).collect()
}

fn named(names: &[(&str, &str)]) -> Vec<(String, String)> {
    let names = names.iter();
    names
        .map(|(id, field)| (id.to_string(), field.to_string()))
        .collect()
}

#[test]
fn a_batch_writes_each_field_it_gives_another_value() {
    let same_name = update(
        "table",
        "users",
        json!({ "name": "users", "comment": "People" }),
    );
    assert_eq!(written_names(same_name), named(&[("users", "comment")]));
    let settings = json!([{ "op": "settings.update", "set": { "comments_collapsed": true } }]);
    let collapsed = named(&[("diagram", "settings.comments_collapsed")]);
    assert_eq!(written_names(settings), collapsed);
    let moved = json!([{ "op": "column.move", "id": "posts-user", "index": 0 }]);
    assert_eq!(written_names(moved), named(&[("posts-user", "position")]));
    let twice = json!([
        { "op": "table.update", "id": "users", "set": { "name": "a" } },
        { "op": "table.update", "id": "users", "set": { "name": "b" } },
    ]);
    assert_eq!(written_names(twice), named(&[("users", "name")]));
}

#[test]
fn objects_that_come_or_go_are_named_with_their_parts() {
    let added = json!([
        { "op": "table.add", "table": { "id": "tags", "name": "tags",
            "columns": [{ "id": "tags-id", "name": "id" }] } },
        { "op": "column.update", "id": "tags-id", "set": { "name": "key" } },
    ]);
    let written = Order::new().try_run(added).expect("a table");
    assert_eq!(written.came, ["tags", "tags-id"].map(str::to_string).into());
    assert!(
        written.fields.is_empty(),
        "a new object has no other values"
    );
    let deleted = json!([{ "op": "table.delete", "id": "posts" }]);
    let written = Order::new().try_run(deleted).expect("a delete");
    let parts = [
        "posts",
        "posts-id",
        "posts-user",
        "by-user",
        "by-id",
        "table-check",
        "column-check",
        "author",
    ];
    assert_eq!(written.went, parts.map(str::to_string).into());
}

// AC: RT-01.4
#[test]
fn the_last_of_two_values_set_at_the_same_moment_names_the_first() {
    let mut order = Order::new();
    let name = |name: &str| update("column", "posts-user", json!({ "name": name }));
    assert_eq!(order.replaced_by("omar", 0, name("author")), json!([]));
    let replaced = json!([{ "user_id": "omar", "id": "posts-user", "field": "name" }]);
    assert_eq!(order.replaced_by("ana", 0, name("writer")), replaced);
    // Lea had received both, and Omar only his own: he meets Lea's, who took the place of Ana's.
    assert_eq!(order.replaced_by("lea", 2, name("person")), json!([]));
    let replaced = json!([{ "user_id": "lea", "id": "posts-user", "field": "name" }]);
    assert_eq!(order.replaced_by("omar", 1, name("human")), replaced);
    // One's own value is nobody else's.
    assert_eq!(order.replaced_by("omar", 0, name("owner")), json!([]));
}

// AC: RT-01.4
#[test]
fn other_fields_other_settings_other_cells_and_layout_replace_nothing() {
    let mut order = Order::new();
    let setting = |set: Value| json!([{ "op": "settings.update", "set": set }]);
    let cell = |column_id: &str, value: u32| {
        json!([{ "op": "records.update_cells", "table_id": "posts",
            "cells": [{ "row": 1, "column_id": column_id, "value": value }] }])
    };
    let layout =
        |x: u32| json!([{ "op": "layout.move", "moves": [{ "id": "users", "x": x, "y": 6 }] }]);
    let batches = [
        update("column", "posts-user", json!({ "name": "author" })),
        update("column", "posts-user", json!({ "comment": "Who wrote it" })),
        setting(json!({ "comments_collapsed": true })),
        setting(json!({ "relationship_style": "labels" })),
        setting(json!({ "relationship_style": "crows_foot" })),
        cell("posts-id", 8),
        cell("posts-user", 9),
        layout(5),
        layout(50),
    ];
    for (number, operations) in batches.into_iter().enumerate() {
        // Two people in turns, and the two styles come from the same one.
        let user_id = if [1, 3, 4, 6, 8].contains(&number) {
            "omar"
        } else {
            "ana"
        };
        assert_eq!(
            order.replaced_by(user_id, 0, operations),
            json!([]),
            "batch {number}"
        );
    }
    let replaced = json!([{ "user_id": "omar", "id": "posts", "field": "cell", "row": 1,
        "column_id": "posts-user" }]);
    assert_eq!(
        order.replaced_by("ana", 0, cell("posts-user", 10)),
        replaced
    );
}

// AC: RT-01.5
#[test]
fn a_delete_names_what_others_did_to_the_object_at_the_same_moment() {
    let mut order = Order::new();
    order.replaced_by(
        "omar",
        0,
        update("column", "posts-id", json!({ "name": "key" })),
    );
    let added = json!([{ "op": "column.add", "table_id": "posts",
        "column": { "id": "title", "name": "title" } }]);
    order.replaced_by("lea", 0, added);
    let moved = json!([{ "op": "layout.move", "moves": [{ "id": "posts", "x": 1, "y": 1 }] }]);
    order.replaced_by("lea", 0, moved);
    let deleted = json!([{ "op": "table.delete", "id": "posts" }]);
    let replaced = json!([
        { "user_id": "lea", "id": "title", "field": null },
        { "user_id": "omar", "id": "posts-id", "field": "name" },
    ]);
    assert_eq!(order.replaced_by("ana", 0, deleted), replaced);
}

#[test]
fn deleting_a_column_replaces_only_the_cells_in_it() {
    let cell = |column_id: &str| {
        json!([{ "op": "records.update_cells", "table_id": "posts",
            "cells": [{ "row": 0, "column_id": column_id, "value": 70 }] }])
    };
    let mut order = Order::new();
    order.replaced_by("omar", 0, cell("posts-id"));
    order.replaced_by("omar", 0, cell("posts-user"));
    let deleted = json!([{ "op": "column.delete", "id": "posts-user" }]);
    let replaced = json!([{ "user_id": "omar", "id": "posts", "field": "cell", "row": 0,
        "column_id": "posts-user" }]);
    assert_eq!(order.replaced_by("ana", 0, deleted), replaced);
}

#[test]
fn another_document_replaces_everything_and_settles_what_was_before_it() {
    let mut order = Order::new();
    order.replaced_by(
        "omar",
        0,
        update("table", "users", json!({ "comment": "People" })),
    );
    let restore = json!([{ "op": "document.replace", "json": write_document(&diagram()) }]);
    let replaced = json!([{ "user_id": "omar", "id": "users", "field": "comment" }]);
    assert_eq!(order.replaced_by("ana", 0, restore), replaced);
    let later = update("table", "users", json!({ "comment": "Everybody" }));
    assert_eq!(order.replaced_by("lea", 0, later), json!([]));
}

// AC: RT-01.5
#[test]
fn a_change_of_a_deleted_object_names_who_deleted_it() {
    let mut order = Order::new();
    let rename = || update("column", "posts-id", json!({ "name": "key" }));
    order.replaced_by(
        "lea",
        0,
        update("table", "users", json!({ "name": "people" })),
    );
    order.replaced_by("omar", 0, json!([{ "op": "table.delete", "id": "posts" }]));
    let reason = order.reason_for("ana", 0, rename());
    assert_eq!(reason.as_deref(), Some("omar"));
    assert_eq!(
        order.reason_for("omar", 0, rename()),
        None,
        "one's own delete"
    );
    assert_eq!(
        order.reason_for("ana", 2, rename()),
        None,
        "a delete that was known"
    );
}

// AC: RT-01.6
#[test]
fn a_change_that_breaks_a_rule_names_whose_change_it_met() {
    let mut order = Order::new();
    let key = |id: &str| update("column", id, json!({ "primary_key": true }));
    order.replaced_by("omar", 0, key("posts-id"));
    let rename = update("column", "posts-id", json!({ "name": "key" }));
    order.replaced_by("ana", 0, rename);
    let reason = order.reason_for("ana", 0, key("posts-user"));
    assert_eq!(reason.as_deref(), Some("omar"));

    let mut order = Order::new();
    let mood = json!({ "type": { "enum_id": "mood", "array_dims": 0 } });
    order.replaced_by("omar", 0, update("column", "posts-user", mood));
    let deleted = json!([{ "op": "enum.delete", "id": "mood" }]);
    let reason = order.reason_for("ana", 0, deleted);
    assert_eq!(reason.as_deref(), Some("omar"));
}

#[test]
fn what_the_core_changes_by_itself_replaces_nobodys_value() {
    let mut order = Order::new();
    let expression = json!({ "expression": "user_id > 5" });
    order.replaced_by("omar", 0, update("check", "table-check", expression));
    let parts = json!([{ "column_id": "posts-user", "order": "desc" },
        { "column_id": "posts-id", "order": "asc" }]);
    order.replaced_by(
        "omar",
        0,
        update("index", "by-user", json!({ "parts": parts })),
    );
    // The check follows the new name, and the index loses the column.
    let rename = update("column", "posts-user", json!({ "name": "author_id" }));
    assert_eq!(order.replaced_by("ana", 0, rename), json!([]));
    let deleted = json!([{ "op": "column.delete", "id": "posts-id" }]);
    assert_eq!(order.replaced_by("ana", 0, deleted), json!([]));
}

#[test]
fn deleting_a_group_replaces_the_membership_somebody_gave_at_the_same_moment() {
    let mut order = Order::new();
    let joined = json!([{ "op": "group.set_members", "id": "texts", "member_ids": ["posts"] }]);
    order.replaced_by("omar", 0, joined);
    let deleted = json!([{ "op": "group.delete", "id": "texts", "members": "keep_members" }]);
    let replaced = json!([{ "user_id": "omar", "id": "posts", "field": "group_id" }]);
    assert_eq!(order.replaced_by("ana", 0, deleted), replaced);
}

#[test]
fn written_fields_are_stored_as_json_that_a_later_version_may_add_to() {
    let written = WrittenFields {
        fields: vec![
            WrittenField {
                id: "users".to_string(),
                field: "name".to_string(),
                cell: None,
                is_derived: true,
            },
            WrittenField {
                id: "users".to_string(),
                field: "cell".to_string(),
                cell: Some(WrittenCell {
                    row: 2,
                    column_id: "users-id".to_string(),
                }),
                is_derived: false,
            },
        ],
        came: HashSet::from(["posts".to_string()]),
        went: HashSet::from(["notes".to_string()]),
        names: vec![WrittenName {
            id: "notes".to_string(),
            kind: "table".to_string(),
            name: "notes".to_string(),
            table: None,
            change: NameChange::Deleted,
        }],
        is_whole_document: true,
    };
    let stored = json!(written);
    assert_eq!(
        stored,
        json!({
            "fields": [
                { "id": "users", "field": "name", "is_derived": true },
                { "id": "users", "field": "cell",
                  "cell": { "row": 2, "column_id": "users-id" } },
            ],
            "came": ["posts"],
            "went": ["notes"],
            "names": [{ "id": "notes", "kind": "table", "name": "notes", "change": "deleted" }],
            "is_whole_document": true,
        })
    );
    let read: WrittenFields = serde_json::from_value(stored).expect("the fields are read");
    assert_eq!(read, written);

    assert_eq!(json!(WrittenFields::default()), json!({}));
    let later = json!({ "moved": ["users"], "came": ["posts"],
        "fields": [{ "id": "users", "field": "name", "reason": "a later field" }] });
    let read: WrittenFields = serde_json::from_value(later).expect("the fields are read");
    assert_eq!(read.fields.len(), 1);
    assert!(read.came.contains("posts"));
}

#[test]
fn a_batch_tells_the_names_that_came_went_and_changed() {
    let operations = json!([
        { "op": "table.update", "id": "users", "set": { "name": "people", "comment": "All" } },
        { "op": "column.update", "id": "users-id", "set": { "name": "key" } },
        { "op": "column.update", "id": "posts-id", "set": { "comment": "The key" } },
        { "op": "table.add", "table": { "id": "tags", "name": "tags",
            "columns": [{ "id": "tags-id", "name": "id" }] } },
        { "op": "group.delete", "id": "texts", "members": "keep_members" },
    ]);
    let written = Order::new().try_run(operations).expect("the batch runs");
    let told: Vec<(&str, &str, Option<&str>, NameChange)> = (written.names.iter())
        .map(|one| (&*one.kind, &*one.name, one.table.as_deref(), one.change))
        .collect();
    let group = diagram().schema.groups[0].name.clone();
    assert_eq!(
        told,
        [
            ("table", "users", None, NameChange::Renamed),
            ("table", "people", None, NameChange::Renamed),
            ("column", "id", Some("people"), NameChange::Renamed),
            ("column", "key", Some("people"), NameChange::Renamed),
            ("table", "tags", None, NameChange::Added),
            ("group", &*group, None, NameChange::Deleted),
        ]
    );
}
