//! A sent patch on a copy of its diagram (PR-01.2, PR-01.3): what is refused and in which words, and that
//! what is stored gives the same diagram with the same ids whenever it runs again.

mod common;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use dbtablesketch_core::editing::{REFUSED_IN_PROPOSALS, REFUSED_OPERATIONS};
use dbtablesketch_core::file_format::{read_document, write_compact_json};
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::diagram_making::patch_input::read_patch;
use dbtablesketch_server::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use dbtablesketch_server::features::proposals::tried_patch::{TriedPatch, try_patch};
use serde_json::{Value, json};

use common::FixedClock;

const PATCH_FIXTURES_PATH: &str = "../../packages/core-protocol/fixtures/schema-patch";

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

/// A core the test asks beside the server's.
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

    fn with_document(document: &str) -> Self {
        let mut session = Self::new();
        let bytes = Bytes::marker_of(document.as_bytes());
        session.call("open", json!({ "bytes": bytes }));
        session
    }

    fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let answer = self
            .core
            .handle_message(&request, &mut self.environment)
            .pop()
            .expect("a response");
        assert_eq!(answer["ok"], json!(true), "{request_type}: {answer}");
        answer["result"].clone()
    }
}

/// The document of a MySQL diagram made by these operations, with their ids.
fn document_of(operations: &[Value]) -> String {
    let mut session = Session::new();
    session.call("new", json!({ "name": "Blog", "dialect": "mysql" }));
    if !operations.is_empty() {
        let payload = json!({ "label": "Blog", "merge_key": null, "ops": operations });
        session.call("apply", payload);
    }
    text_of(&session.call("serialize", json!({ "format": "dbtablesketch" })))
}

fn text_of(answer: &Value) -> String {
    let Bytes(bytes) = Bytes::from_json(&answer["bytes"]).expect("the file's bytes");
    String::from_utf8(bytes).expect("the file is a text")
}

/// The review of stored operations on a document, which gives no ids any more.
fn review_again(document: &str, patch: &str) -> Value {
    let operations: Value = serde_json::from_str(patch).expect("the stored patch is JSON");
    let payload = json!({ "ops": operations, "snap_step": 12 });
    Session::with_document(document).call("patch.review", payload)
}

fn table(id: &str, name: &str, position: (i32, i32)) -> Value {
    json!({ "op": "table.add",
        "position": { "x": position.0, "y": position.1 },
        "table": { "id": id, "name": name,
            "columns": [{ "id": format!("{id}-id"), "name": "id", "primary_key": true }] } })
}

/// Two tables, one of them with a column of an enum, whose ids are not their names.
fn blog() -> String {
    document_of(&[
        json!({ "op": "enum.add", "enum": { "id": "enum-1", "name": "status",
            "values": [{ "name": "draft", "comment": "" }] } }),
        table("table-1", "users", (0, 0)),
        table("table-2", "posts", (480, 0)),
        json!({ "op": "column.add", "table_id": "table-2", "column": { "id": "table-2-status",
            "name": "status", "type": { "enum_id": "enum-1", "array_dims": 0 } } }),
    ])
}

/// What the server makes of the operations, read as a sent patch is.
async fn tried(document: &str, operations: &Value) -> Result<TriedPatch, AppError> {
    tried_within(document, operations, DEFAULT_MAX_DIAGRAM_BYTES).await
}

/// The same on a server that stores documents of up to this many bytes.
async fn tried_within(
    document: &str,
    operations: &Value,
    max_diagram_bytes: usize,
) -> Result<TriedPatch, AppError> {
    let operations = read_patch(json!({ "ops": operations })).expect("a patch");
    try_patch(
        document.to_owned(),
        operations,
        Arc::new(FixedClock::default()),
        max_diagram_bytes,
    )
    .await
}

async fn accepted(document: &str, operations: &Value) -> TriedPatch {
    match tried(document, operations).await {
        Ok(tried) => tried,
        Err(error) => panic!("{operations} is refused: {error:?}"),
    }
}

