//! What `patch.review` lists beside `diff`'s three lists: named schemas, layout changes, issues and
//! what was edited since. Nothing a patch can do stays unseen (PR-03.5).

use std::fs;
use std::path::Path;

use dbtablesketch_core::editing::{REFUSED_IN_PROPOSALS, REFUSED_OPERATIONS};
use dbtablesketch_core::operations::OPERATION_TYPES;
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

    fn review(&mut self, operations: Value) -> Value {
        self.call("patch.review", json!({ "ops": operations }))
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

fn list<'value>(value: &'value Value, name: &str) -> &'value Vec<Value> {
    value[name]
        .as_array()
        .unwrap_or_else(|| panic!("{name} is a list in {value}"))
}

/// Each layout change as `id change`.
fn layout_changes(answer: &Value) -> Vec<String> {
    let text = |entry: &Value, field: &str| entry[field].as_str().expect("a text").to_string();
    list(answer, "layout_changes")
        .iter()
        .map(|entry| format!("{} {}", text(entry, "id"), text(entry, "change")))
        .collect()
}

fn issue_codes(issues: &Value) -> Vec<String> {
    let errors = list(issues, "errors").iter();
    errors
        .chain(list(issues, "warnings"))
        .map(|issue| issue["code"].as_str().expect("a code").to_string())
        .collect()
}

/// The shared valid patch of an operation: what comes before it, and the operation.
fn patch_of(operation_name: &str) -> (Vec<Value>, Value) {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/schema-patch/valid")
        .join(format!("{operation_name}.json"));
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{operation_name} needs a valid patch: {error}"));
    let patch: Value = serde_json::from_str(&text).expect("a patch is JSON");
    let mut operations = list(&patch, "ops").clone();
    let operation = operations.pop().expect("a patch has operations");
    assert_eq!(operation["op"], json!(operation_name));
    (operations, operation)
}

// AC: PR-03.5
#[test]
fn every_operation_a_proposal_may_hold_is_listed() {
    let mut unseen = Vec::new();
    for operation_name in OPERATION_TYPES {
        if REFUSED_OPERATIONS.contains(&operation_name)
            || REFUSED_IN_PROPOSALS.contains(&operation_name)
        {
            continue;
        }
        let (before, operation) = patch_of(operation_name);
        let answer = Session::with(&before).review(json!([operation]));
        let mut counts = Vec::new();
        for (lists, prefix) in [(&answer, ""), (&answer["schemas"], "schemas.")] {
            for name in ["added", "changed", "removed"] {
                counts.push((format!("{prefix}{name}"), list(lists, name).len()));
            }
        }
        counts.push((
            "layout_changes".into(),
            list(&answer, "layout_changes").len(),
        ));
        counts.retain(|(_, count)| *count > 0);
        println!("{operation_name}: {counts:?}");
        if counts.is_empty() {
            unseen.push(operation_name);
        }
    }
    assert!(unseen.is_empty(), "nothing is listed for {unseen:?}");
}

// AC: PR-03.5
#[test]
fn named_schemas_have_lists_of_their_own() {
    let mut session = shop();
    let answer = session.review(json!([
        { "op": "schema.add", "schema": { "id": "staff", "name": "staff" } },
        { "op": "schema.update", "id": "sales", "set": { "name": "orders" } },
    ]));
    assert_eq!(
        answer["schemas"],
        json!({
            "added": [{ "kind": "schema", "id": "staff", "name": "staff" }],
            "changed": [{ "kind": "schema", "id": "sales", "name": "orders",
                "changes": [{ "field": "name", "before": "sales", "after": "orders" }] }],
            "removed": [],
        })
    );
    for name in ["added", "changed", "removed", "layout_changes"] {
        assert_eq!(answer[name], json!([]), "{name}");
    }
    let deleted = session.review(json!([{ "op": "schema.delete", "id": "sales" }]));
    assert_eq!(
        deleted["schemas"]["removed"],
        json!([{ "kind": "schema", "id": "sales", "name": "sales" }])
    );
}

