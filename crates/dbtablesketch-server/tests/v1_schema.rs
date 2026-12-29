//! What a database looks like at `/v1` as JSON (AP-04), over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The golden files in
//! `fixtures/v1-schema/` are the answers for the online shop in each dialect and for the diagram that
//! uses every field of the format.

mod common;

use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use common::live_client::{LiveServer, batch_message, rename_diagram};
use common::openapi_answers::assert_described;
use common::sharing_server::SharingServer;
use common::v1_requests::{assert_v1_answer, make_api_token, v1_get, v1_library_path, v1_request};

const EVERY_FIELD_PATH: &str = "packages/file-format/fixtures/valid/every-field.dbts.json";

/// Each case of the golden files with its diagram.
const GOLDEN_CASES: [(&str, &str); 6] = [
    ("every-field", EVERY_FIELD_PATH),
    (
        "online-shop-mariadb",
        "packages/core-protocol/fixtures/online-shop/mariadb.dbts.json",
    ),
    (
        "online-shop-mysql",
        "packages/core-protocol/fixtures/online-shop/mysql.dbts.json",
    ),
    (
        "online-shop-postgresql",
        "packages/core-protocol/fixtures/online-shop/postgresql.dbts.json",
    ),
    (
        "online-shop-sqlite",
        "packages/core-protocol/fixtures/online-shop/sqlite.dbts.json",
    ),
    (
        "online-shop-sqlserver",
        "packages/core-protocol/fixtures/online-shop/sqlserver.dbts.json",
    ),
];

/// Fields of the document that say how it is drawn, or hold sample rows.
const LEFT_OUT_FIELDS: [&str; 13] = [
    "bend",
    "collapsed",
    "color",
    "font_size",
    "height",
    "layout",
    "locked",
    "records",
    "route",
    "rows",
    "width",
    "x",
    "y",
];

/// Fields that only the level `detailed` has, wherever they are.
const DETAILED_FIELDS: [&str; 11] = [
    "auto_increment",
    "checks",
    "comment",
    "default",
    "description",
    "group",
    "groups",
    "identity",
    "indexes",
    "notes",
    "nullable",
];

/// Reads a file by its path from the repository's root.
fn read_repository_json(relative_path: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(relative_path);
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_str(&text).expect("the file is JSON")
}

fn golden_answer(case_name: &str, level: &str) -> Value {
    read_repository_json(&format!(
        "crates/dbtablesketch-server/tests/fixtures/v1-schema/{case_name}-{level}.json"
    ))
}

fn schema_path(document: &Value) -> String {
    let id = document["id"].as_str().expect("a document has an id");
    format!("/v1/diagrams/{id}/schema")
}

async fn create(server: &SharingServer, document: &Value) {
    let body = document.to_string();
    let owner_token = Some(server.owner_token.as_str());
    let created = server
        .send(Method::POST, "/api/diagrams", Some(&body), owner_token)
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
}

async fn delete(server: &SharingServer, document: &Value) {
    let path = format!(
        "/api/diagrams/{}",
        document["id"].as_str().expect("a document has an id")
    );
    let owner_token = Some(server.owner_token.as_str());
    let deleted = server.send(Method::DELETE, &path, None, owner_token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
}

async fn read_answer(server: &SharingServer, path: &str, token: &str) -> Value {
    let answer = v1_get(server, path, Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK, "{path}");
    answer.json()
}

/// The names of every field at or below this value.
fn field_names(value: &Value, names: &mut BTreeSet<String>) {
    match value {
        Value::Object(fields) => {
            for (name, field) in fields {
                names.insert(name.clone());
                field_names(field, names);
            }
        }
        Value::Array(entries) => entries.iter().for_each(|entry| field_names(entry, names)),
        _ => {}
    }
}

/// The object of this list with this id.
fn object_with_id<'list>(objects: &'list Value, id: &str) -> &'list Value {
    let mut objects = objects.as_array().expect("a list").iter();
    let found = objects.find(|object| object["id"] == id);
    found.unwrap_or_else(|| panic!("nothing has the id {id}"))
}

fn first_with_name<'list>(objects: &'list mut Value, name: &str) -> &'list mut Value {
    let mut objects = objects.as_array_mut().expect("a list").iter_mut();
    let found = objects.find(|object| object["name"] == name);
    found.unwrap_or_else(|| panic!("nothing has the name {name}"))
}

