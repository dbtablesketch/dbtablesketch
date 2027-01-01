//! `merge.apply` (PG-19, D33): the merge as one undo step, and nothing at all when it fails.

use dbtablesketch_core::Core;
use serde_json::{Value, json};

mod merge_cases;

use merge_cases::{after_steps, core_with, marker_of, read_fixture, saved_text, send};

const LABEL: &str = "Merge changes from orders.dbts.json";

/// The open diagram of a case, already changed once so that its `meta` is of this session, and the
/// payload of a merge with the case's other file, where `side` is taken for the keys.
fn open_case(name: &str, keys: &[&str], side: &str) -> (Core, Value) {
    let base = read_fixture("base.dbts.json");
    let case = read_fixture(name);
    let mut core = core_with(&after_steps(&base, &case["mine"]));
    let rename = json!({
        "label": "Rename",
        "merge_key": null,
        "ops": [{ "op": "diagram.update", "set": { "description": "Of this session" } }],
    });
    assert_eq!(response(&mut core, "apply", rename)["ok"], json!(true));
    let mut choices = json!({});
    for key in keys {
        choices[*key] = side.into();
    }
    let payload = json!({
        "base": marker_of(&base),
        "other": marker_of(&after_steps(&base, &case["other"])),
        "choices": choices,
        "label": LABEL,
    });
    (core, payload)
}

fn response(core: &mut Core, request_type: &str, payload: Value) -> Value {
    let mut messages = send(core, request_type, payload);
    messages.pop().expect("a response")
}

fn event<'messages>(messages: &'messages [Value], name: &str) -> &'messages Value {
    let mut events = messages.iter();
    let event = events.find(|message| message["event"] == name);
    &event.unwrap_or_else(|| panic!("no {name} event"))["payload"]
}

// AC: PG-19.5
#[test]
fn a_merge_is_one_undo_step_that_gives_back_the_very_text() {
    let keys = ["table t-posts deleted"];
    for side in ["mine", "other"] {
        let (mut core, payload) = open_case("table-deleted.json", &keys, side);
        let before = saved_text(&mut core);
        let messages = send(&mut core, "merge.apply", payload);
        let answer = messages.last().expect("a response");
        assert_eq!(answer["ok"], json!(true), "{}", answer["error"]);
        assert_eq!(answer["result"]["revision"], json!(2));
        assert_eq!(event(&messages, "history")["undo_label"], LABEL);
        let merged = saved_text(&mut core);
        assert_eq!(merged == before, side == "mine");

        let undone = send(&mut core, "undo", json!({}));
        assert_eq!(event(&undone, "history")["undo_label"], "Rename");
        assert_eq!(event(&undone, "history")["redo_label"], LABEL);
        assert_eq!(saved_text(&mut core), before);
        send(&mut core, "redo", json!({}));
        assert_eq!(saved_text(&mut core), merged);
    }
}

// AC: PG-19.5
#[test]
fn the_canvas_is_told_what_changed_and_nothing_else() {
    let (mut core, payload) = open_case("rule-group-deleted-new-table.json", &[GROUP], "other");
    let messages = send(&mut core, "merge.apply", payload);
    let changed = event(&messages, "changed");
    assert_eq!(changed["schema_changed"], json!(true));
    assert_eq!(changed["removed"], json!(["g-content"]));
    let ids = changed["ids"].as_array().expect("ids");
    // The tables that were in the group and the note with another text, but not the table beside them.
    for id in ["t-posts", "t-tags", "n-todo"] {
        assert!(ids.contains(&id.into()), "{id} in {ids:?}");
    }
    assert!(!ids.contains(&"t-users".into()), "{ids:?}");
}

const GROUP: &str = "group g-content deleted";

// AC: PG-19.3
#[test]
fn a_merge_that_fails_changes_nothing() {
    let (mut core, payload) = open_case("rule-group-deleted.json", &[GROUP], "mine");
    let before = saved_text(&mut core);
    let revision = response(&mut core, "stats", json!({}))["revision"].clone();
    let with = |field: &str, value: Value| {
        let mut payload = payload.clone();
        payload[field] = value;
        payload
    };
    let other_diagram = {
        let mut document = read_fixture("base.dbts.json");
        document["id"] = "d-shop".into();
        marker_of(&document)
    };
    let choices = [
        json!({}),
        json!({ GROUP: "theirs" }),
        json!({ GROUP: null }),
        json!({ GROUP: "mine", "table t-users name": "mine" }),
        json!({ "table t-users name": "mine" }),
        json!(["mine"]),
    ];
    let mut failures: Vec<(Value, &str)> = choices
        .into_iter()
        .map(|choices| (with("choices", choices), "invalid_request"))
        .collect();
    failures.push((with("label", Value::Null), "invalid_request"));
    failures.push((with("base", Value::Null), "invalid_request"));
    failures.push((with("other", other_diagram), "merge_refused"));
    for (payload, code) in failures {
        let messages = send(&mut core, "merge.apply", payload);
        assert_eq!(messages.len(), 1, "a merge that fails announces nothing");
        assert_eq!(messages[0]["error"]["code"], code);
    }
    assert_eq!(saved_text(&mut core), before);
    assert_eq!(
        response(&mut core, "stats", json!({}))["revision"],
        revision
    );
    assert_eq!(
        response(&mut core, "merge.apply", payload)["ok"],
        json!(true)
    );
}

// AC: PG-19.8
#[test]
fn a_locked_diagram_takes_no_merge() {
    let base = read_fixture("base.dbts.json");
    let mut locked = base.clone();
    locked["settings"]["locked"] = true.into();
    let files = json!({ "base": marker_of(&base), "other": marker_of(&base) });
    let mut core = core_with(&locked);
    assert_eq!(
        response(&mut core, "merge.review", files.clone())["ok"],
        json!(true)
    );
    let mut payload = files;
    payload["choices"] = json!({});
    payload["label"] = LABEL.into();
    let refused = response(&mut core, "merge.apply", payload);
    assert_eq!(refused["error"]["code"], "locked");
}