// AC: PR-03.4
#[test]
fn each_change_of_looks_is_one_entry() {
    let route = json!({ "from_side": "left", "to_side": "right", "vertical_xs": [200, 260],
        "horizontal_ys": [140] });
    let answer = shop().review(json!([
        { "op": "layout.move", "moves": [{ "id": "users", "x": 40, "y": 80 }, { "id": "todo", "x": 0, "y": 600 }] },
        { "op": "layout.resize", "id": "todo", "width": 320, "height": 180 },
        { "op": "layout.collapse", "ids": ["orders"], "collapsed": true },
        { "op": "layout.lock", "ids": ["orders"], "locked": true },
        { "op": "layout.route", "id": "orders-users", "route": route },
        { "op": "objects.recolor", "ids": ["users", "orders-users", "people"], "color": "#22c55e" },
        { "op": "note.update", "id": "todo", "set": { "color": "green", "font_size": "xl" } },
        { "op": "group.move", "id": "buying", "index": 0 },
    ]));
    assert_eq!(
        layout_changes(&answer),
        [
            "users position",
            "users color",
            "orders collapsed",
            "orders locked",
            "orders-users line",
            "orders-users color",
            "people color",
            "people order",
            "todo position",
            "todo size",
            "todo color",
            "todo font_size",
        ]
    );
    for name in ["added", "changed", "removed"] {
        assert_eq!(answer[name], json!([]), "{name}");
    }
}

// AC: PR-03.4
#[test]
fn what_the_patch_makes_or_removes_is_no_layout_change() {
    let answer = shop().review(json!([
        { "op": "table.add", "table": { "id": "new", "name": "items", "color": "#22c55e" } },
        { "op": "note.delete", "id": "todo" },
        { "op": "group.delete", "id": "buying", "members": "keep_members" },
    ]));
    assert_eq!(answer["layout_changes"], json!([]));
}

// AC: PR-03.5
#[test]
fn a_moved_index_names_its_table() {
    let mut session = shop();
    let index = |id: &str| {
        json!({ "op": "index.add", "table_id": "users", "index": { "id": id, "name": id,
        "kind": "index", "method": null, "parts": [{ "column_id": "users-email", "order": "asc" }],
        "comment": "" } })
    };
    session.apply(json!([index("first"), index("second"), index("third")]));
    let answer = session.review(json!([{ "op": "index.move", "id": "first", "index": 2 }]));
    assert_eq!(
        answer["layout_changes"],
        json!([{ "kind": "index", "id": "first", "table_id": "users", "name": "first", "change": "order" }])
    );
    // A new index at the top moves none of the others.
    let mut at_the_top = index("new");
    at_the_top["index"]["id"] = json!("new");
    let added =
        session.review(json!([at_the_top, { "op": "index.move", "id": "new", "index": 0 }]));
    assert_eq!(added["layout_changes"], json!([]));
}

#[test]
fn issues_are_compared_by_code_and_objects() {
    let mut session = shop();
    session.apply(json!([{ "op": "table.add", "table": { "id": "loose", "name": "loose" } }]));
    let answer = session.review(json!([
        // Its message has the new name, but it is the issue that was there.
        { "op": "table.update", "id": "loose", "set": { "name": "free" } },
        { "op": "table.update", "id": "orders", "set": { "name": "users" } },
    ]));
    assert_eq!(issue_codes(&answer["new_issues"]), ["duplicate_table_name"]);
    assert_eq!(issue_codes(&answer["solved_issues"]), [""; 0]);

    let solved = session.review(json!([{ "op": "table.delete", "id": "loose" }]));
    assert_eq!(issue_codes(&solved["new_issues"]), [""; 0]);
    let warnings = list(&solved["solved_issues"], "warnings");
    assert!(
        warnings
            .iter()
            .any(|issue| issue["code"] == "table_without_primary_key"
                && issue["object_ids"] == json!(["loose"])),
        "{solved}"
    );
}

/// The lists of a review, as a proposal keeps them.
fn listed_changes(answer: &Value) -> Value {
    json!({ "added": answer["added"], "changed": answer["changed"],
        "removed": answer["removed"], "schemas": answer["schemas"] })
}