/// The message and the operation of a patch that is refused with `invalid_schema`.
async fn refused(document: &str, operations: &Value) -> (String, Option<u64>) {
    match tried(document, operations).await {
        Err(AppError::InvalidSchema {
            message,
            operation_index,
            line: None,
            column: None,
        }) => (message.into_owned(), operation_index),
        Err(error) => panic!("{operations} has another error: {error:?}"),
        Ok(_) => panic!("{operations} is not refused"),
    }
}

/// Checks that the last operation is refused in words that name the diagram's objects.
async fn assert_breaks_a_rule(operation: Value, named: &str) {
    let rename = json!({ "op": "table.update", "id": "table-1", "set": { "name": "people" } });
    let (message, operation_index) = refused(&blog(), &json!([rename, operation])).await;
    assert_eq!(operation_index, Some(1), "{message}");
    assert!(message.contains(named), "{message}");
    for id in ["table-1", "table-2", "enum-1"] {
        assert!(!message.contains(id), "{message}");
    }
}

// AC: PR-01.2
#[tokio::test]
async fn pr_01_2_a_second_primary_key_is_refused() {
    let index = json!({ "op": "index.add", "table_id": "table-2", "index": {
        "id": "key", "name": null, "kind": "primary", "method": null,
        "parts": [{ "column_id": "table-2-id", "order": "asc" }], "comment": "" } });
    assert_breaks_a_rule(index, "posts").await;
}

// AC: PR-01.2
#[tokio::test]
async fn pr_01_2_deleting_an_enum_in_use_is_refused() {
    assert_breaks_a_rule(json!({ "op": "enum.delete", "id": "enum-1" }), "status").await;
}

// AC: PR-01.2
#[tokio::test]
async fn pr_01_2_a_relationship_to_a_missing_column_is_refused() {
    let relationship = json!({ "op": "relationship.add", "relationship": {
        "id": "link", "kind": "many_to_one",
        "from": { "table_id": "table-2", "column_ids": ["table-2-id"] },
        "to": { "table_id": "table-1", "column_ids": ["nowhere"] } } });
    assert_breaks_a_rule(relationship, "nowhere").await;
}

// AC: PR-01.2
#[tokio::test]
async fn pr_01_2_a_patch_that_changes_nothing_is_refused() {
    let document = blog();
    for operations in [
        json!([{ "op": "table.update", "id": "table-1", "set": { "name": "users" } }]),
        json!([{ "op": "layout.move", "moves": [{ "id": "table-1", "x": 0, "y": 0 }] }]),
        json!([table("new", "tags", (0, 900)), { "op": "table.delete", "id": "new" }]),
    ] {
        let answer = tried(&document, &operations).await;
        assert!(matches!(answer, Err(AppError::NoChanges)), "{operations}");
    }
}

// AC: PR-01.2
#[tokio::test]
async fn pr_01_2_a_patch_of_the_layout_alone_changes_something() {
    let operations =
        json!([{ "op": "layout.move", "moves": [{ "id": "table-1", "x": 0, "y": 600 }] }]);
    let tried = accepted(&blog(), &operations).await;
    let counts = tried.counts;
    assert_eq!((counts.added, counts.changed, counts.removed), (0, 0, 0));
    assert_eq!(counts.layout, 1);
}

// AC: PR-01.2
#[tokio::test]
async fn pr_01_2_a_long_id_is_quoted_by_its_beginning() {
    let id = "marmalade".repeat(10_000);
    let (message, operation_index) =
        refused(&blog(), &json!([{ "op": "table.delete", "id": id }])).await;
    assert_eq!(operation_index, Some(0));
    assert!(message.contains("marmalade"), "{message}");
    assert!(message.chars().count() < 500, "{message}");
}

#[tokio::test]
async fn a_diagram_of_a_newer_version_takes_no_patch() {
    let mut document: Value = serde_json::from_str(&blog()).expect("a document is JSON");
    document["format_version"] = json!(999);
    let operations = json!([{ "op": "table.delete", "id": "table-1" }]);
    let answer = tried(&document.to_string(), &operations).await;
    assert!(matches!(answer, Err(AppError::FormatTooNew)));
}

