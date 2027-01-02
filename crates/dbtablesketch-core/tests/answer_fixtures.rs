//! What a chat answers with (AI-10.2, `packages/core-protocol/fixtures/answers/`), through
//! `patch.review`: the operations and the example that the copied text shows run on the schema they
//! are written for, and each golden answer does on the online shop what its entry in `answers.json`
//! says, or fails where it says so. That they fit the published contract, and that the text has
//! these very samples, is `answer-text.test.ts` in the protocol package.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

const DIALECTS: [&str; 5] = ["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"];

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
        Self {
            core: Core::new("0.0.0"),
            environment: CountingEnvironment { next_number: 0 },
        }
    }

    fn send(&mut self, request_type: &str, payload: &Value) -> Value {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        self.core
            .handle_message(&request, &mut self.environment)
            .pop()
            .expect("a response")
    }

    fn call(&mut self, request_type: &str, payload: &Value) -> Value {
        let response = self.send(request_type, payload);
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn review(&mut self, operations: &[Value]) -> Value {
        let payload = json!({ "ops": operations, "gives_ids": true, "snap_step": 20 });
        self.send("patch.review", &payload)
    }
}

fn fixture_path(relative_path: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures")
        .join(relative_path)
}

fn read_text(relative_path: &str) -> String {
    let path = fixture_path(relative_path);
    fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

fn read_json(relative_path: &str) -> Value {
    serde_json::from_str(&read_text(relative_path)).expect("a fixture is JSON")
}

fn list<'value>(value: &'value Value, name: &str) -> &'value Vec<Value> {
    value[name]
        .as_array()
        .unwrap_or_else(|| panic!("{name} is a list in {value}"))
}

/// How many entries of the review's list there are of each kind.
fn kind_counts(review: &Value, list_name: &str) -> BTreeMap<String, u64> {
    let mut counts = BTreeMap::new();
    for entry in list(review, list_name) {
        let kind = entry["kind"].as_str().expect("an entry has a kind");
        *counts.entry(kind.to_owned()).or_default() += 1;
    }
    counts
}

/// The operations of every JSON code block, in their order.
fn operations_of(answer: &str) -> Vec<Value> {
    answer
        .split("```json\n")
        .skip(1)
        .flat_map(|rest| {
            let (block, _) = rest.split_once("\n```").expect("a code block ends");
            let patch: Value = serde_json::from_str(block).expect("a code block is JSON");
            list(&patch, "ops").clone()
        })
        .collect()
}

// AC: AI-10.2
#[test]
fn every_operation_and_the_example_of_the_text_run_on_their_schema() {
    for dialect in DIALECTS {
        let explained = read_json(&format!("answers/explained/{dialect}.json"));
        let mut session = Session::new();
        session.call("new", &json!({ "name": "Shop", "dialect": dialect }));
        session.call(
            "apply",
            &json!({ "label": "Shop", "merge_key": null, "ops": explained["diagram"] }),
        );
        let samples = list(&explained, "operations")
            .iter()
            .map(std::slice::from_ref);
        let example = list(&explained["example"], "ops").as_slice();
        for operations in samples.chain([example]) {
            let place = format!("{dialect}: {}", json!(operations));
            let response = session.review(operations);
            assert_eq!(response["ok"], json!(true), "{place}: {response}");
            let review = &response["result"];
            let change_count: usize = ["added", "changed", "removed", "layout_changes"]
                .map(|name| list(review, name).len())
                .into_iter()
                .chain(
                    ["added", "changed", "removed"]
                        .map(|name| list(&review["schemas"], name).len()),
                )
                .sum();
            assert!(change_count > 0, "{place} changes something");
            assert_eq!(review["new_issues"]["errors"], json!([]), "{place}");
        }
    }
}

// AC: AI-10.2
#[test]
fn every_golden_answer_does_what_its_entry_says() {
    let fixtures = read_json("answers/answers.json");
    let mut reviewed_count = 0;
    for fixture in fixtures.as_array().expect("a list of answers") {
        // The others hold no patch that a core could be asked about.
        let is_refused = fixture["problem"] == "refused";
        if !is_refused && !fixture["problem"].is_null() {
            continue;
        }
        let file = fixture["file"].as_str().expect("an entry has a file");
        let operations = operations_of(&read_text(&format!("answers/{file}")));
        for dialect in list(fixture, "dialects") {
            let dialect = dialect.as_str().expect("a dialect");
            let place = format!("{file} on {dialect}");
            let shop = fs::read(fixture_path(&format!("online-shop/{dialect}.dbts.json")))
                .expect("the online shop");
            let mut session = Session::new();
            session.call("open", &json!({ "bytes": Bytes(shop).into_json() }));
            let response = session.review(&operations);
            reviewed_count += 1;
            if is_refused {
                assert_eq!(response["ok"], json!(false), "{place}: {response}");
                let error = &response["error"];
                assert_eq!(error["code"], fixture["code"], "{place}: {error}");
                assert_eq!(
                    error["details"]["op_index"], fixture["op_index"],
                    "{place}: {error}"
                );
                continue;
            }
            assert_eq!(response["ok"], json!(true), "{place}: {response}");
            let review = &response["result"];
            for list_name in ["added", "changed", "removed"] {
                assert_eq!(
                    json!(kind_counts(review, list_name)),
                    fixture[list_name],
                    "{place}: {list_name}"
                );
            }
            assert_eq!(review["new_issues"]["errors"], json!([]), "{place}");
        }
    }
    assert_eq!(reviewed_count, 55, "every answer in each of its dialects");
}
