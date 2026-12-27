//! Undo after somebody else changed the document (RT-05). The tests play the other person: their
//! batches come in through `Core::apply_batch_of`, as they will from the server.

use std::collections::HashSet;

use serde_json::{Value, json};

use super::changes::undo_all;
use super::changes_tests::{diagram, operations_of_every_kind, run};
use super::revert_fit::visit_misfits;
use super::{run_operations, write_changes};
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::document_lookup::ids_in_table;
use crate::file_format::{read_document, write_document};
use crate::model::{Column, Diagram, Table};
#[cfg(feature = "import")]
use crate::protocol::Bytes;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::{HistoryStatus, OpenDocument};

/// A core with the diagram open, whose owner works in it while Omar does too.
pub(super) struct SharedDiagram {
    core: Core,
    environment: FixedEnvironment,
}

impl SharedDiagram {
    pub(super) fn new() -> Self {
        let mut core = Core::new("9.9.9");
        core.state_for_tests().replace_document(Some(OpenDocument {
            diagram: diagram(),
            is_read_only: false,
        }));
        core.state_for_tests().take_events();
        Self {
            core,
            environment: FixedEnvironment::new(),
        }
    }

    pub(super) fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        self.core.handle_message(&request, &mut self.environment)
    }

    /// One step of one's own.
    pub(super) fn apply(&mut self, operations: Value) {
        self.apply_merged(operations, None);
    }

    pub(super) fn apply_merged(&mut self, operations: Value, merge_key: Option<&str>) {
        let payload = json!({ "label": "Edit", "merge_key": merge_key, "ops": operations });
        let messages = self.send("apply", payload);
        let answer = messages.last().expect("an answer");
        assert_eq!(answer["ok"], true, "{answer}");
    }

    /// A batch of Omar's.
    pub(super) fn omar_applies(&mut self, operations: Value) -> Vec<Value> {
        self.other_applies("omar", operations)
            .expect("Omar's batch runs")
    }

    /// A batch of somebody else's, which can be refused.
    pub(super) fn other_applies(
        &mut self,
        user_id: &str,
        operations: Value,
    ) -> Result<Vec<Value>, CoreFailure> {
        let operations = operations.as_array().expect("a list of operations");
        self.core
            .apply_batch_of(user_id, operations, &[], &mut self.environment)
    }

    /// Imports the text as one step of one's own.
    #[cfg(feature = "import")]
    pub(super) fn import(&mut self, sql: &str) {
        let bytes = Bytes(sql.as_bytes().to_vec()).into_json();
        let mut messages = self.send("import.parse", json!({ "bytes": bytes, "format": "sql" }));
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        let parsed = messages.iter().find(|message| message["ok"] == true);
        let import_id = &parsed.expect("a parsed import")["result"]["import_id"];
        let payload = json!({ "import_id": import_id, "on_conflict": "keep_both" });
        let messages = self.send("import.apply", payload);
        let answer = messages.last().expect("an answer");
        assert_eq!(answer["ok"], true, "{answer}");
    }

    /// Undoes a step, which leaves a sound document, and gives the result.
    pub(super) fn undo(&mut self) -> Value {
        self.turn("undo")
    }

    /// Makes an undone step again, which leaves a sound document, and gives the result.
    pub(super) fn redo(&mut self) -> Value {
        self.turn("redo")
    }

    fn turn(&mut self, request_type: &str) -> Value {
        let messages = self.send(request_type, json!({}));
        let answer = messages.last().expect("an answer");
        assert_eq!(answer["ok"], true, "{answer}");
        require_sound(&self.diagram());
        answer["result"].clone()
    }

    /// An undo that finds nothing left of its step; gives the failure.
    pub(super) fn undo_nothing(&mut self) -> Value {
        self.turn_nothing("undo")
    }

    /// [`Self::undo_nothing`] for a redo.
    pub(super) fn redo_nothing(&mut self) -> Value {
        self.turn_nothing("redo")
    }

    fn turn_nothing(&mut self, request_type: &str) -> Value {
        let before = self.diagram();
        let revision = self.core.state_for_tests().revision;
        let messages = self.send(request_type, json!({}));
        assert_eq!(self.diagram(), before, "nothing changes");
        assert_eq!(self.core.state_for_tests().revision, revision);
        let events: Vec<&Value> = messages.iter().map(|message| &message["event"]).collect();
        assert_eq!(events, [&json!("history"), &Value::Null]);
        messages[1]["error"].clone()
    }

    pub(super) fn diagram(&mut self) -> Diagram {
        let open = self.core.state_for_tests().open.as_ref();
        let mut document = open.expect("a diagram").diagram.clone();
        document.meta = diagram().meta;
        document
    }

    /// What undo and redo would do now.
    pub(super) fn status(&mut self) -> HistoryStatus {
        self.core.state_for_tests().history.status()
    }

    /// The diagram but for the time of its last change.
    #[cfg(feature = "dbml-import")]
    pub(super) fn undated_diagram(&mut self) -> Diagram {
        let open = self.core.state_for_tests().open.as_ref();
        let mut document = open.expect("a diagram").diagram.clone();
        document.meta.updated_at = String::new();
        document
    }

    pub(super) fn table(&mut self, id: &str) -> Table {
        let tables = self.diagram().schema.tables;
        let table = tables.into_iter().find(|table| table.id == id);
        table.expect("the table")
    }

    pub(super) fn column(&mut self, table_id: &str, id: &str) -> Column {
        let columns = self.table(table_id).columns;
        let column = columns.into_iter().find(|column| column.id == id);
        column.expect("the column")
    }
}