/// How a diagram's document is written when it is stored.
fn compact(document: &str) -> String {
    let read = read_document(document.as_bytes()).expect("the document reads");
    write_compact_json(&read.diagram)
}

// AC: AP-10.5
#[tokio::test]
async fn ap_10_5_a_diagram_that_would_be_too_long_with_the_patch_is_refused() {
    let document = compact(&blog());
    let longer = json!([{ "op": "column.add", "table_id": "table-1",
        "column": { "id": "email", "name": "email" } }]);
    let length = compact(&accepted(&document, &longer).await.document).len();
    assert!(length > document.len());
    assert!(tried_within(&document, &longer, length).await.is_ok());
    for max_diagram_bytes in [length - 1, 10] {
        let refused = tried_within(&document, &longer, max_diagram_bytes).await;
        assert!(matches!(refused, Err(AppError::DiagramTooLarge)));
    }
    // One that is too long already can be made shorter.
    let shorter = json!([{ "op": "table.delete", "id": "table-1" }]);
    assert!(tried_within(&document, &shorter, 10).await.is_ok());
}

// AC: AP-10.5
#[tokio::test]
async fn ap_10_5_many_copies_of_a_table_with_many_rows_are_refused_early() {
    let rows: Vec<Value> = (0..1_000).map(|_| json!(["a".repeat(1_000)])).collect();
    let mut logs = table("logs", "logs", (0, 0));
    logs["table"]["records"] = json!({ "columns": ["logs-id"], "rows": rows });
    let document = document_of(&[logs]);
    // Ten gigabytes, which no machine of the tests has.
    let copies: Vec<Value> = (0..10_000)
        .map(|number| {
            json!({ "op": "table.duplicate", "id": "logs", "new_id": format!("copy-{number}"),
                "id_map": { "logs-id": format!("id-{number}") } })
        })
        .collect();
    let refused = tried_within(&document, &json!(copies), 2_000_000).await;
    assert!(matches!(refused, Err(AppError::SchemaTooLarge)));

    // What is taken away again makes no room: the work would be the same.
    let copied_and_deleted: Vec<Value> = copies
        .into_iter()
        .flat_map(|copy| {
            let id = copy["new_id"].clone();
            [copy, json!({ "op": "table.delete", "id": id })]
        })
        .collect();
    let refused = tried_within(&document, &json!(copied_and_deleted), 2_000_000).await;
    assert!(matches!(refused, Err(AppError::SchemaTooLarge)));
}

#[tokio::test]
async fn the_counts_have_named_schemas_and_the_first_changes_have_old_values() {
    let document = blog();
    let operations = json!([
        { "op": "schema.add", "schema": { "id": "sales", "name": "sales" } },
        { "op": "table.update", "id": "table-1", "set": { "name": "people" } },
        { "op": "column.delete", "id": "table-2-status" },
        { "op": "layout.lock", "ids": ["table-1"], "locked": true },
    ]);
    let tried = accepted(&document, &operations).await;
    let review = review_again(&document, &tried.patch);
    let first_changes: Value = serde_json::from_str(&tried.first_changes).expect("JSON");
    assert_eq!(
        first_changes,
        json!({ "added": review["added"], "changed": review["changed"],
            "removed": review["removed"], "schemas": review["schemas"] })
    );
    let rename = json!({ "field": "name", "before": "users", "after": "people" });
    let changed = first_changes["changed"].as_array().expect("a list");
    assert!(
        changed
            .iter()
            .any(|object| object["id"] == "table-1" && object["changes"] == json!([rename])),
        "{first_changes}"
    );
    let length = |list: &Value| list.as_array().expect("a list").len();
    let counts = tried.counts;
    assert_eq!(counts.added, 1, "the named schema");
    assert_eq!(
        usize::try_from(counts.changed),
        Ok(length(&review["changed"]))
    );
    assert_eq!(counts.removed, 1);
    assert_eq!(counts.layout, 1);
}

