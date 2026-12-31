//! `patch.apply` with the digest of a review (D30, AI-08.3): what the review showed is what is there
//! after it, places and ids too, as one step to undo and redo; and when it would be anything else,
//! nothing changes. With somebody else in the diagram: `src/live/reviewed_patch_tests.rs`.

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

    /// Two tables in a group, one that is locked beside them, a note and a relationship.
    fn with_blog() -> Self {
        let mut session = Self::new();
        session.edit(json!([
            table("users", Some((0.0, 0.0))),
            table("posts", Some((400.0, 0.0))),
            table("comments", Some((400.0, 300.0))),
            table("tags", Some((0.0, 700.0))),
            relationship("posts-users", "posts", "users"),
            { "op": "group.add", "group": { "id": "content", "name": "content" },
                "member_ids": ["posts", "comments"] },
            { "op": "note.add", "note": { "id": "todo", "content": "To do" },
                "position": { "x": 0.0, "y": 340.0 } },
            { "op": "layout.lock", "ids": ["tags"], "locked": true },
        ]));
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

    fn edit(&mut self, operations: Value) {
        let payload = json!({ "label": "Edit", "merge_key": null, "ops": operations });
        self.call("apply", payload);
    }

    /// The schema and layout of the open diagram.
    fn content(&mut self) -> Value {
        let payload = json!({ "format": "dbtablesketch", "mark_saved": false });
        content_of(&self.call("serialize", payload))
    }

    fn review(&mut self, operations: &Value, gives_ids: bool) -> Value {
        let payload = json!({ "ops": operations, "gives_ids": gives_ids, "snap_step": GRID_STEP });
        self.call("patch.review", payload)
    }

    /// The error of applying `operations` with this digest, which may change and announce nothing.
    fn refused(&mut self, operations: &Value, digest: &Value) -> Value {
        let before = self.content();
        let mut messages = self.send("patch.apply", &apply_payload(operations, digest));
        let response = messages.pop().expect("a response");
        assert_eq!(response["ok"], json!(false), "{response}");
        assert_eq!(messages, Vec::<Value>::new(), "nothing is announced");
        assert_eq!(self.content(), before, "nothing is changed");
        response["error"].clone()
    }
}

fn apply_payload(operations: &Value, digest: &Value) -> Value {
    json!({ "label": "Apply changes from an answer", "ops": operations, "digest": digest,
        "snap_step": GRID_STEP })
}

/// The schema and layout of the file in an answer.
fn content_of(answer: &Value) -> Value {
    let Bytes(bytes) = Bytes::from_json(&answer["bytes"]).expect("the file's bytes");
    let file: Value = serde_json::from_slice(&bytes).expect("the file is JSON");
    json!({ "schema": file["schema"], "layout": file["layout"] })
}

