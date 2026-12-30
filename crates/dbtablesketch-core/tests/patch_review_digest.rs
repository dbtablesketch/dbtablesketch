//! The digest of a review (D30): the same for the same listed changes, another one as soon as
//! anything listed is another, and nothing of the layout in it. The value itself is held by
//! `packages/core-protocol/fixtures/patch-digest/`, which the server's tests and the conformance suite
//! of the WebAssembly core read too.

use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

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
    /// A MySQL diagram made by these operations.
    fn with(operations: &[Value]) -> Self {
        let mut session = Self {
            core: Core::new("0.0.0"),
            environment: CountingEnvironment { next_number: 0 },
        };
        session.call("new", json!({ "name": "Shop", "dialect": "mysql" }));
        if !operations.is_empty() {
            session.apply(json!(operations));
        }
        session
    }

    fn send(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let messages = self.core.handle_message(&request, &mut self.environment);
        messages.last().expect("a response").clone()
    }

    fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let response = self.send(request_type, payload);
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn apply(&mut self, operations: Value) {
        let payload = json!({ "label": "Change", "merge_key": null, "ops": operations });
        self.call("apply", payload);
    }

    fn digest(&mut self, operations: Value) -> String {
        let answer = self.call("patch.review", json!({ "ops": operations }));
        answer["digest"].as_str().expect("a digest").to_string()
    }
}

/// Two tables with a relationship, two groups, a note and a named schema.
fn shop() -> Session {
    let column = |id: &str, name: &str, is_key: bool| json!({ "id": id, "name": name, "primary_key": is_key });
    Session::with(&[
        json!({ "op": "schema.add", "schema": { "id": "sales", "name": "sales" } }),
        json!({ "op": "table.add", "table": { "id": "users", "name": "users", "columns": [
            column("users-id", "id", true), column("users-email", "email", false)] },
            "position": { "x": 0, "y": 0 } }),
        json!({ "op": "table.add", "table": { "id": "orders", "name": "orders", "columns": [
            column("orders-id", "id", true), column("orders-user", "buyer", false)] },
            "position": { "x": 400, "y": 0 } }),
        json!({ "op": "relationship.add", "relationship": { "id": "orders-users", "kind": "many_to_one",
            "from": { "table_id": "orders", "column_ids": ["orders-user"] },
            "to": { "table_id": "users", "column_ids": ["users-id"] } } }),
        json!({ "op": "group.add", "group": { "id": "people", "name": "People" }, "member_ids": ["users"] }),
        json!({ "op": "group.add", "group": { "id": "buying", "name": "Buying" }, "member_ids": ["orders"] }),
        json!({ "op": "note.add", "note": { "id": "todo", "name": "To do", "content": "Taxes" },
            "position": { "x": 0, "y": 400 } }),
    ])
}

fn rename(id: &str, name: &str) -> Value {
    json!({ "op": "table.update", "id": id, "set": { "name": name } })
}

fn new_table(id: &str, column_type: &str) -> Value {
    json!({ "op": "table.add", "table": { "id": id, "name": id, "columns": [
        { "id": format!("{id}-id"), "name": "id",
            "type": { "name": column_type, "params": [], "array_dims": 0 } }] } })
}

#[test]
fn it_is_sha_256_in_lowercase_hex() {
    let digest = shop().digest(json!([rename("users", "people")]));
    assert_eq!(digest.len(), 64);
    let is_hex = |character: char| matches!(character, '0'..='9' | 'a'..='f');
    assert!(digest.chars().all(is_hex), "{digest}");
}

#[test]
fn every_build_of_the_core_makes_the_digest_of_the_shared_patch() {
    let text = include_str!("../../../packages/core-protocol/fixtures/patch-digest/blog.json");
    let fixture: Value = serde_json::from_str(text).expect("the fixture is JSON");
    let document = fixture["document"].to_string();
    let mut session = shop();
    let bytes = Bytes::marker_of(document.as_bytes());
    session.call("open", json!({ "bytes": bytes }));
    assert_eq!(
        session.digest(fixture["ops"].clone()),
        fixture["digest"].as_str().expect("a digest")
    );
}