// AC: PR-01.3
#[tokio::test]
async fn pr_01_3_a_known_id_stays_and_a_made_one_is_replaced_everywhere() {
    let document = blog();
    let mut comments = table("comments", "comments", (0, 600));
    comments["table"]["columns"][0]["comment"] = json!("comments");
    let operations = json!([
        comments,
        { "op": "column.add", "table_id": "comments",
            "column": { "id": "comments-post", "name": "post_id" } },
        { "op": "relationship.add", "relationship": { "id": "link", "kind": "many_to_one",
            "from": { "table_id": "comments", "column_ids": ["comments-post"] },
            "to": { "table_id": "table-2", "column_ids": ["table-2-id"] } } },
    ]);
    let first = accepted(&document, &operations).await;
    let stored: Value = serde_json::from_str(&first.patch).expect("the stored patch is JSON");
    let made_table = &stored[0]["table"];
    let made_column = &stored[1]["column"]["id"];
    let link = &stored[2]["relationship"];
    for (made_id, written_id) in [
        (&made_table["id"], "comments"),
        (&made_table["columns"][0]["id"], "comments-id"),
        (made_column, "comments-post"),
        (&link["id"], "link"),
    ] {
        assert!(made_id.is_string() && *made_id != written_id, "{stored}");
    }
    assert_eq!(stored[1]["table_id"], made_table["id"]);
    assert_eq!(
        link["from"],
        json!({ "table_id": made_table["id"], "column_ids": [made_column] })
    );
    assert_eq!(
        link["to"],
        json!({ "table_id": "table-2", "column_ids": ["table-2-id"] })
    );
    // The same text in a name or a comment is no id.
    assert_eq!(made_table["name"], "comments");
    assert_eq!(made_table["columns"][0]["comment"], "comments");

    let second = accepted(&document, &operations).await;
    assert_ne!(
        first.patch, second.patch,
        "each proposal has ids of its own"
    );
}

// AC: PR-01.3
#[tokio::test]
async fn pr_01_3_an_id_made_twice_or_never_is_refused() {
    let document = blog();
    let delete = |id: &str| json!({ "op": "table.delete", "id": id });
    for (operations, expected_index) in [
        (json!([table("table-1", "again", (0, 600))]), 0),
        (
            json!([delete("table-1"), table("table-1", "users", (0, 0))]),
            1,
        ),
        (
            json!([table("new", "a", (0, 600)), table("new", "b", (0, 900))]),
            1,
        ),
        (json!([delete("nobody")]), 0),
        (
            json!([
                { "op": "column.add", "table_id": "new", "column": { "id": "late", "name": "a" } },
                table("new", "a", (0, 600)),
            ]),
            0,
        ),
    ] {
        let (message, operation_index) = refused(&document, &operations).await;
        assert_eq!(operation_index, Some(expected_index), "{message}");
    }
}

/// The sample rows of a new table are part of a new object, so another row is another review (D6).
#[tokio::test]
async fn the_rows_of_a_new_table_are_in_the_digest() {
    let document = blog();
    let mut tags = table("tags", "tags", (0, 600));
    tags["table"]["records"] = json!({ "columns": ["tags-id"], "rows": [[1], [2]] });
    let tried = accepted(&document, &json!([tags])).await;
    let mut stored: Value = serde_json::from_str(&tried.patch).expect("the stored patch is JSON");
    assert_eq!(stored[0]["table"]["records"]["rows"], json!([[1], [2]]));
    let made_id = stored[0]["table"]["id"].clone();
    let first_changes: Value = serde_json::from_str(&tried.first_changes).expect("JSON");
    let added = first_changes["added"].as_array().expect("a list");
    assert!(added.iter().any(|object| object["id"] == made_id));

    let digest = review_again(&document, &tried.patch)["digest"].clone();
    stored[0]["table"]["records"]["rows"][1] = json!([3]);
    let other_digest = review_again(&document, &stored.to_string())["digest"].clone();
    assert_ne!(digest, other_digest);
}