/// The document reads back through the file format, has no id twice and names nothing it does not
/// have.
pub(super) fn require_sound(document: &Diagram) {
    let read = read_document(write_document(document).as_bytes()).expect("the document reads");
    assert_eq!(read.diagram, *document);
    let schema = &document.schema;
    let mut ids: Vec<&str> = schema.tables.iter().flat_map(ids_in_table).collect();
    ids.extend(schema.schemas.iter().map(|namespace| namespace.id.as_str()));
    ids.extend(schema.enums.iter().map(|named_enum| named_enum.id.as_str()));
    ids.extend(schema.groups.iter().map(|group| group.id.as_str()));
    ids.extend(schema.notes.iter().map(|note| note.id.as_str()));
    let relationships = schema.relationships.iter();
    ids.extend(relationships.map(|relationship| relationship.id.as_str()));
    let distinct: HashSet<&str> = ids.iter().copied().collect();
    assert_eq!(distinct.len(), ids.len(), "an id is there twice: {ids:?}");
    visit_misfits(document, &mut |misfit, holder, _, missing| {
        panic!("{holder} names {missing}, which is gone: {misfit:?}");
    });
}

// AC: RT-05.2
#[test]
fn every_field_goes_back_when_others_changed_something_else() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "table.update", "id": "posts", "set": { "name": "texts", "comment": "Mine" } },
        { "op": "column.update", "id": "posts-user", "set": { "name": "author_id" } },
    ]));
    let omars = json!([
        { "op": "table.update", "id": "posts", "set": { "alias": "p" } },
        { "op": "column.add", "table_id": "posts", "index": 0,
          "column": { "id": "posts-title", "name": "title" } },
        { "op": "table.update", "id": "users", "set": { "name": "people" } },
    ]);
    let messages = shared.omar_applies(omars.clone());
    assert_eq!(messages[0]["event"], "changed");
    shared.undo();
    let mut expected = diagram();
    run(&mut expected, omars);
    assert_eq!(shared.diagram(), expected);
}

// AC: RT-05.2
#[test]
fn a_field_that_somebody_changed_since_stays_and_the_others_go_back() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "table.update", "id": "posts", "set": { "name": "texts", "comment": "Mine" } },
    ]));
    shared.omar_applies(json!([
        { "op": "table.update", "id": "posts", "set": { "name": "articles" } },
    ]));
    shared.undo();
    let mut expected = diagram();
    let posts = &mut expected.schema.tables[1];
    posts.name = "articles".to_string();
    assert_eq!(shared.diagram(), expected);
}

// AC: RT-05.2
#[test]
fn a_step_with_nothing_left_changes_nothing_and_the_next_undo_takes_the_one_before() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "table.update", "id": "users", "set": { "comment": "People" } }]));
    shared.apply(json!([{ "op": "table.update", "id": "posts", "set": { "name": "texts" } }]));
    shared.omar_applies(json!([
        { "op": "table.update", "id": "posts", "set": { "name": "articles" } },
    ]));
    let failure = shared.undo_nothing();
    assert_eq!(failure["code"], "conflict");
    assert_eq!(
        failure["details"],
        json!({ "id": "posts", "user_id": "omar" })
    );
    assert_eq!(shared.table("users").comment, "People");
    shared.undo();
    assert_eq!(shared.table("users").comment, "");
    assert_eq!(shared.table("posts").name, "articles");
    let status = shared.core.state_for_tests().history.status();
    assert!(!status.can_undo, "both steps are gone");
}

// AC: RT-05.2
#[test]
fn a_step_on_an_object_that_somebody_deleted_has_nothing_left() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([
        { "op": "column.update", "id": "posts-user", "set": { "comment": "The author" } },
    ]));
    shared.omar_applies(json!([{ "op": "table.delete", "id": "posts" }]));
    let failure = shared.undo_nothing();
    assert_eq!(
        failure["details"],
        json!({ "id": "posts-user", "user_id": "omar" })
    );
}

