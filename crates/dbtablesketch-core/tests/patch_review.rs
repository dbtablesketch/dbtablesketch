//! `patch.review` (D30, AI-08, PR-01): what a patch would do to a diagram that has tables, groups and
//! notes, tried on a copy. Where new objects go, which ids they have, what is refused, and that the
//! open diagram stays as it is.

use std::collections::BTreeSet;

use dbtablesketch_core::editing::{REFUSED_IN_PROPOSALS, REFUSED_OPERATIONS};
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

const GRID_STEP: f64 = 20.0;

/// A fixed clock and random bytes that count up, so every id is another.
struct CountingEnvironment {
    next_number: u128,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_number += 1;
        let number = self.next_number.to_be_bytes();
        for (byte, number_byte) in bytes.iter_mut().zip(number) {
            *byte = number_byte;
        }
    }
}

struct Session {
    core: Core,
    environment: CountingEnvironment,
}

impl Session {
    fn new() -> Self {
        let mut session = Self {
            core: Core::new("0.0.0"),
            environment: CountingEnvironment { next_number: 0 },
        };
        session.call("new", json!({ "name": "Blog", "dialect": "postgresql" }));
        session
    }

    /// A diagram with tables in and out of a group, an enum in use, a note and an empty group. Its
    /// ids are not its names.
    fn with_blog() -> Self {
        let mut session = Self::new();
        let mut operations = vec![
            json!({ "op": "enum.add", "enum": { "id": "enum-1", "schema_id": null, "name": "status",
                "values": [{ "name": "draft", "comment": "" }], "comment": "" } }),
            table("table-1", "users", Some((0.0, 0.0))),
            table("table-2", "posts", Some((400.0, 0.0))),
            table("table-3", "comments", Some((400.0, 300.0))),
            table("table-4", "tags", Some((0.0, 700.0))),
            json!({ "op": "column.add", "table_id": "table-2", "column": { "id": "table-2-status",
                "name": "status", "type": { "enum_id": "enum-1", "array_dims": 0 } } }),
            relationship("relationship-1", "table-2", "table-1"),
            json!({ "op": "group.add", "group": { "id": "group-1", "name": "content" },
                "member_ids": ["table-2", "table-3"] }),
            json!({ "op": "note.add", "note": { "id": "note-1", "content": "To do" },
                "position": { "x": 0.0, "y": 340.0 } }),
        ];
        operations.push(json!({ "op": "layout.lock", "ids": ["table-4"], "locked": true }));
        session.call(
            "apply",
            json!({ "label": "Blog", "merge_key": null, "ops": operations }),
        );
        session
    }

    fn send(&mut self, request_type: &str, payload: &Value) -> Vec<Value> {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        self.core.handle_message(&request, &mut self.environment)
    }

    fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let response = self.send(request_type, &payload).pop().expect("a response");
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn document(&mut self) -> Value {
        let payload = json!({ "format": "dbtablesketch", "mark_saved": false });
        file_of(&self.call("serialize", payload))
    }

    /// The answer to a review that must succeed, which may not touch the open diagram.
    fn review(&mut self, operations: &Value, gives_ids: bool) -> Value {
        let before = self.document();
        let payload = json!({ "ops": operations, "gives_ids": gives_ids, "snap_step": GRID_STEP });
        let answer = self.call("patch.review", payload);
        assert_eq!(self.document(), before, "a review changes nothing");
        answer
    }

    /// The error of a review that must fail.
    fn refused(&mut self, operations: Value) -> Value {
        let before = self.document();
        let payload = json!({ "ops": operations });
        let response = self
            .send("patch.review", &payload)
            .pop()
            .expect("a response");
        assert_eq!(response["ok"], json!(false), "{response}");
        assert_eq!(self.document(), before, "a refused patch changes nothing");
        response["error"].clone()
    }
}

fn table(id: &str, name: &str, position: Option<(f64, f64)>) -> Value {
    let mut operation = json!({ "op": "table.add", "table": { "id": id, "name": name,
        "columns": [{ "id": format!("{id}-id"), "name": "id", "primary_key": true }] } });
    if let Some((x, y)) = position {
        operation["position"] = json!({ "x": x, "y": y });
    }
    operation
}

fn relationship(id: &str, from: &str, to: &str) -> Value {
    json!({ "op": "relationship.add", "relationship": {
        "id": id,
        "kind": "many_to_one",
        "from": { "table_id": from, "column_ids": [format!("{from}-id")] },
        "to": { "table_id": to, "column_ids": [format!("{to}-id")] },
    } })
}