/// The shared patches of this kind, each with its file's name and its operations.
fn patch_fixtures(kind: &str) -> Vec<(String, Vec<Value>)> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join(PATCH_FIXTURES_PATH)
        .join(kind);
    let entries = fs::read_dir(&folder)
        .unwrap_or_else(|error| panic!("{} can be listed: {error}", folder.display()));
    let mut paths: Vec<PathBuf> = entries
        .map(|entry| entry.expect("a file of the folder").path())
        .collect();
    paths.sort();
    assert!(!paths.is_empty(), "{kind} has patches");
    let fixture_at = |path: PathBuf| {
        let text = fs::read_to_string(&path).expect("a fixture can be read");
        let patch: Value = serde_json::from_str(&text).expect("a fixture is JSON");
        let operations = patch["ops"].as_array().expect("a fixture has operations");
        let name = path.file_name().expect("a name").to_string_lossy();
        (name.into_owned(), operations.clone())
    };
    paths.into_iter().map(fixture_at).collect()
}

/// Where the first operation is that no proposal may hold.
fn refused_operation_index(operations: &[Value]) -> Option<usize> {
    operations.iter().position(|operation| {
        let mut refused_names = REFUSED_OPERATIONS.iter().chain(&REFUSED_IN_PROPOSALS);
        refused_names.any(|name| operation["op"] == **name)
    })
}

/// Checks that the stored operations give, on the same document, the very text of the first run.
fn assert_runs_again(document: &str, tried: &TriedPatch, name: &str) {
    let again = review_again(document, &tried.patch);
    assert_eq!(text_of(&again), tried.document, "{name}");
    let operations: Value = serde_json::from_str(&tried.patch).expect("the stored patch is JSON");
    assert_eq!(again["ops"], operations, "{name}");
}

// AC: PR-01.3
#[tokio::test]
async fn pr_01_3_each_shared_patch_gives_the_same_document_again() {
    let empty_document = document_of(&[]);
    let mut tried_count = 0;
    for (name, operations) in patch_fixtures("valid") {
        println!("{name}");
        if refused_operation_index(&operations).is_some() {
            continue;
        }
        // The operation the patch is named after, on a diagram that has what it needs.
        let (named, others) = operations.split_last().expect("an operation");
        let document = document_of(others);
        let tried_patch = accepted(&document, &json!([named])).await;
        assert_runs_again(&document, &tried_patch, &name);

        // The whole patch, which makes everything itself. One that only deletes it again is empty.
        match tried(&empty_document, &json!(operations)).await {
            Ok(tried_patch) => assert_runs_again(&empty_document, &tried_patch, &name),
            Err(AppError::NoChanges) => assert!(name.ends_with(".delete.json"), "{name}"),
            Err(error) => panic!("{name} is refused: {error:?}"),
        }
        tried_count += 1;
    }
    assert!(tried_count > 40, "only {tried_count} patches were tried");
}

// AC: PR-01.2
#[tokio::test]
async fn pr_01_2_each_operation_a_proposal_may_not_hold_is_refused() {
    let document = blog();
    let rename = json!({ "op": "table.update", "id": "table-1", "set": { "name": "people" } });
    for name in REFUSED_OPERATIONS.iter().chain(&REFUSED_IN_PROPOSALS) {
        let (message, operation_index) = refused(&document, &json!([rename, { "op": name }])).await;
        assert_eq!(operation_index, Some(1), "{name}");
        assert!(message.contains(name), "{message}");
    }

    let empty_document = document_of(&[]);
    let mut patches = Vec::new();
    for (name, operations) in patch_fixtures("valid") {
        if let Some(refused_index) = refused_operation_index(&operations) {
            patches.push((name, operations, refused_index));
        }
    }
    for (name, operations) in patch_fixtures("invalid") {
        // Wrong in its last operation, if none before it is refused.
        let wrong_index = refused_operation_index(&operations).unwrap_or(operations.len() - 1);
        patches.push((name, operations, wrong_index));
    }
    for (name, operations, wrong_index) in patches {
        let (message, operation_index) = refused(&empty_document, &json!(operations)).await;
        assert_eq!(
            operation_index,
            u64::try_from(wrong_index).ok(),
            "{name}: {message}"
        );
    }
}
