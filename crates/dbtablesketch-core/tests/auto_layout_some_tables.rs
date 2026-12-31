//! `layout.auto` for some tables of a diagram (AI-06.7), as the assistant's card Arrange tables asks
//! for it: they are laid out by their relationships, and everything else stays where it is. The whole
//! diagram is in `auto_layout_fixtures.rs`.

use std::collections::BTreeMap;

use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A fixed clock and random bytes that count up, so every id is another.
struct CountingEnvironment {
    next_number: u128,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_798_675_200_000
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_number += 1;
        for (byte, number_byte) in bytes.iter_mut().zip(self.next_number.to_be_bytes()) {
            *byte = number_byte;
        }
    }
}

struct Session {
    core: Core,
    environment: CountingEnvironment,
}

impl Session {
    /// A diagram that these operations make.
    fn with(ops: &[Value]) -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: CountingEnvironment { next_number: 0 },
        };
        session.answer("new", json!({ "name": "Blog", "dialect": "postgresql" }));
        session.answer(
            "apply",
            json!({ "label": "Make it", "merge_key": null, "ops": ops }),
        );
        session
    }

    fn send(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        self.core
            .handle_message(&request, &mut self.environment)
            .pop()
            .expect("a response")
    }

    /// The result of a request that must succeed.
    fn answer(&mut self, request_type: &str, payload: Value) -> Value {
        let response = self.send(request_type, payload);
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn arrange(&mut self, ids: &[&str], snap_step: Option<f64>) -> Value {
        self.answer("layout.auto", arranging(json!({ "ids": ids }), snap_step))
    }

    fn layout(&mut self) -> Value {
        let payload = json!({ "format": "dbtablesketch", "mark_saved": false });
        let result = self.answer("serialize", payload);
        let Bytes(bytes) = Bytes::from_json(&result["bytes"]).expect("bytes");
        let document: Value = serde_json::from_slice(&bytes).expect("the file is JSON");
        document["layout"].clone()
    }

    /// Left, top, right and bottom of every table and note, by id.
    fn edges(&mut self) -> BTreeMap<String, [f64; 4]> {
        let index = self.answer("index.get", json!({}));
        index["entries"]
            .as_array()
            .expect("entries")
            .iter()
            .filter(|entry| entry["kind"] != json!("group"))
            .map(|entry| {
                let number = |field: &str| entry[field].as_f64().expect("a number");
                let (left, top) = (number("x"), number("y"));
                let id = entry["id"].as_str().expect("an id").to_owned();
                (id, [left, top, left + number("w"), top + number("h")])
            })
            .collect()
    }
}

fn arranging(scope: Value, snap_step: Option<f64>) -> Value {
    json!({ "scope": scope, "label": "Tables arranged", "snap_step": snap_step })
}

fn table(id: &str, x: f64, y: f64) -> Value {
    json!({ "op": "table.add", "position": { "x": x, "y": y }, "table": {
        "id": id, "name": id, "columns": [{ "id": format!("{id}.id"), "name": "id" }],
    } })
}

fn relationship(from: &str, to: &str) -> Value {
    json!({ "op": "relationship.add", "relationship": {
        "id": format!("{from}-{to}"),
        "kind": "many_to_one",
        "from": { "table_id": from, "column_ids": [format!("{from}.id")] },
        "to": { "table_id": to, "column_ids": [format!("{to}.id")] },
    } })
}

fn bend(relationship_id: &str) -> Value {
    json!({ "op": "layout.bend", "id": relationship_id, "bend": { "dx": 40, "dy": 20 } })
}

/// Posts and their comments far apart, a locked table, and a note.
fn blog() -> Vec<Value> {
    vec![
        table("users", 0.0, 0.0),
        table("posts", 1000.0, 1000.0),
        table("comments", 1400.0, 300.0),
        table("likes", 2600.0, 0.0),
        table("settings", 3000.0, 3000.0),
        relationship("posts", "users"),
        relationship("comments", "posts"),
        relationship("likes", "users"),
        bend("comments-posts"),
        bend("likes-users"),
        json!({ "op": "layout.lock", "ids": ["likes"], "locked": true }),
        json!({ "op": "note.add", "position": { "x": 0, "y": 2000 },
            "note": { "id": "note", "name": "", "content": "Later" } }),
    ]
}

