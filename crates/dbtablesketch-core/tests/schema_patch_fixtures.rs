//! The shared patches (`packages/core-protocol/fixtures/schema-patch/`) against `patch.apply`: it
//! takes every valid one and refuses every invalid one (AL-03.3). The published contract is held to
//! the same files by `schema-patch-contract.test.ts` in the protocol package.
//!
//! `VALID_SCHEMA_PATCHES` names another folder of valid patches, for the ones of the last stable
//! release (`scripts/ci/stable-patch-fixtures.ts`, AL-03.5).

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::editing::REFUSED_OPERATIONS;
use dbtablesketch_core::operations::{OPERATION_TYPES, OperationPayload};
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

/// A shared patch: its file's name without `.json`, and its operations.
struct PatchFixture {
    name: String,
    operations: Vec<Value>,
}

fn fixture_folder(kind: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/schema-patch")
        .join(kind)
}

fn read_fixtures(folder: &Path) -> Vec<PatchFixture> {
    let entries = fs::read_dir(folder)
        .unwrap_or_else(|error| panic!("{} can be listed: {error}", folder.display()));
    let mut fixtures: Vec<PatchFixture> = entries
        .map(|entry| entry.expect("a file of the folder").path())
        .map(|path| {
            let text = fs::read_to_string(&path).expect("a fixture can be read");
            let patch: Value = serde_json::from_str(&text).expect("a fixture is JSON");
            let operations = patch["ops"].as_array().expect("a fixture has ops");
            PatchFixture {
                name: path
                    .file_stem()
                    .expect("a file name")
                    .to_string_lossy()
                    .into(),
                operations: operations.clone(),
            }
        })
        .collect();
    fixtures.sort_by(|first, second| first.name.cmp(&second.name));
    assert!(!fixtures.is_empty(), "{} has patches", folder.display());
    fixtures
}

/// What `patch.apply` answers for the operations on a new MySQL diagram.
fn apply_patch(operations: &[Value]) -> Value {
    let mut core = Core::new("0.0.0");
    let mut environment = CountingEnvironment { next_number: 0 };
    let mut send = |request_type: &str, payload: Value| {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        core.handle_message(&request, &mut environment)
            .pop()
            .expect("a response")
    };
    let created = send("new", json!({ "name": "Patch", "dialect": "mysql" }));
    assert_eq!(created["ok"], json!(true), "{created}");
    send(
        "patch.apply",
        json!({ "ops": operations, "label": "Open the link" }),
    )
}

// AC: AL-03.3
// AC: AL-03.5
#[test]
fn every_valid_patch_is_taken() {
    let folder = std::env::var_os("VALID_SCHEMA_PATCHES")
        .map_or_else(|| fixture_folder("valid"), PathBuf::from);
    for fixture in read_fixtures(&folder) {
        let answer = apply_patch(&fixture.operations);
        assert_eq!(answer["ok"], json!(true), "{}: {answer}", fixture.name);
    }
}

// AC: AL-03.3
#[test]
fn every_operation_a_patch_may_hold_has_a_valid_patch() {
    let fixtures = read_fixtures(&fixture_folder("valid"));
    for operation_name in OPERATION_TYPES {
        let has_patch = fixtures.iter().any(|fixture| {
            fixture.name == operation_name
                && fixture
                    .operations
                    .iter()
                    .any(|operation| operation["op"] == operation_name)
        });
        let is_refused = REFUSED_OPERATIONS.contains(&operation_name);
        assert_ne!(has_patch, is_refused, "{operation_name}");
    }
}

/// The last operation of an invalid patch is what is wrong with it, and the only thing.
// AC: AL-03.3
#[test]
fn every_invalid_patch_is_refused_for_its_last_operation() {
    for fixture in read_fixtures(&fixture_folder("invalid")) {
        let answer = apply_patch(&fixture.operations);
        assert_eq!(answer["ok"], json!(false), "{}: {answer}", fixture.name);
        let (_, others) = fixture.operations.split_last().expect("an operation");
        assert_eq!(
            answer["error"]["details"]["op_index"],
            json!(others.len()),
            "{}: {answer}",
            fixture.name
        );
        if !others.is_empty() {
            let answer = apply_patch(others);
            assert_eq!(answer["ok"], json!(true), "{}: {answer}", fixture.name);
        }
    }
}

/// The JSON pointers of the value and of every value inside it.
fn collect_places(value: &Value, place: &str, places: &mut Vec<String>) {
    places.push(place.to_string());
    match value {
        Value::Object(fields) => {
            for (field, inner) in fields {
                let field = field.replace('~', "~0").replace('/', "~1");
                collect_places(inner, &format!("{place}/{field}"), places);
            }
        }
        Value::Array(items) => {
            for (position, inner) in items.iter().enumerate() {
                collect_places(inner, &format!("{place}/{position}"), places);
            }
        }
        _ => {}
    }
}

/// Every object of the operation, one at a time, with a field nothing knows.
fn with_an_unknown_field(operation: &Value) -> Vec<Value> {
    let mut places = Vec::new();
    collect_places(operation, "", &mut places);
    let changed = places.iter().filter_map(|place| {
        let mut changed = operation.clone();
        let fields = changed.pointer_mut(place)?.as_object_mut()?;
        fields.insert("unexpected".to_string(), json!(true));
        Some(changed)
    });
    changed.collect()
}

/// The operation with one value at a time replaced by one of another type, or left out.
fn with_a_wrong_value(operation: &Value) -> Vec<Value> {
    let mut places = Vec::new();
    collect_places(operation, "", &mut places);
    let mut changed_operations = Vec::new();
    for place in places {
        for replacement in [json!({}), json!(5)] {
            let mut changed = operation.clone();
            *changed.pointer_mut(&place).expect("a place of it") = replacement;
            changed_operations.push(changed);
        }
        let value = operation.pointer(&place).expect("a place of it");
        for field in value
            .as_object()
            .into_iter()
            .flat_map(|fields| fields.keys())
        {
            let mut changed = operation.clone();
            let fields = changed.pointer_mut(&place).and_then(Value::as_object_mut);
            fields.expect("an object").remove(field);
            changed_operations.push(changed);
        }
    }
    changed_operations
}

/// Applies the valid patches with each changed form of the operation they are named after.
/// `check` gets the changed operation and the answer.
fn change_named_operations(change: fn(&Value) -> Vec<Value>, check: fn(&Value, &Value)) {
    for fixture in read_fixtures(&fixture_folder("valid")) {
        let (named, others) = fixture.operations.split_last().expect("an operation");
        let name = named["op"].as_str().expect("an operation's name");
        assert!(
            fixture.name.starts_with(name),
            "{} ends with its operation",
            fixture.name
        );
        for changed in change(named) {
            let mut operations = others.to_vec();
            operations.push(changed.clone());
            check(&changed, &apply_patch(&operations));
        }
    }
}

// AC: AL-03.3
#[test]
fn an_unknown_field_is_refused_wherever_it_is() {
    change_named_operations(with_an_unknown_field, |changed, answer| {
        assert_eq!(answer["ok"], json!(false), "{changed}");
    });
}

/// The contract is made from the types, so what the types refuse the contract refuses.
// AC: AL-03.3
#[test]
fn what_the_operations_types_refuse_the_core_refuses() {
    change_named_operations(with_a_wrong_value, |changed, answer| {
        if serde_json::from_value::<OperationPayload>(changed.clone()).is_err() {
            assert_eq!(answer["ok"], json!(false), "{changed}");
        }
    });
}