// AC: AP-04.1, AP-04.4
#[tokio::test]
async fn ap_04_1_each_dialect_and_every_field_have_their_golden_answers() {
    let server = SharingServer::start("v1-schema-golden").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for (case_name, diagram_path) in GOLDEN_CASES {
        let document = read_repository_json(diagram_path);
        create(&server, &document).await;
        let path = schema_path(&document);
        for (query, level) in [
            ("", "detailed"),
            ("?level=detailed", "detailed"),
            ("?level=simple", "simple"),
        ] {
            let answer = read_answer(&server, &format!("{path}{query}"), &made.token).await;
            let expected = golden_answer(case_name, level);
            assert!(
                answer == expected,
                "{case_name}{query} differs from its golden file:\n{answer:#}"
            );
        }
        // The online shops have one id.
        delete(&server, &document).await;
    }
}

// AC: AP-04.1, AP-04.2, AP-04.4
#[test]
fn ap_04_2_no_golden_answer_has_a_field_of_the_drawing() {
    for (case_name, _) in GOLDEN_CASES {
        let mut names = BTreeSet::new();
        field_names(&golden_answer(case_name, "detailed"), &mut names);
        for left_out in LEFT_OUT_FIELDS {
            assert!(!names.contains(left_out), "{case_name} has {left_out}");
        }
        for detailed in DETAILED_FIELDS {
            assert!(names.contains(detailed), "{case_name} lacks {detailed}");
        }
        let mut names = BTreeSet::new();
        field_names(&golden_answer(case_name, "simple"), &mut names);
        for left_out in LEFT_OUT_FIELDS.iter().chain(&DETAILED_FIELDS) {
            assert!(!names.contains(*left_out), "{case_name} has {left_out}");
        }
    }
}

// AC: AP-04.1
#[tokio::test]
async fn ap_04_1_an_id_tells_two_tables_of_one_name_apart() {
    let server = SharingServer::start("v1-schema-names").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let mut document = read_repository_json(EVERY_FIELD_PATH);
    // `core.customers` is there already, and `profiles` has no schema.
    let profiles = first_with_name(&mut document["schema"]["tables"], "profiles");
    profiles["name"] = json!("customers");
    let profiles_id = profiles["id"].as_str().expect("an id").to_owned();
    create(&server, &document).await;

    let answer = read_answer(&server, &schema_path(&document), &made.token).await;
    let data = &answer["data"];
    let relationships = data["relationships"].as_array().expect("a list");
    let between_customers = relationships
        .iter()
        .find(|relationship| relationship["kind"] == "one_to_one")
        .expect("the relationship of the two tables");
    assert_eq!(
        between_customers["from"]["table"],
        json!({ "id": profiles_id, "schema": null, "name": "customers" })
    );
    let to_table = &between_customers["to"]["table"];
    assert_eq!(to_table["schema"], "core");
    assert_eq!(to_table["name"], "customers");
    for end in ["from", "to"] {
        let end = &between_customers[end];
        let table_id = end["table"]["id"].as_str().expect("an id");
        let table = object_with_id(&data["tables"], table_id);
        assert_eq!(table["name"], "customers");
        for column in end["columns"].as_array().expect("a list") {
            let column_id = column["id"].as_str().expect("an id");
            let own_column = object_with_id(&table["columns"], column_id);
            assert_eq!(own_column["name"], column["name"]);
        }
    }
}

// AC: AP-04.1
#[tokio::test]
async fn ap_04_1_what_refers_to_a_missing_object_is_answered_without_it() {
    let server = SharingServer::start("v1-schema-missing").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let mut document = read_repository_json(EVERY_FIELD_PATH);
    let schema = &mut document["schema"];
    schema["schemas"] = json!([]);
    schema["enums"] = json!([]);
    schema["groups"] = json!([]);
    let tables = schema["tables"].as_array_mut().expect("a list");
    tables.retain(|table| table["name"] != "tags");
    let status = first_with_name(
        &mut first_with_name(&mut schema["tables"], "orders")["columns"],
        "status",
    );
    // More dimensions than a text could show.
    status["type"]["array_dims"] = json!(4_000_000_000_u32);
    create(&server, &document).await;

    let answer = read_answer(&server, &schema_path(&document), &made.token).await;
    let mut data = answer["data"].clone();
    let relationships = data["relationships"].as_array().expect("a list");
    assert_eq!(relationships.len(), 2, "the one to `tags` is left out");
    assert_eq!(data["enums"], json!([]));
    let orders = first_with_name(&mut data["tables"], "orders");
    assert_eq!(orders["schema"], Value::Null);
    assert_eq!(orders["group"], Value::Null);
    let status = first_with_name(&mut orders["columns"], "status");
    assert_eq!(status["enum"], Value::Null);
    assert_eq!(status["type"], json!(format!("enum{}", "[]".repeat(100))));
}