// AC: PR-05.3
#[test]
fn only_what_somebody_changed_after_the_first_review_is_edited_since() {
    let mut session = shop();
    let operations = json!([
        { "op": "table.update", "id": "users", "set": { "name": "people", "comment": "Who buys" } },
        { "op": "table.update", "id": "orders", "set": { "comment": "Every order" } },
        { "op": "column.move", "id": "users-email", "index": 0 },
        { "op": "schema.update", "id": "sales", "set": { "name": "selling" } },
    ]);
    let first = session.review(operations.clone());
    assert_eq!(first["edited_since"], json!([]), "without first_changes");
    let first_changes = listed_changes(&first);
    let review_again = |session: &mut Session| {
        let payload = json!({ "ops": operations, "first_changes": first_changes });
        session.call("patch.review", payload)["edited_since"].clone()
    };
    assert_eq!(review_again(&mut session), json!([]));

    // Neither a place nor a new column is a value the patch was written for.
    session.apply(json!([
        { "op": "layout.move", "moves": [{ "id": "users", "x": 40, "y": 80 }] },
        { "op": "column.add", "table_id": "users", "column": { "id": "users-age", "name": "age" } },
    ]));
    assert_eq!(review_again(&mut session), json!([]));

    session.apply(json!([
        { "op": "table.update", "id": "users", "set": { "name": "accounts" } },
        { "op": "schema.update", "id": "sales", "set": { "name": "shop" } },
    ]));
    assert_eq!(
        review_again(&mut session),
        json!([
            { "kind": "table", "id": "users", "name": "accounts",
                "changes": [{ "field": "name", "before": "users", "now": "accounts" }] },
            { "kind": "schema", "id": "sales", "name": "shop",
                "changes": [{ "field": "name", "before": "sales", "now": "shop" }] },
        ])
    );
}

// AC: PR-05.3
#[test]
fn a_replaced_and_a_removed_value_have_what_they_were_are_and_would_be() {
    let mut session = shop();
    let default_of = |value: &str| json!({ "kind": "string", "value": value });
    session.apply(json!([
        { "op": "column.update", "id": "users-email", "set": { "default": default_of("none") } },
    ]));
    let operations = json!([
        { "op": "table.update", "id": "orders", "set": { "comment": "Every order" } },
        { "op": "column.update", "id": "users-email", "set": { "default": null } },
    ]);
    let first_changes = listed_changes(&session.review(operations.clone()));
    let review_again = |session: &mut Session| {
        let payload = json!({ "ops": operations, "first_changes": first_changes });
        session.call("patch.review", payload)
    };

    // Everything else, in the same objects too, in others and in the layout, gives no label.
    session.apply(json!([
        { "op": "table.update", "id": "orders", "set": { "name": "purchases" } },
        { "op": "column.update", "id": "users-email", "set": { "name": "address", "unique": true } },
        { "op": "column.add", "table_id": "orders", "column": { "id": "orders-day", "name": "day" } },
        { "op": "note.update", "id": "todo", "set": { "content": "Nothing" } },
    ]));
    session.apply(json!([
        { "op": "layout.move", "moves": [{ "id": "orders", "x": 800, "y": 80 }] },
        { "op": "layout.collapse", "ids": ["users"], "collapsed": true },
        { "op": "objects.recolor", "ids": ["users", "orders"], "color": "#22c55e" },
    ]));
    assert_eq!(review_again(&mut session)["edited_since"], json!([]));

    session.apply(json!([
        { "op": "table.update", "id": "orders", "set": { "comment": "Since May" } },
        { "op": "column.update", "id": "users-email", "set": { "default": default_of("unknown") } },
    ]));
    let review = review_again(&mut session);
    assert_eq!(
        review["edited_since"],
        json!([
            { "kind": "column", "id": "users-email", "table_id": "users", "name": "address",
                "changes": [{ "field": "default", "before": default_of("none"),
                    "now": default_of("unknown") }] },
            { "kind": "table", "id": "orders", "name": "purchases",
                "changes": [{ "field": "comment", "before": "", "now": "Since May" }] },
        ])
    );
    // What is proposed is in the change itself.
    let proposed = |id: &str| {
        let change = list(&review, "changed")
            .iter()
            .find(|entry| entry["id"] == id);
        change.expect("the change is listed")["changes"].clone()
    };
    assert_eq!(
        proposed("orders"),
        json!([{ "field": "comment", "before": "Since May", "after": "Every order" }])
    );
    assert_eq!(
        proposed("users-email"),
        json!([{ "field": "default", "before": default_of("unknown"), "after": null }])
    );

    // The label goes when the value is the one it was.
    session.apply(json!([
        { "op": "table.update", "id": "orders", "set": { "comment": "" } },
        { "op": "column.update", "id": "users-email", "set": { "default": default_of("none") } },
    ]));
    assert_eq!(review_again(&mut session)["edited_since"], json!([]));
}

#[test]
fn first_changes_that_are_no_lists_are_refused() {
    let operations = json!([{ "op": "table.delete", "id": "users" }]);
    let payload = json!({ "ops": operations, "first_changes": "none" });
    let response = shop().send("patch.review", payload);
    assert_eq!(response["error"]["code"], json!("invalid_request"));
}
