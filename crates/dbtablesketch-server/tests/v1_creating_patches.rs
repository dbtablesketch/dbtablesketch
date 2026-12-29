//! `POST /v1/diagrams` with a patch (AP-06.1, AP-06.3 to AP-06.5, AL-03.4), over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::fs;
use std::path::Path;

use axum::http::StatusCode;
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

use common::sharing_server::SharingServer;
use common::v1_diagrams::read_repository_json;
use common::v1_new_diagrams::{created, diagram_count, id_of, opened_in_editor, refused};
use common::v1_requests::make_api_token;
use numbered_ids::with_numbered_ids;

#[path = "../../dbtablesketch-core/tests/common/numbered_ids.rs"]
mod numbered_ids;

const PATCH_FIXTURES_PATH: &str = "packages/core-protocol/fixtures/schema-patch";

fn link_patch() -> Value {
    read_repository_json("packages/core-protocol/fixtures/link-patch/blog.link.json")
}

/// The shared patches of this kind, each with its file's name.
fn patch_fixtures(kind: &str) -> Vec<(String, Value)> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(PATCH_FIXTURES_PATH)
        .join(kind);
    let entries = fs::read_dir(&path)
        .unwrap_or_else(|error| panic!("{} can be listed: {error}", path.display()));
    let fixtures: Vec<(String, Value)> = entries
        .map(|entry| {
            let entry = entry.expect("a file of the folder");
            let text = fs::read_to_string(entry.path()).expect("a fixture can be read");
            let patch = serde_json::from_str(&text).expect("a fixture is JSON");
            (entry.file_name().to_string_lossy().into_owned(), patch)
        })
        .collect();
    assert!(!fixtures.is_empty(), "{kind} has patches");
    fixtures
}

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

/// The document a link with this patch opens for MySQL.
fn document_of_link(patch: &Value) -> Value {
    let mut core = Core::new("0.0.0");
    let mut environment = CountingEnvironment { next_number: 0 };
    let mut send = |request_type: &str, payload: Value| {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let response = core
            .handle_message(&request, &mut environment)
            .pop()
            .expect("a response");
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    };
    send("new", json!({ "name": "Link", "dialect": "mysql" }));
    let operations = json!({ "ops": patch["ops"], "label": "Open the link", "snap_step": 12 });
    send("patch.apply", operations);
    let written = send("serialize", json!({ "format": "dbtablesketch" }));
    let Bytes(bytes) = Bytes::from_json(&written["bytes"]).expect("the file's bytes");
    serde_json::from_slice(&bytes).expect("the file is JSON")
}

fn numbered_schema(document: &Value) -> Value {
    with_numbered_ids(&document["schema"], &document["schema"])
}

// AC: AP-06.1, AP-06.4
#[tokio::test]
async fn ap_06_1_the_shared_link_makes_its_diagram() {
    let server = SharingServer::start("v1-creating-link").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let body = json!({ "patch": link_patch(), "dialect": "mysql" });
    let diagram = created(&server, &made.token, &body).await;
    assert_eq!(diagram["table_count"], 2);
    assert_eq!(diagram["dialect"], "mysql");
    assert_eq!(diagram["name"], "Imported diagram");
    assert_eq!(diagram["warnings"], json!([]));
    assert_eq!(diagram["skipped"], json!([]));

    let opened = opened_in_editor(&server, &server.owner_token, id_of(&diagram)).await;
    let document = &opened["document"];
    let contents = json!({ "schema": document["schema"], "layout": document["layout"] });
    assert_eq!(
        with_numbered_ids(&contents, &document["schema"]),
        read_repository_json("packages/core-protocol/fixtures/link-patch/blog.diagram.json")
    );
}

// AC: AP-06.1, AP-06.5
#[tokio::test]
async fn ap_06_1_each_shared_patch_makes_the_schema_its_link_makes() {
    let server = SharingServer::start("v1-creating-patches").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let mut made_count = 0;
    for (name, patch) in patch_fixtures("valid") {
        println!("{name}");
        let from_link = document_of_link(&patch);
        let body = json!({ "patch": patch, "dialect": "mysql" });
        let table_count = from_link["schema"]["tables"].as_array().map(Vec::len);
        if table_count == Some(0) {
            // The one thing a link may make and an import may not: a diagram without tables.
            let count_before = diagram_count(&server).await;
            let status = StatusCode::UNPROCESSABLE_ENTITY;
            let error = refused(&server, &made.token, &body, status, "invalid_schema").await;
            assert_eq!(error.get("op_index"), None, "no operation is at fault");
            assert_eq!(diagram_count(&server).await, count_before);
            continue;
        }
        let diagram = created(&server, &made.token, &body).await;
        let opened = opened_in_editor(&server, &server.owner_token, id_of(&diagram)).await;
        let document = &opened["document"];
        assert_eq!(
            numbered_schema(document),
            numbered_schema(&from_link),
            "{name}"
        );
        for field in ["dialect", "settings"] {
            assert_eq!(document[field], from_link[field], "{name}");
        }
        made_count += 1;
    }
    assert!(made_count > 20, "only {made_count} patches made a diagram");
}