// AC: AP-04.2
#[tokio::test]
async fn ap_04_2_the_drawing_and_the_rows_change_only_the_revision() {
    let server = SharingServer::start("v1-schema-drawing").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let mut document = read_repository_json(EVERY_FIELD_PATH);
    create(&server, &document).await;
    let path = schema_path(&document);
    let simple_path = format!("{path}?level=simple");
    let mut detailed_before = read_answer(&server, &path, &made.token).await;
    let mut simple_before = read_answer(&server, &simple_path, &made.token).await;

    for objects in ["tables", "groups", "notes"] {
        let layouts = document["layout"][objects]
            .as_object_mut()
            .expect("an object");
        for layout in layouts.values_mut() {
            layout["x"] = json!(1234.5);
            layout["y"] = json!(-77);
            layout["width"] = json!(345);
        }
    }
    document["layout"]["relationships"] = json!({});
    document["settings"]["default_table_color"] = json!("#123456");
    let schema = &mut document["schema"];
    for objects in ["tables", "groups", "relationships"] {
        for object in schema[objects].as_array_mut().expect("a list") {
            object["color"] = json!("#123456");
        }
    }
    for note in schema["notes"].as_array_mut().expect("a list") {
        note["color"] = json!("green");
        note["font_size"] = json!("s");
    }
    let records = &mut first_with_name(&mut schema["tables"], "customers")["records"];
    let rows = records["rows"].as_array_mut().expect("a list");
    rows.push(json!([4, "A person from the sample rows"]));

    let saved = server
        .send(
            Method::PUT,
            &format!(
                "/api/diagrams/{}?base_revision=1",
                document["id"].as_str().expect("an id")
            ),
            Some(&document.to_string()),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    detailed_before["data"]["revision"] = json!(2);
    simple_before["data"]["revision"] = json!(2);
    let detailed_after = read_answer(&server, &path, &made.token).await;
    assert_eq!(detailed_after, detailed_before);
    let simple_after = read_answer(&server, &simple_path, &made.token).await;
    assert_eq!(simple_after, simple_before);
}

// AC: AP-04.4
#[tokio::test]
async fn ap_04_4_another_level_is_refused() {
    let server = SharingServer::start("v1-schema-level").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let path = format!("{}/schema", v1_library_path());
    for (query, field, code) in [
        ("level=short", "level", "level_invalid"),
        ("level=Simple", "level", "level_invalid"),
        ("level=", "level", "level_invalid"),
        ("level=simple&level=simple", "query", "query_invalid"),
    ] {
        let answer = v1_get(&server, &format!("{path}?{query}"), Some(&made.token)).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{query}");
        assert_eq!(answer.error_code(), "invalid_fields", "{query}");
        let fields = answer.json()["error"]["fields"].clone();
        assert_eq!(fields.as_object().expect("an object").len(), 1, "{query}");
        assert_eq!(fields[field]["code"], code, "{query}");
    }
}

// AC: AP-04.1
#[tokio::test]
async fn ap_04_1_a_confirmed_batch_is_in_the_next_answer() {
    let live = LiveServer::start("v1-schema").await;
    let made = make_api_token(&live.server, &live.server.owner_token, None, "read").await;
    let mut owner = live.owner_joins(1).await;
    let renamed = batch_message(1, 1, rename_diagram("Library while live"));
    owner.send(renamed).await;
    let confirmed = owner.receive().await;
    assert_eq!(confirmed["type"], "batch", "{confirmed}");

    let path = format!("{}/schema", v1_library_path());
    let answer = live
        .send_request(v1_request(Method::GET, &path, Some(&made.token)))
        .await;
    assert_v1_answer(&answer, &path);
    assert_described(&Method::GET, &path, &answer);
    assert_eq!(answer.status, StatusCode::OK);
    let data = answer.json()["data"].clone();
    assert_eq!(data["revision"], 2);
    assert_eq!(data["name"], "Library while live");
    assert_eq!(data["tables"].as_array().expect("a list").len(), 7);
}
