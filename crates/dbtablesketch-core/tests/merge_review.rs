//! `merge.review` (PG-19, D33) on the shared cases (`packages/core-protocol/fixtures/merge/`): what a
//! merge takes from the other file, what it asks, when it is refused, and that it changes nothing.

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A fixed clock and zero random bytes: a review needs neither.
struct FixedEnvironment;

impl CoreEnvironment for FixedEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_798_761_600_000
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(0);
    }
}

fn fixtures_folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/core-protocol/fixtures/merge")
}

fn read_fixture(file_name: &str) -> Value {
    let path = fixtures_folder().join(file_name);
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_str(&text).expect("a fixture is JSON")
}

/// Every case with its name, sorted.
fn cases() -> Vec<(String, Value)> {
    let mut names: Vec<String> = fs::read_dir(fixtures_folder())
        .expect("the cases can be listed")
        .filter_map(|entry| {
            let file_name = entry.expect("a fixture entry").file_name();
            let name = file_name.to_string_lossy().into_owned();
            (name.ends_with(".json") && name != "base.dbts.json").then_some(name)
        })
        .collect();
    names.sort();
    let named = names.into_iter().map(|name| {
        let case = read_fixture(&name);
        (name, case)
    });
    named.collect()
}

/// The document after the steps of one side.
fn after_steps(base: &Value, steps: &Value) -> Value {
    let mut document = base.clone();
    for step in steps.as_array().expect("a list of steps") {
        let pointer = step[1].as_str().expect("a pointer");
        let (parent, key) = pointer.rsplit_once('/').expect("a place in the document");
        let parent = document
            .pointer_mut(parent)
            .unwrap_or_else(|| panic!("{pointer} is in the document"));
        match (step[0].as_str(), parent) {
            (Some("set"), parent) if parent.is_object() => parent[key] = step[2].clone(),
            (Some("set"), Value::Array(items)) => {
                items[key.parse::<usize>().expect("a position")] = step[2].clone();
            }
            (Some("add"), Value::Array(items)) => {
                items.insert(key.parse().expect("a position"), step[2].clone());
            }
            (Some("remove"), Value::Array(items)) => {
                items.remove(key.parse().expect("a position"));
            }
            (Some("remove"), Value::Object(fields)) => {
                fields.remove(key).expect("a field to remove");
            }
            _ => panic!("no such step: {step}"),
        }
    }
    document
}

fn marker_of(document: &Value) -> Value {
    Bytes::marker_of(document.to_string().as_bytes())
}

/// Sends one request and returns every message it caused, the response last.
fn send(core: &mut Core, request_type: &str, payload: Value) -> Vec<Value> {
    let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
    core.handle_message(&request, &mut FixedEnvironment)
}

/// A core with `mine` open.
fn core_with(mine: &Value) -> Core {
    let mut core = Core::new("0.0.0");
    let messages = send(&mut core, "open", json!({ "bytes": marker_of(mine) }));
    let response = messages.last().expect("a response");
    assert_eq!(response["ok"], json!(true), "{}", response["error"]);
    core
}

/// The response to a review of the three documents.
fn review(base: &Value, mine: &Value, other: &Value) -> Value {
    let payload = json!({ "base": marker_of(base), "other": marker_of(other) });
    let mut messages = send(&mut core_with(mine), "merge.review", payload);
    assert_eq!(messages.len(), 1, "a review announces nothing");
    messages.remove(0)
}

// AC: PG-19.2
// AC: PG-19.3
#[test]
fn every_case_gives_the_expected_answer() {
    let base = read_fixture("base.dbts.json");
    let cases = cases();
    assert!(cases.len() >= 40, "the cases are missing");
    for (name, case) in cases {
        let mine = after_steps(&base, &case["mine"]);
        let other = after_steps(&base, &case["other"]);
        let response = review(&base, &mine, &other);
        if let Some(reason) = case.get("refused") {
            assert_eq!(response["error"]["code"], "merge_refused", "{name}");
            assert_eq!(response["error"]["details"]["reason"], *reason, "{name}");
            continue;
        }
        // As text, with numbers as JavaScript writes them: 1 in a file is 1.0 in the core.
        assert_eq!(
            write_compact_json(&response["result"]),
            write_compact_json(&case["answer"]),
            "{name}"
        );
    }
}

// AC: PG-19.3
#[test]
fn the_other_side_sees_the_same_conflicts() {
    let base = read_fixture("base.dbts.json");
    for (name, case) in cases() {
        if case.get("refused").is_some() {
            continue;
        }
        let mine = after_steps(&base, &case["mine"]);
        let other = after_steps(&base, &case["other"]);
        let swapped = review(&base, &other, &mine);
        // Names are those of the side that asks, so they are not compared.
        let seen = |conflict: &Value, mine: &str, other: &str| {
            let deleted_by = match conflict["deleted_by"].as_str() {
                Some("mine") => mine,
                Some(_) => other,
                None => "",
            };
            write_compact_json(&json!([
                conflict["key"],
                conflict["before"],
                conflict[mine],
                conflict[other],
                deleted_by,
                conflict["also"],
            ]))
        };
        let conflicts = |answer: &Value, mine: &str, other: &str| -> Vec<String> {
            let conflicts = answer["conflicts"].as_array().expect("conflicts");
            conflicts
                .iter()
                .map(|conflict| seen(conflict, mine, other))
                .collect()
        };
        assert_eq!(
            conflicts(&swapped["result"], "other", "mine"),
            conflicts(&case["answer"], "mine", "other"),
            "{name}"
        );
    }
}

// AC: PG-19.3
#[test]
fn a_review_leaves_the_document_its_history_and_its_revision_as_they_are() {
    let base = read_fixture("base.dbts.json");
    let case = read_fixture("table-both-sides.json");
    let other = after_steps(&base, &case["other"]);
    let mut core = core_with(&base);
    send(
        &mut core,
        "apply",
        json!({
            "label": "Rename",
            "merge_key": null,
            "ops": [{ "op": "table.update", "id": "t-users", "set": { "name": "people" } }],
        }),
    );
    let serialize = json!({ "format": "dbtablesketch", "mark_saved": false });
    let saved_before = send(&mut core, "serialize", serialize.clone());
    let payload = json!({ "base": marker_of(&base), "other": marker_of(&other) });
    let reviewed = send(&mut core, "merge.review", payload.clone());
    assert_eq!(reviewed.len(), 1, "a review announces nothing");
    let conflicts = &reviewed[0]["result"]["conflicts"];
    assert_eq!(conflicts[0]["key"], "table t-users name");
    assert_eq!(reviewed[0]["revision"], saved_before[0]["revision"]);
    assert_eq!(
        send(&mut core, "merge.review", payload)[0]["result"],
        reviewed[0]["result"],
        "the same three documents give the same keys"
    );
    assert_eq!(send(&mut core, "serialize", serialize), saved_before);
    let undone = send(&mut core, "undo", json!({}));
    assert_eq!(undone.last().expect("a response")["ok"], json!(true));
}

#[test]
fn a_review_needs_an_open_document_and_both_files() {
    let base = read_fixture("base.dbts.json");
    let error_code = |core: &mut Core, payload: Value| {
        let messages = send(core, "merge.review", payload);
        messages.last().expect("a response")["error"]["code"].clone()
    };
    let payload = json!({ "base": marker_of(&base), "other": marker_of(&base) });
    assert_eq!(error_code(&mut Core::new("0.0.0"), payload), "no_document");
    let without_base = json!({ "other": marker_of(&base) });
    assert_eq!(
        error_code(&mut core_with(&base), without_base),
        "invalid_request"
    );
}
