//! The shared cases of a merge (`packages/core-protocol/fixtures/merge/`) and a core to run them in.

use std::fs;
use std::path::{Path, PathBuf};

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

pub fn fixtures_folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/core-protocol/fixtures/merge")
}

pub fn read_fixture(file_name: &str) -> Value {
    let path = fixtures_folder().join(file_name);
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_str(&text).expect("a fixture is JSON")
}

/// Every case with its name, sorted.
#[allow(dead_code)]
pub fn cases() -> Vec<(String, Value)> {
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
#[allow(dead_code)]
pub fn after_steps(base: &Value, steps: &Value) -> Value {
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

#[allow(dead_code)]
pub fn marker_of(document: &Value) -> Value {
    Bytes::marker_of(document.to_string().as_bytes())
}

/// Sends one request and returns every message it caused, the response last.
pub fn send(core: &mut Core, request_type: &str, payload: Value) -> Vec<Value> {
    let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
    core.handle_message(&request, &mut FixedEnvironment)
}

/// A core with `mine` open.
#[allow(dead_code)]
pub fn core_with(mine: &Value) -> Core {
    let mut core = Core::new("0.0.0");
    let messages = send(&mut core, "open", json!({ "bytes": marker_of(mine) }));
    let response = messages.last().expect("a response");
    assert_eq!(response["ok"], json!(true), "{}", response["error"]);
    core
}

/// The open diagram as its file has it.
#[allow(dead_code)]
pub fn saved_text(core: &mut Core) -> String {
    let payload = json!({ "format": "dbtablesketch", "mark_saved": false });
    let saved = send(core, "serialize", payload);
    let bytes = &saved.last().expect("a response")["result"]["bytes"];
    let bytes: Bytes = serde_json::from_value(bytes.clone()).expect("the bytes of a file");
    String::from_utf8(bytes.0).expect("text")
}