fn table(name: &str, position: Option<(f64, f64)>) -> Value {
    let mut operation = json!({ "op": "table.add", "table": { "id": name, "name": name,
        "columns": [{ "id": format!("{name}-id"), "name": "id", "primary_key": true }] } });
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

fn rename(id: &str, name: &str) -> Value {
    json!({ "op": "table.update", "id": id, "set": { "name": name } })
}

/// A chain of new tables whose first is linked to users, and a note.
fn chain_of_tables(table_count: usize) -> Value {
    let name_at = |position: usize| format!("made_{position}");
    let tables = (0..table_count).map(|position| table(&name_at(position), None));
    let links = (0..table_count).map(|position| {
        let target = position.checked_sub(1).map_or("users".to_string(), name_at);
        relationship(&format!("link-{position}"), &name_at(position), &target)
    });
    let note = json!({ "op": "note.add", "note": { "id": "why", "content": "Why" } });
    tables.chain(links).chain([note]).collect()
}

/// Reviews the patch and applies what came back: the diagram is then the one the review showed, one
/// undo gives the one before and one redo the new one again.
fn assert_applied_as_seen(mut session: Session, operations: &Value) {
    for gives_ids in [false, true] {
        let before = session.content();
        let review = session.review(operations, gives_ids);
        let seen = content_of(&review);
        assert_ne!(seen, before, "the patch does something");
        session.call(
            "patch.apply",
            apply_payload(&review["ops"], &review["digest"]),
        );
        assert_eq!(session.content(), seen, "what was seen is there");
        session.call("undo", json!({}));
        assert_eq!(session.content(), before, "one undo takes all of it back");
        session.call("redo", json!({}));
        assert_eq!(session.content(), seen, "one redo makes all of it again");
        session.call("undo", json!({}));
    }
}

// AC: AI-08.3
#[test]
fn one_new_table_is_where_the_review_showed_it() {
    assert_applied_as_seen(Session::with_blog(), &chain_of_tables(1));
}

// AC: AI-08.3
#[test]
fn ten_new_tables_are_where_the_review_showed_them() {
    assert_applied_as_seen(Session::with_blog(), &chain_of_tables(10));
}

// AC: AI-08.3
#[test]
fn two_hundred_new_tables_are_where_the_review_showed_them() {
    assert_applied_as_seen(Session::with_blog(), &chain_of_tables(200));
}

// AC: AI-08.3
#[test]
fn new_tables_in_an_empty_diagram_are_where_the_review_showed_them() {
    let operations = json!([
        table("users", None),
        table("posts", None),
        relationship("link", "posts", "users"),
    ]);
    assert_applied_as_seen(Session::new(), &operations);
}

// AC: AI-08.3
#[test]
fn a_new_table_in_a_group_is_where_the_review_showed_it() {
    let mut drafts = table("drafts", None);
    drafts["table"]["group_id"] = json!("content");
    assert_applied_as_seen(Session::with_blog(), &json!([drafts]));
}

// AC: AI-08.3
#[test]
fn a_copy_of_a_table_and_notes_are_where_the_review_showed_them() {
    let copy = json!([{ "op": "table.duplicate", "id": "users", "new_id": "copy",
        "id_map": { "users-id": "copy-id" } }]);
    let notes = json!([
        { "op": "note.add", "note": { "id": "first", "content": "One" } },
        { "op": "note.add", "note": { "id": "second", "content": "Two" } },
    ]);
    for operations in [copy, notes] {
        assert_applied_as_seen(Session::with_blog(), &operations);
    }
}

// AC: AI-08.3
#[test]
fn changes_removals_and_moves_are_applied_as_seen() {
    let operations = json!([
        rename("users", "people"),
        { "op": "objects.delete", "ids": ["posts", "todo"] },
        { "op": "layout.move", "moves": [{ "id": "comments", "x": 1000.0, "y": 40.0 }] },
        { "op": "objects.recolor", "ids": ["comments"], "color": "#22c55e" },
        table("labels", None),
    ]);
    assert_applied_as_seen(Session::with_blog(), &operations);
}

/// Each issue as its code with the ids of its objects.
fn issues_of(list: &Value) -> Vec<Value> {
    ["errors", "warnings"]
        .iter()
        .flat_map(|severity| list[severity].as_array().expect("a list of issues"))
        .map(|issue| json!([issue["code"], issue["object_ids"]]))
        .collect()
}

// AC: AI-05.3
#[test]
fn issues_that_come_and_go_are_listed_and_new_ones_stand_in_no_way() {
    let key_of_another_type = json!([{ "op": "column.update", "id": "posts-id",
        "set": { "type": { "name": "text", "params": [], "array_dims": 0 } } }]);
    let mut session = Session::with_blog();
    let review = session.review(&key_of_another_type, false);
    let has_mismatch = |list: &Value| {
        issues_of(list)
            .iter()
            .any(|issue| issue[0] == "foreign_key_type_mismatch")
    };
    assert!(has_mismatch(&review["new_issues"]), "{review}");
    assert!(!has_mismatch(&review["solved_issues"]), "{review}");
    assert_applied_as_seen(Session::with_blog(), &key_of_another_type);

    // The way back solves what the first change brought.
    let first_type = session.content()["schema"]["tables"]
        .as_array()
        .and_then(|tables| tables.iter().find(|table| table["id"] == "posts"))
        .map(|posts| posts["columns"][0]["type"].clone())
        .expect("the type posts-id has");
    session.edit(key_of_another_type);
    let back = json!([{ "op": "column.update", "id": "posts-id", "set": { "type": first_type } }]);
    let solved = session.review(&back, false);
    assert!(has_mismatch(&solved["solved_issues"]), "{solved}");
    assert!(!has_mismatch(&solved["new_issues"]), "{solved}");
}

// AC: AI-05.2
#[test]
fn a_removed_table_is_listed_with_its_columns_and_relationships() {
    let mut session = Session::with_blog();
    let review = session.review(&json!([{ "op": "table.delete", "id": "posts" }]), false);
    let removed: Vec<Value> = review["removed"]
        .as_array()
        .expect("a list")
        .iter()
        .map(|object| json!([object["kind"], object["id"]]))
        .collect();
    for lost in [
        json!(["table", "posts"]),
        json!(["column", "posts-id"]),
        json!(["relationship", "posts-users"]),
    ] {
        assert!(removed.contains(&lost), "{lost} is in {removed:?}");
    }
    let renamed = session.review(&json!([rename("posts", "articles")]), false);
    assert_eq!(renamed["removed"], json!([]), "a renamed table is no loss");
}

#[test]
fn what_is_listed_is_another_change_by_now_so_nothing_is_applied() {
    let operations = json!([rename("users", "people"), { "op": "table.delete", "id": "tags" }]);
    let edits = [
        rename("users", "accounts"),
        json!({ "op": "column.update", "id": "tags-id", "set": { "comment": "Key" } }),
    ];
    for edit in edits {
        let mut session = Session::with_blog();
        let digest = session.review(&operations, false)["digest"].clone();
        session.edit(json!([edit]));
        let error = session.refused(&operations, &digest);
        assert_eq!(error["code"], json!("conflict"), "{edit}: {error}");

        // What the new review shows can be applied.
        let digest = session.review(&operations, false)["digest"].clone();
        session.call("patch.apply", apply_payload(&operations, &digest));
    }
}

#[test]
fn a_change_of_something_else_or_of_a_place_does_not_stand_in_the_way() {
    let operations = json!([rename("users", "people")]);
    let mut session = Session::with_blog();
    let digest = session.review(&operations, false)["digest"].clone();
    session.edit(json!([
        rename("tags", "labels"),
        { "op": "layout.move", "moves": [{ "id": "users", "x": -200.0, "y": 0.0 }] },
    ]));
    session.call("patch.apply", apply_payload(&operations, &digest));
    let content = session.content();
    assert_eq!(content["schema"]["tables"][0]["name"], json!("people"));
    assert_eq!(content["layout"]["tables"]["users"]["x"], json!(-200));
}

#[test]
fn an_operation_that_no_longer_runs_says_which_one_it_is() {
    let operations = json!([rename("tags", "labels"), rename("users", "people")]);
    let mut session = Session::with_blog();
    let digest = session.review(&operations, false)["digest"].clone();
    session.edit(json!([{ "op": "table.delete", "id": "users" }]));
    let error = session.refused(&operations, &digest);
    assert_eq!(error["code"], json!("not_found"), "{error}");
    assert_eq!(error["details"]["op_index"], json!(1), "{error}");
}

#[test]
fn a_digest_is_a_text_and_the_operations_are_those_of_a_review() {
    let mut session = Session::with_blog();
    let operations = json!([rename("users", "people")]);
    for digest in [json!(null), json!(7), json!(["a"])] {
        let error = session.refused(&operations, &digest);
        assert_eq!(error["code"], json!("invalid_request"), "{digest}: {error}");
    }
    let rename_diagram = json!([{ "op": "diagram.update", "set": { "name": "Other" } }]);
    let error = session.refused(&rename_diagram, &json!("a"));
    assert_eq!(error["code"], json!("invalid_request"), "{error}");
    assert_eq!(error["details"]["op"], json!("diagram.update"), "{error}");
}

#[test]
fn a_diagram_that_is_open_read_only_refuses_before_anything_is_tried() {
    let bytes =
        include_bytes!("../../../packages/file-format/fixtures/newer/blog-version-10.dbts.json");
    let mut session = Session::new();
    session.call(
        "open",
        json!({ "bytes": Bytes(bytes.to_vec()).into_json() }),
    );
    // No operation of a patch and no digest: neither was looked at.
    let payload = apply_payload(&json!([{ "op": "nothing" }]), &json!(7));
    let response = session.send("patch.apply", &payload).pop();
    let error = response.expect("a response")["error"].clone();
    assert_eq!(error["code"], json!("unsupported"), "{error}");
}