fn assert_no_overlap(edges: &BTreeMap<String, [f64; 4]>) {
    for (id, [left, top, right, bottom]) in edges {
        for (other_id, [other_left, other_top, other_right, other_bottom]) in edges {
            assert!(
                id == other_id
                    || right <= other_left
                    || other_right <= left
                    || bottom <= other_top
                    || other_bottom <= top,
                "{id} lies on {other_id}: {edges:?}"
            );
        }
    }
}

// AC: AI-06.7
#[test]
fn only_the_named_tables_move_as_one_undo_step() {
    let mut session = Session::with(&blog());
    let (before, layout_before) = (session.edges(), session.layout());
    session.arrange(&["posts", "comments"], None);
    let after = session.edges();
    for id in ["users", "likes", "settings", "note"] {
        assert_eq!(after[id], before[id], "{id} stays");
    }
    // They begin where they began, with what is referred to on the left.
    let (posts, comments) = (after["posts"], after["comments"]);
    assert_eq!([posts[0], posts[1]], [1000.0, 300.0]);
    assert_eq!(comments[1], 300.0);
    assert!(comments[0] > posts[2], "{after:?}");
    assert_no_overlap(&after);
    let lines = session.layout()["relationships"].clone();
    assert!(lines.get("comments-posts").is_none(), "{lines}");
    assert!(lines["likes-users"]["bend"].is_object(), "{lines}");

    session.answer("undo", json!({}));
    assert_eq!(session.layout(), layout_before);
}

// AC: AI-06.7
#[test]
fn named_tables_go_beside_what_they_are_linked_to_when_something_is_in_their_way() {
    let mut operations = blog();
    operations.push(table("wall", 1100.0, 310.0));
    let mut session = Session::with(&operations);
    let before = session.edges();
    session.arrange(&["posts", "comments"], None);
    let after = session.edges();
    assert_eq!(after["wall"], before["wall"]);
    assert_eq!(after["users"], before["users"]);
    assert_ne!(after["posts"], before["posts"]);
    assert!(after["posts"][0] >= after["users"][2], "{after:?}");
    assert_no_overlap(&after);
}

// AC: AI-06.7
#[test]
fn a_named_group_brings_its_tables_and_a_second_time_moves_nothing() {
    let mut operations = blog();
    operations.push(
        json!({ "op": "group.add", "group": { "id": "writing", "name": "Writing" },
        "member_ids": ["posts", "comments"] }),
    );
    let mut session = Session::with(&operations);
    let before = session.edges();
    session.arrange(&["writing"], Some(10.0));
    let after = session.edges();
    assert_ne!(after["posts"], before["posts"]);
    assert_eq!(after["settings"], before["settings"]);
    for id in ["posts", "comments"] {
        assert_eq!(after[id][0] % 10.0, 0.0, "{id} is on the grid");
        assert_eq!(after[id][1] % 10.0, 0.0, "{id} is on the grid");
    }
    assert_no_overlap(&after);
    session.arrange(&["writing"], Some(10.0));
    assert_eq!(session.edges(), after);
}

// AC: AI-06.7
#[test]
fn locked_tables_stay_and_make_no_undo_step() {
    let mut session = Session::with(&blog());
    let layout_before = session.layout();
    let revision = session.answer("layout.auto", arranging(json!({ "ids": [] }), None));
    assert_eq!(session.arrange(&["likes"], None), revision);
    assert_eq!(session.layout(), layout_before);

    let before = session.edges();
    session.arrange(&["likes", "posts", "comments"], None);
    let after = session.edges();
    assert_eq!(after["likes"], before["likes"]);
    assert_ne!(after["posts"], before["posts"]);
    assert_no_overlap(&after);
}

// AC: AI-06.7
#[test]
fn a_table_that_is_not_there_is_named_and_nothing_moves() {
    let mut session = Session::with(&blog());
    let layout_before = session.layout();
    let scope = json!({ "ids": ["posts", "invoices"] });
    let response = session.send("layout.auto", arranging(scope, None));
    assert_eq!(response["error"]["code"], json!("not_found"), "{response}");
    assert_eq!(
        response["error"]["message"],
        json!("No table or group has the id invoices")
    );
    assert_eq!(session.layout(), layout_before);
}