#[test]
fn a_place_goes_back_beside_a_width_that_somebody_set() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "layout.move", "moves": [{ "id": "users", "x": 50, "y": 60 }] }]));
    shared.omar_applies(json!([{ "op": "layout.resize", "id": "users", "width": 400 }]));
    shared.undo();
    let place = shared.diagram().layout.tables["users"].clone();
    let before = &diagram().layout.tables["users"];
    assert_eq!([place.x, place.y], [before.x, before.y]);
    assert!((place.width - before.width).abs() > 1.0, "the width stays");
}

#[test]
fn a_value_that_somebody_set_stays_also_when_an_older_change_of_the_step_gave_it() {
    let mut shared = SharedDiagram::new();
    let before = diagram().layout.tables["users"].clone();
    let (x, y) = (before.x, before.y);
    let move_to = |x: f64, y: f64| json!([{ "op": "layout.move", "moves": [{ "id": "users", "x": x, "y": y }] }]);
    shared.apply_merged(move_to(x + 10.0, y + 5.0), Some("nudge"));
    shared.apply_merged(move_to(x + 20.0, y + 5.0), Some("nudge"));
    shared.omar_applies(move_to(x + 10.0, y + 5.0));
    shared.undo();
    let place = shared.diagram().layout.tables["users"].clone();
    assert_eq!([place.x, place.y], [x + 10.0, y]);
}

#[test]
fn a_moved_column_goes_back_with_what_somebody_wrote_in_it() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "column.move", "id": "posts-user", "index": 0 }]));
    shared.omar_applies(json!([
        { "op": "column.update", "id": "posts-user", "set": { "comment": "The author" } },
    ]));
    shared.undo();
    let mut expected = diagram();
    expected.schema.tables[1].columns[1].comment = "The author".to_string();
    assert_eq!(shared.diagram(), expected);
}

#[test]
fn a_column_that_somebody_moved_again_stays_there() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "column.move", "id": "posts-user", "index": 0 }]));
    shared.omar_applies(json!([{ "op": "column.move", "id": "posts-user", "index": 1 }]));
    let failure = shared.undo_nothing();
    assert_eq!(failure["details"]["user_id"], "omar");
}

#[test]
fn the_checks_of_a_column_go_back_one_by_one() {
    let mut shared = SharedDiagram::new();
    shared.apply(
        json!([{ "op": "column.update", "id": "posts-user", "set": { "checks": [
        { "id": "column-check", "name": null, "expression": "true" },
        { "id": "mine", "name": null, "expression": "user_id > 1" },
    ] } }]),
    );
    shared.omar_applies(json!([{ "op": "check.add", "parent_id": "posts-user",
        "check": { "id": "omars", "name": null, "expression": "user_id > 2" } }]));
    shared.undo();
    let checks = shared.column("posts", "posts-user").checks;
    let checks: Vec<_> = checks
        .iter()
        .map(|check| (check.id.as_str(), check.expression.as_str()))
        .collect();
    assert_eq!(
        checks,
        [("column-check", "user_id < 9"), ("omars", "user_id > 2")]
    );
}

#[test]
fn a_setting_goes_back_beside_one_that_somebody_chose() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "settings.update", "set": { "comments_collapsed": true } }]));
    shared.omar_applies(json!([
        { "op": "settings.update", "set": { "relationship_style": "crows_foot" } },
    ]));
    shared.undo();
    let mut expected = diagram().settings;
    expected.relationship_style = crate::model::RelationshipStyle::CrowsFoot;
    assert_eq!(shared.diagram().settings, expected);
}

#[test]
fn a_bend_goes_back_beside_a_flow_that_somebody_reversed() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "layout.bend", "id": "author", "bend": { "dx": 4, "dy": 5 } }]));
    shared.omar_applies(json!([{ "op": "layout.flow", "id": "author", "reversed": true }]));
    shared.undo();
    let line = shared.diagram().layout.relationships["author"].clone();
    assert_eq!((line.bend, line.flow_reversed), (None, true));
}

#[test]
fn a_line_that_somebody_deleted_gets_no_shape() {
    let mut shared = SharedDiagram::new();
    shared.apply(json!([{ "op": "layout.bend", "id": "author", "bend": { "dx": 4, "dy": 5 } }]));
    shared.apply(json!([{ "op": "layout.bend", "id": "author", "bend": null }]));
    shared.omar_applies(json!([{ "op": "relationship.delete", "id": "author" }]));
    for _ in 0..2 {
        let failure = shared.undo_nothing();
        assert_eq!(
            failure["details"],
            json!({ "id": "author", "user_id": "omar" })
        );
    }
}