#[test]
fn the_order_of_the_operations_makes_no_difference() {
    let operations = [
        rename("users", "people"),
        rename("orders", "purchases"),
        new_table("items", "int"),
        new_table("carts", "int"),
        json!({ "op": "note.delete", "id": "todo" }),
        json!({ "op": "schema.update", "id": "sales", "set": { "name": "selling" } }),
    ];
    let forward = shop().digest(json!(operations));
    let backward: Vec<&Value> = operations.iter().rev().collect();
    assert_eq!(shop().digest(json!(backward)), forward);
}

#[test]
fn every_listed_value_counts() {
    let schema = |set: Value| json!({ "op": "schema.update", "id": "sales", "set": set });
    let patches = [
        json!([rename("users", "people")]),
        json!([rename("users", "persons")]),
        json!([rename("orders", "people")]),
        json!([new_table("items", "int")]),
        // The list names the new table and its column alike: what is in them counts too.
        json!([new_table("items", "bigint")]),
        json!([schema(json!({ "name": "selling" }))]),
        json!([schema(json!({ "comment": "selling" }))]),
        json!([{ "op": "table.delete", "id": "users" }]),
    ];
    let mut digests: Vec<String> = patches
        .into_iter()
        .map(|operations| shop().digest(operations))
        .collect();
    let patch_count = digests.len();
    digests.sort();
    digests.dedup();
    assert_eq!(digests.len(), patch_count, "two patches have one digest");
}

// AC: PR-05.4
#[test]
fn the_looks_do_not_count() {
    let mut session = shop();
    let operations =
        json!([rename("orders", "purchases"), { "op": "table.delete", "id": "users" }]);
    let before = session.digest(operations.clone());
    session.apply(json!([
        { "op": "layout.move", "moves": [{ "id": "users", "x": 800, "y": 80 }, { "id": "orders", "x": 0, "y": 900 }] },
        { "op": "objects.recolor", "ids": ["users", "orders"], "color": "#22c55e" },
    ]));
    assert_eq!(session.digest(operations.clone()), before);

    let mut with_looks = operations.as_array().expect("operations").clone();
    with_looks.push(json!({ "op": "layout.collapse", "ids": ["orders"], "collapsed": true }));
    assert_eq!(session.digest(json!(with_looks)), before);
}

// AC: PR-05.4
#[test]
fn somebody_elses_change_counts_only_where_it_is_listed() {
    let operations =
        json!([rename("orders", "purchases"), { "op": "table.delete", "id": "users" }]);
    let mut session = shop();
    let before = session.digest(operations.clone());
    session.apply(json!([
        { "op": "note.update", "id": "todo", "set": { "content": "Nothing" } },
        { "op": "table.update", "id": "orders", "set": { "comment": "Every order" } },
    ]));
    assert_eq!(
        session.digest(operations.clone()),
        before,
        "not in the lists"
    );

    // A field of a table that goes away with its new value.
    session.apply(
        json!([{ "op": "column.update", "id": "users-email", "set": { "nullable": false } }]),
    );
    session.apply(
        json!([{ "op": "column.update", "id": "users-email", "set": { "comment": "Work" } }]),
    );
    assert_ne!(
        session.digest(operations.clone()),
        before,
        "a removed object counts whole"
    );

    let mut renamed = shop();
    renamed.apply(json!([rename("orders", "sales")]));
    assert_ne!(
        renamed.digest(operations),
        before,
        "the old value is another"
    );
}

// AC: PR-05.4
#[test]
fn what_is_new_in_a_table_that_goes_away_counts() {
    let operations = json!([{ "op": "table.delete", "id": "users" }]);
    let before = shop().digest(operations.clone());
    for new_content in [
        json!({ "op": "column.add", "table_id": "users",
            "column": { "id": "users-age", "name": "age" } }),
        json!({ "op": "index.add", "table_id": "users", "index": { "id": "by-email",
            "name": "by_email", "kind": "index", "method": null,
            "parts": [{ "column_id": "users-email", "order": "asc" }], "comment": "" } }),
        // A line to the table goes with it.
        json!({ "op": "relationship.add", "relationship": { "id": "paid-by", "kind": "many_to_one",
            "from": { "table_id": "orders", "column_ids": ["orders-id"] },
            "to": { "table_id": "users", "column_ids": ["users-id"] } } }),
    ] {
        let mut session = shop();
        session.apply(json!([new_content]));
        assert_ne!(
            session.digest(operations.clone()),
            before,
            "{new_content} is lost unseen"
        );
    }
}