fn file_of(answer: &Value) -> Value {
    let Bytes(bytes) = Bytes::from_json(&answer["bytes"]).expect("the file's bytes");
    serde_json::from_slice(&bytes).expect("the file is JSON")
}

fn list<'value>(value: &'value Value, name: &str) -> &'value Vec<Value> {
    value[name]
        .as_array()
        .unwrap_or_else(|| panic!("{name} is a list in {value}"))
}

/// The ids in one of the review's three lists.
fn ids_in(answer: &Value, name: &str) -> Vec<String> {
    let id_of = |object: &Value| object["id"].as_str().expect("an id").to_string();
    list(answer, name).iter().map(id_of).collect()
}

/// An object as the canvas draws it.
#[derive(Debug, Clone)]
struct Drawn {
    id: String,
    kind: String,
    group_id: Option<String>,
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

impl Drawn {
    fn overlaps(&self, other: &Self) -> bool {
        self.left < other.right
            && other.left < self.right
            && self.top < other.bottom
            && other.top < self.bottom
    }
}

/// Every table, note and group of a file, a group with tables drawn around them (GR-01).
fn drawn_objects(answer: &Value) -> Vec<Drawn> {
    let mut session = Session::new();
    session.call("open", json!({ "bytes": answer["bytes"] }));
    let index = session.call("index.get", json!({}));
    let mut objects: Vec<Drawn> = list(&index, "entries")
        .iter()
        .map(|entry| {
            let number = |field: &str| entry[field].as_f64().expect("a number");
            let text = |field: &str| entry[field].as_str().map(str::to_string);
            Drawn {
                id: text("id").expect("an id"),
                kind: text("kind").expect("a kind"),
                group_id: text("group_id"),
                left: number("x"),
                top: number("y"),
                right: number("x") + number("w"),
                bottom: number("y") + number("h"),
            }
        })
        .collect();
    let tables: Vec<Drawn> = objects
        .iter()
        .filter(|object| object.kind == "table")
        .cloned()
        .collect();
    for group in objects.iter_mut().filter(|object| object.kind == "group") {
        let members = tables
            .iter()
            .filter(|table| table.group_id.as_ref() == Some(&group.id));
        let drawn = members.cloned().reduce(|around, table| Drawn {
            left: around.left.min(table.left),
            top: around.top.min(table.top),
            right: around.right.max(table.right),
            bottom: around.bottom.max(table.bottom),
            ..around
        });
        if let Some(around) = drawn {
            group.left = around.left - 20.0;
            group.top = around.top - 50.0;
            group.right = around.right + 20.0;
            group.bottom = around.bottom + 20.0;
        }
    }
    objects
}

/// Checks that what the patch made is on the grid and lies on nothing: neither on what was there, as
/// it was drawn before, nor on another new object.
fn assert_well_placed(before: &[Drawn], after: &[Drawn]) {
    let old_ids: BTreeSet<&str> = before.iter().map(|object| object.id.as_str()).collect();
    let new_objects: Vec<&Drawn> = after
        .iter()
        .filter(|object| !old_ids.contains(object.id.as_str()))
        .collect();
    assert!(!new_objects.is_empty(), "the patch makes something");
    for (position, new_object) in new_objects.iter().enumerate() {
        if new_object.kind != "group" {
            for edge in [new_object.left, new_object.top] {
                assert_eq!(edge % GRID_STEP, 0.0, "off the grid: {new_object:?}");
            }
        }
        for other in before {
            assert!(
                !new_object.overlaps(other),
                "{new_object:?} is on {other:?}"
            );
        }
        for other in &new_objects[position + 1..] {
            // A group is drawn around its tables, whichever of the two comes first.
            let is_in = |member: &Drawn, group: &Drawn| {
                group.kind == "group" && member.group_id.as_ref() == Some(&group.id)
            };
            assert!(
                is_in(new_object, other) || is_in(other, new_object) || !new_object.overlaps(other),
                "{new_object:?} is on {other:?}"
            );
        }
    }
}

/// A chain of tables, the first linked to the table with `linked_id`, two of them in a new group,
/// and a note.
fn chain_of_tables(table_count: usize, linked_id: &str) -> Value {
    let id_at = |position: usize| format!("new-{position}");
    let mut operations: Vec<Value> = (0..table_count)
        .map(|position| table(&id_at(position), &format!("made_{position}"), None))
        .collect();
    operations.extend((0..table_count).map(|position| {
        let target = position.checked_sub(1).map_or(linked_id.to_string(), id_at);
        relationship(&format!("link-{position}"), &id_at(position), &target)
    }));
    operations.push(json!({ "op": "note.add", "note": { "id": "new-note", "content": "Why" } }));
    if table_count > 2 {
        operations.push(
            json!({ "op": "group.add", "group": { "id": "new-group", "name": "made" },
            "member_ids": [id_at(0), id_at(1)] }),
        );
    }
    json!(operations)
}

fn unchanged_blog() -> Vec<Drawn> {
    let mut session = Session::with_blog();
    let payload = json!({ "format": "dbtablesketch" });
    drawn_objects(&session.call("serialize", payload))
}

fn assert_chain_is_well_placed(table_count: usize) {
    let mut session = Session::with_blog();
    let answer = session.review(&chain_of_tables(table_count, "table-1"), false);
    assert_well_placed(&unchanged_blog(), &drawn_objects(&answer));
}

// AC: AI-08.1
#[test]
fn one_new_table_lies_on_nothing_and_on_the_grid() {
    assert_chain_is_well_placed(1);
}

// AC: AI-08.1
#[test]
fn ten_new_tables_lie_on_nothing_and_on_the_grid() {
    assert_chain_is_well_placed(10);
}

// AC: AI-08.1
#[test]
fn two_hundred_new_tables_lie_on_nothing_and_on_the_grid() {
    assert_chain_is_well_placed(200);
}

// AC: AI-08.1
#[test]
fn new_tables_go_beside_the_table_they_are_related_to() {
    let mut session = Session::with_blog();
    let answer = session.review(
        &json!([
            table("new", "labels", None),
            relationship("link", "new", "table-4")
        ]),
        false,
    );
    let objects = drawn_objects(&answer);
    let object = |id: &str| objects.iter().find(|object| object.id == id).expect(id);
    let (tags, labels) = (object("table-4"), object("new"));
    assert_eq!(labels.top, tags.top);
    let gap = labels.left - tags.right;
    assert!((80.0..80.0 + GRID_STEP).contains(&gap), "the gap is {gap}");
}

// AC: AI-08.1
#[test]
fn a_copy_of_a_table_and_notes_alone_lie_on_nothing() {
    let copy = json!([{ "op": "table.duplicate", "id": "table-1", "new_id": "copy",
        "id_map": { "table-1-id": "copy-id" } }]);
    let notes = json!([
        { "op": "note.add", "note": { "id": "first", "content": "One" } },
        { "op": "note.add", "note": { "id": "second", "content": "Two" } },
    ]);
    for operations in [copy, notes] {
        let answer = Session::with_blog().review(&operations, false);
        assert_well_placed(&unchanged_blog(), &drawn_objects(&answer));
    }
}

// AC: AI-08.1
#[test]
fn an_empty_diagram_is_laid_out_from_the_origin() {
    let mut session = Session::new();
    let answer = session.review(
        &json!([
            table("users", "users", None),
            table("posts", "posts", None),
            relationship("link", "posts", "users"),
        ]),
        true,
    );
    let objects = drawn_objects(&answer);
    assert_well_placed(&[], &objects);
    let smallest = |edge: fn(&Drawn) -> f64| objects.iter().map(edge).fold(f64::MAX, f64::min);
    // Where the first import goes too.
    assert_eq!(
        (
            smallest(|object| object.left),
            smallest(|object| object.top)
        ),
        (80.0, 80.0)
    );
}

// AC: AI-08.2
#[test]
fn nothing_that_was_there_moves_or_changes_its_size_or_color() {
    let mut session = Session::with_blog();
    let before = session.document();
    let mut operations = chain_of_tables(10, "table-1");
    operations[9]["table"]["group_id"] = json!("group-1");
    let after = file_of(&session.review(&operations, false));
    for kind in ["tables", "notes", "groups"] {
        for object in list(&before["schema"], kind) {
            let id = object["id"].as_str().expect("an id");
            assert!(
                list(&after["schema"], kind).contains(object),
                "{id} is another one"
            );
            if kind != "groups" {
                assert_eq!(
                    after["layout"][kind][id], before["layout"][kind][id],
                    "{id}"
                );
            }
        }
    }
}

// AC: AI-08.2
#[test]
fn a_new_table_in_a_group_makes_its_region_larger_and_moves_no_member() {
    let mut session = Session::with_blog();
    let mut new_table = table("new", "drafts", None);
    new_table["table"]["group_id"] = json!("group-1");
    let after = drawn_objects(&session.review(&json!([new_table]), false));
    let before = unchanged_blog();
    let find = |objects: &[Drawn], id: &str| {
        let object = objects.iter().find(|object| object.id == id).cloned();
        object.unwrap_or_else(|| panic!("{id} is drawn"))
    };
    for member in ["table-2", "table-3"] {
        let (was, is) = (find(&before, member), find(&after, member));
        assert_eq!((is.left, is.top), (was.left, was.top), "{member}");
    }
    let (old_region, region) = (find(&before, "group-1"), find(&after, "group-1"));
    assert!(
        region.right - region.left > old_region.right - old_region.left
            || region.bottom - region.top > old_region.bottom - old_region.top,
        "{old_region:?} became {region:?}"
    );
    let drafts = find(&after, "new");
    assert_eq!(drafts.left % GRID_STEP, 0.0);
    // Beside the members, where nothing else links it.
    assert_eq!(drafts.top, find(&before, "table-2").top);
    let gap = drafts.left - find(&before, "table-2").right;
    assert!((80.0..80.0 + GRID_STEP).contains(&gap), "the gap is {gap}");
}

// AC: PR-01.1
#[test]
fn a_review_leaves_the_revision_and_the_undo_steps_as_they_are() {
    let mut session = Session::with_blog();
    let payload = json!({ "ops": chain_of_tables(1, "table-1"), "gives_ids": true });
    let revision = |messages: &[Value]| messages.last().expect("a response")["revision"].clone();
    let before = revision(&session.send("stats", &json!({})));
    let messages = session.send("patch.review", &payload);
    assert_eq!(
        messages.len(),
        1,
        "a review announces nothing: {messages:?}"
    );
    assert_eq!(revision(&messages), before);
    session.call("undo", json!({}));
    let undone = session.document();
    assert_eq!(
        undone["schema"]["tables"],
        json!([]),
        "the blog was the last step"
    );
}

// AC: PR-01.2
#[test]
fn the_checks_are_those_of_apply() {
    let mut session = Session::with_blog();
    let primary_index = json!({ "op": "index.add", "table_id": "table-1", "index": {
        "id": "key", "name": null, "kind": "primary", "method": null,
        "parts": [{ "column_id": "table-1-id", "order": "asc" }], "comment": "" } });
    let mut to_missing_column = relationship("link", "table-3", "table-1");
    to_missing_column["relationship"]["to"]["column_ids"] = json!(["nowhere"]);
    let cases = [
        (primary_index, "conflict"),
        (json!({ "op": "enum.delete", "id": "enum-1" }), "conflict"),
        (to_missing_column, "not_found"),
    ];
    for (operation, code) in cases {
        let rename = json!({ "op": "table.update", "id": "table-4", "set": { "name": "labels" } });
        let error = session.refused(json!([rename, operation]));
        assert_eq!(error["code"], json!(code), "{error}");
        assert_eq!(error["details"]["op_index"], json!(1), "{error}");
    }
}

// AC: PR-01.2
#[test]
fn a_patch_that_changes_nothing_lists_nothing() {
    let mut session = Session::with_blog();
    let operations = json!([
        { "op": "table.update", "id": "table-1", "set": { "name": "users" } },
    ]);
    let answer = session.review(&operations, true);
    for name in ["added", "changed", "removed"] {
        assert_eq!(answer[name], json!([]), "{name}");
    }
    assert_eq!(answer["ops"], operations);
}

#[test]
fn the_three_lists_name_what_differs() {
    let mut session = Session::with_blog();
    let answer = session.review(
        &json!([
            table("new", "labels", None),
            { "op": "table.update", "id": "table-1", "set": { "name": "people" } },
            { "op": "objects.delete", "ids": ["table-3", "note-1"] },
        ]),
        false,
    );
    assert_eq!(ids_in(&answer, "added"), ["new", "new-id"]);
    assert_eq!(
        answer["changed"],
        json!([{ "kind": "table", "id": "table-1", "name": "people",
            "changes": [{ "field": "name", "before": "users", "after": "people" }] }])
    );
    assert_eq!(
        ids_in(&answer, "removed"),
        ["table-3", "table-3-id", "note-1"]
    );
}

// AC: PR-01.3
#[test]
fn what_is_made_gets_new_ids_and_what_was_there_keeps_its_own() {
    let mut session = Session::with_blog();
    let written = chain_of_tables(2, "table-1");
    let first = session.review(&written, true);
    let first_table = &first["ops"][0]["table"];
    assert_ne!(first_table["id"], json!("new-0"));
    let link = list(&first, "ops")
        .iter()
        .find(|operation| operation["op"] == "relationship.add")
        .expect("the relationship");
    let ends = &link["relationship"];
    assert_eq!(ends["from"]["table_id"], first_table["id"]);
    assert_eq!(ends["to"]["table_id"], json!("table-1"));
    assert_eq!(ends["to"]["column_ids"], json!(["table-1-id"]));

    // The operations that came back are whole: ids and places stay when they run again.
    let again = session.review(&first["ops"], false);
    assert_eq!(again, first);
    let applied = json!({ "label": "Again", "merge_key": null, "ops": first["ops"] });
    session.call("apply", applied);
    let (document, reviewed) = (session.document(), file_of(&first));
    assert_eq!(document["schema"], reviewed["schema"]);
    assert_eq!(document["layout"], reviewed["layout"]);
}

// AC: PR-01.3
#[test]
fn an_id_made_twice_or_never_is_refused_with_and_without_new_ids() {
    let mut session = Session::with_blog();
    let delete = |id: &str| json!({ "op": "table.delete", "id": id });
    let cases = [
        (json!([table("table-1", "again", None)]), "conflict", 0),
        (
            json!([delete("table-4"), table("table-4", "tags", None)]),
            "conflict",
            1,
        ),
        (
            json!([
                table("new", "a", None),
                delete("new"),
                table("new", "b", None)
            ]),
            "conflict",
            2,
        ),
        (
            json!([{ "op": "objects.delete", "ids": ["nobody"] }]),
            "not_found",
            0,
        ),
        (
            json!([
                relationship("link", "new", "table-1"),
                table("new", "a", None)
            ]),
            "not_found",
            0,
        ),
    ];
    for (operations, code, position) in cases {
        for gives_ids in [false, true] {
            let payload = json!({ "ops": operations, "gives_ids": gives_ids });
            let response = session.send("patch.review", &payload).pop().expect("one");
            let error = &response["error"];
            assert_eq!(error["code"], json!(code), "{operations}: {response}");
            assert_eq!(error["details"]["op_index"], json!(position), "{response}");
        }
    }
}

// AC: PR-01.2
#[test]
fn a_failure_names_the_diagrams_objects_and_keeps_the_writers_ids() {
    let mut session = Session::with_blog();
    let column = json!({ "id": "title", "name": "title" });
    let gone = session.refused(json!([
        { "op": "table.delete", "id": "table-4" },
        { "op": "column.add", "table_id": "table-4", "column": column },
    ]));
    assert_eq!(gone["message"], json!("Table tags does not exist"));
    assert_eq!(gone["details"]["id"], json!("table-4"));

    let column_again = session.refused(json!([
        { "op": "column.add", "table_id": "table-4", "column": { "id": "table-1-id", "name": "id" } },
    ]));
    assert_eq!(
        column_again["message"],
        json!("An object with id users.id already exists")
    );

    let unknown = session.refused(json!([
        { "op": "column.add", "table_id": "my-table", "column": column },
    ]));
    assert_eq!(unknown["message"], json!("Table my-table does not exist"));
}

// AC: AL-03.2
#[test]
fn the_operations_the_contract_refuses_for_a_proposal_are_refused() {
    let contract: Value = serde_json::from_str(include_str!(
        "../../../packages/core-protocol/schema-patch-contract.json"
    ))
    .expect("the contract is JSON");
    let definitions = &contract["$defs"];
    assert_eq!(
        definitions["RefusedInProposal"]["enum"],
        json!(REFUSED_IN_PROPOSALS)
    );
    let mut session = Session::with_blog();
    for name in REFUSED_OPERATIONS.into_iter().chain(REFUSED_IN_PROPOSALS) {
        let error = session.refused(json!([table("new", "labels", None), { "op": name }]));
        assert_eq!(error["code"], json!("invalid_request"), "{name}");
        assert_eq!(error["details"], json!({ "op": name, "op_index": 1 }));
    }
    assert_eq!(session.refused(json!([]))["code"], json!("invalid_request"));
    let misspelled = json!([{ "op": "table.delete", "id": "table-1", "force": true }]);
    assert_eq!(session.refused(misspelled)["code"], json!("invalid_op"));
}