/// The operation that takes the changes back.
fn revert_of(document: &Diagram, changes: &[super::Change], mode: &str) -> Value {
    let changes = write_changes(document, changes).expect("changes of objects");
    json!({ "op": "changes.revert", "changes": changes, "mode": mode })
}

#[test]
fn the_operation_takes_every_kind_of_change_back_and_so_does_a_roll_back_of_it() {
    let before = diagram();
    for operation in operations_of_every_kind() {
        let mut document = before.clone();
        let changes = run(&mut document, json!([operation]));
        let after = document.clone();
        let revert = revert_of(&document, &changes, "whole");
        let reverted = run(&mut document, json!([revert]));
        assert!(document == before, "{operation} is taken back by {revert}");
        undo_all(reverted, &mut document);
        assert!(document == after, "the revert of {operation} rolls back");
    }
}

#[test]
fn the_operation_leaves_what_an_undo_leaves() {
    let mine = json!([
        { "op": "table.update", "id": "posts", "set": { "name": "texts", "comment": "Mine" } },
        { "op": "layout.move", "moves": [{ "id": "posts", "x": 70, "y": 80 }] },
        { "op": "records.update_cells", "table_id": "posts",
          "cells": [{ "row": 0, "column_id": "posts-user", "value": 7 },
                    { "row": 1, "column_id": "posts-user", "value": 8 }] },
    ]);
    let omars = json!([
        { "op": "table.update", "id": "posts", "set": { "name": "articles" } },
        { "op": "layout.move", "moves": [{ "id": "posts", "x": 70, "y": 90 }] },
        { "op": "records.update_cells", "table_id": "posts",
          "cells": [{ "row": 0, "column_id": "posts-user", "value": 9 }] },
    ]);
    let mut document = diagram();
    let changes = run(&mut document, mine.clone());
    run(&mut document, omars.clone());
    let revert = revert_of(&document, &changes, "fields");
    run(&mut document, json!([revert]));

    let mut shared = SharedDiagram::new();
    shared.apply(mine);
    shared.omar_applies(omars);
    shared.undo();
    assert_eq!(shared.diagram(), document);
    let posts = shared.table("posts");
    assert_eq!([&*posts.name, &*posts.comment], ["articles", ""]);
    let place = &document.layout.tables["posts"];
    assert_eq!(
        [place.x, place.y],
        [diagram().layout.tables["posts"].x, 90.0]
    );
}

#[test]
fn a_whole_revert_that_meets_a_change_of_somebody_else_changes_nothing() {
    let mut document = diagram();
    let changes = run(
        &mut document,
        json!([
            { "op": "table.update", "id": "users", "set": { "name": "people" } },
            { "op": "table.update", "id": "posts", "set": { "name": "texts" } },
        ]),
    );
    run(
        &mut document,
        json!([{ "op": "table.update", "id": "users", "set": { "name": "members" } }]),
    );
    let revert = revert_of(&document, &changes, "whole");
    let before = document.clone();
    let failure = run_operations(&mut document, &[revert], &mut || unreachable!(), &[])
        .expect_err("somebody changed users");
    assert_eq!(failure.code, ErrorCode::Conflict);
    let details = Value::Object(failure.details.expect("details"));
    assert_eq!(details, json!({ "id": "users", "op_index": 0 }));
    assert_eq!(document, before);
}

#[test]
fn a_change_that_is_none_is_refused() {
    let table = json!(diagram().schema.tables[0]);
    for change in [
        json!({}),
        json!({ "kind": "row", "id": "users", "field": "name", "before": "a", "after": "b" }),
        json!({ "kind": "table", "id": "users", "field": "size", "before": 1, "after": 2 }),
        json!({ "kind": "table", "id": "users", "field": "name", "before": 1, "after": "users" }),
        json!({ "kind": "table", "id": "users", "field": "id", "before": "a", "after": "users" }),
        json!({ "kind": "table", "id": "users", "position": 0, "before": null, "after": null }),
        json!({ "kind": "table", "id": "other", "position": 0, "before": table, "after": null }),
        json!({ "kind": "table", "id": "users", "field": "layout", "before": null, "after": null }),
        json!({ "kind": "diagram", "id": "diagram", "field": "dialect",
                "before": "oracle", "after": "postgresql" }),
    ] {
        let mut document = diagram();
        let revert = json!({ "op": "changes.revert", "changes": [change], "mode": "fields" });
        let failure = run_operations(&mut document, &[revert], &mut || unreachable!(), &[])
            .expect_err("no change");
        assert_eq!(failure.code, ErrorCode::InvalidOp, "{change}");
        assert_eq!(document, diagram());
    }
}