// AC: AP-06.5
#[tokio::test]
async fn ap_06_5_each_shared_wrong_patch_names_its_operation() {
    let server = SharingServer::start("v1-creating-wrong-patches").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    for (name, patch) in patch_fixtures("invalid") {
        println!("{name}");
        let operations = patch["ops"].as_array().expect("operations");
        let body = json!({ "patch": patch, "dialect": "mysql" });
        let error = refused(&server, &made.token, &body, status, "invalid_schema").await;
        assert_eq!(error["op_index"], json!(operations.len() - 1), "{name}");
    }

    let users = json!({ "op": "table.add", "table": { "id": "users", "name": "users" } });
    for (operations, op_index) in [
        (json!([users, users]), 1),
        (
            json!([users, { "op": "table.delete", "id": "orders" }, users]),
            1,
        ),
        (json!([users, { "table": "users" }]), 1),
        (json!(["table.add"]), 0),
    ] {
        let body = json!({ "patch": { "ops": operations }, "dialect": "mysql" });
        let error = refused(&server, &made.token, &body, status, "invalid_schema").await;
        assert_eq!(error["op_index"], op_index, "{operations}");
        let message = error["message"].as_str().expect("a message");
        assert!(!message.contains("users") && !message.contains("orders"));
    }

    for field in ["name", "description"] {
        let naming = json!({ "op": "diagram.update", "set": { field: "a\u{0}b" } });
        let body = json!({ "patch": { "ops": [users, naming] }, "dialect": "mysql" });
        refused(&server, &made.token, &body, status, "invalid_schema").await;
    }
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AP-06.3
#[tokio::test]
async fn ap_06_3_a_patch_needs_a_dialect_and_the_name_in_the_body_wins() {
    let server = SharingServer::start("v1-creating-patch-names").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let mut patch = link_patch();
    let naming = json!({ "op": "diagram.update", "set": { "name": "From the patch" } });
    patch["ops"].as_array_mut().expect("a list").push(naming);
    for (name, expected) in [(json!(null), "From the patch"), (json!("Blog"), "Blog")] {
        let body = json!({ "patch": patch, "dialect": "postgresql", "name": name });
        let diagram = created(&server, &made.token, &body).await;
        assert_eq!(diagram["name"], expected);
        assert_eq!(diagram["dialect"], "postgresql");
    }

    let count_before = diagram_count(&server).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    for (dialect, code) in [
        (json!(null), "dialect_required"),
        (json!("pgsql"), "dialect_invalid"),
    ] {
        let body = json!({ "patch": patch, "dialect": dialect });
        let error = refused(&server, &made.token, &body, status, "invalid_fields").await;
        assert_eq!(error["fields"]["dialect"]["code"], code);
    }
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AL-03.4
#[tokio::test]
async fn al_03_4_only_a_patch_of_version_1_is_read() {
    let server = SharingServer::start("v1-creating-patch-version").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let mut patch = link_patch();
    patch["version"] = json!(1);
    created(
        &server,
        &made.token,
        &json!({ "patch": patch, "dialect": "mysql" }),
    )
    .await;

    let count_before = diagram_count(&server).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    for version in [json!(2), json!(0), json!("1"), json!(null)] {
        patch["version"] = version.clone();
        let body = json!({ "patch": patch, "dialect": "mysql" });
        let error = refused(&server, &made.token, &body, status, "invalid_fields").await;
        let fields = error["fields"].as_object().expect("the fields");
        assert_eq!(fields.len(), 1, "{version}");
        assert_eq!(fields["patch.version"]["code"], "patch_version_unknown");
    }
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AP-06.1, AP-06.5
#[tokio::test]
async fn ap_06_5_what_is_no_patch_at_all_is_a_wrong_field() {
    let server = SharingServer::start("v1-creating-no-patch").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    let nested = (0..70).fold(json!(1), |inner, _| json!([inner]));
    let deep = json!({ "ops": [{ "op": "table.add", "table": nested }] });
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    for (patch, code) in [
        (json!([]), "patch_invalid"),
        (json!("ops"), "patch_invalid"),
        (json!({ "ops": [] }), "patch_invalid"),
        (
            json!({ "ops": [{ "op": "table.add" }], "label": "Shop" }),
            "patch_invalid",
        ),
        (deep, "patch_too_deep"),
    ] {
        let body = json!({ "patch": patch, "dialect": "mysql" });
        let error = refused(&server, &made.token, &body, status, "invalid_fields").await;
        assert_eq!(error["fields"]["patch"]["code"], code, "{patch}");
    }

    // Two inputs are one mistake: which of them the dialect goes with is open.
    let sql = "CREATE TABLE users (id int);";
    for second_input in [json!({ "ddl": sql }), json!({ "document": {} })] {
        let mut body = json!({ "patch": link_patch() });
        let second_input = second_input.as_object().expect("an object").clone();
        body.as_object_mut()
            .expect("an object")
            .extend(second_input);
        let error = refused(&server, &made.token, &body, status, "invalid_fields").await;
        let fields = error["fields"].as_object().expect("the fields");
        assert_eq!(fields.len(), 1, "{error}");
        assert_eq!(fields["body"]["code"], "one_input_required");
    }

    let comment = "a".repeat(10 * 1024 * 1024);
    let large = json!({ "ops": [{ "op": "diagram.update", "set": { "description": comment } }] });
    let body = json!({ "patch": large, "dialect": "mysql" });
    let status = StatusCode::PAYLOAD_TOO_LARGE;
    refused(&server, &made.token, &body, status, "schema_too_large").await;
    assert_eq!(diagram_count(&server).await, count_before);
}
