//! `POST /v1/diagrams` with a whole document (AP-05.2, AP-06.1 to AP-06.5), over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::fs;
use std::path::Path;

use axum::http::StatusCode;
use axum::http::header::LOCATION;
use serde_json::{Value, json};

use common::sharing_server::{LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer};
use common::v1_diagrams::{EVERY_FIELD_PATH, create_diagram, read_repository_json};
use common::v1_new_diagrams::{
    CREATE_PATH, created, diagram_count, id_of, opened_in_editor, refused, send_new_diagram,
};
use common::v1_requests::{make_api_token, v1_get};

const FIXTURES_PATH: &str = "packages/file-format/fixtures";

/// The document `/v1` answers for a diagram.
async fn whole_document(server: &SharingServer, token: &str, diagram_id: &str) -> Value {
    let path = format!("{CREATE_PATH}/{diagram_id}/schema-full");
    let answer = v1_get(server, &path, Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["data"]["document"].clone()
}

/// The document without what a new diagram has of its own: its id and its times.
fn without_id_and_times(document: &Value) -> Value {
    let mut document = document.clone();
    let fields = document.as_object_mut().expect("an object");
    assert!(fields.remove("id").is_some_and(|id| id.is_string()));
    let meta = fields["meta"].as_object_mut().expect("an object");
    for time in ["created_at", "updated_at"] {
        assert!(meta.remove(time).is_some_and(|time| time.is_string()));
    }
    document
}

fn library() -> Value {
    serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON")
}

/// The files of this folder of fixtures that are JSON, each with its name.
fn fixtures_in(folder: &str) -> Vec<(String, Value)> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(FIXTURES_PATH)
        .join(folder);
    let entries = fs::read_dir(&path)
        .unwrap_or_else(|error| panic!("{} can be listed: {error}", path.display()));
    let fixtures: Vec<(String, Value)> = entries
        .map(|entry| entry.expect("a file of the folder"))
        .filter_map(|entry| {
            let text = fs::read_to_string(entry.path()).expect("a fixture can be read");
            let name = entry.file_name().to_string_lossy().into_owned();
            Some((name, serde_json::from_str(&text).ok()?))
        })
        .collect();
    assert!(!fixtures.is_empty(), "{folder} has fixtures");
    fixtures
}

// AC: AP-05.2
#[tokio::test]
async fn ap_05_2_a_document_that_was_read_makes_an_equal_diagram() {
    let server = SharingServer::start("v1-document-again").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    // The diagram with nothing in it too: it can be read, so it can be sent back.
    for fixture in [
        EVERY_FIELD_PATH,
        "packages/file-format/fixtures/valid/empty.dbts.json",
    ] {
        let original = read_repository_json(fixture);
        create_diagram(&server, &original).await;
        let original_id = original["id"].as_str().expect("an id");
        let read = whole_document(&server, &made.token, original_id).await;

        let copy = created(&server, &made.token, &json!({ "document": read })).await;
        assert_ne!(id_of(&copy), original_id, "{fixture}");
        let copied = whole_document(&server, &made.token, id_of(&copy)).await;
        assert_eq!(copied["id"], copy["id"], "{fixture}");
        assert_eq!(
            without_id_and_times(&copied),
            without_id_and_times(&read),
            "{fixture}"
        );
        let unchanged = whole_document(&server, &made.token, original_id).await;
        assert_eq!(unchanged, read, "{fixture}");
    }
}

// AC: AP-06.1
#[tokio::test]
async fn ap_06_1_a_document_makes_a_stored_diagram() {
    let server = SharingServer::start("v1-creating-document").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let document = read_repository_json(EVERY_FIELD_PATH);
    // A field that is null counts as left out.
    let body = json!({ "document": document, "ddl": null, "patch": null, "dialect": null });
    let answer = send_new_diagram(&server, &made.token, &body).await;
    assert_eq!(answer.status, StatusCode::CREATED);
    let mut diagram = answer.json()["data"].clone();
    let location = format!("{CREATE_PATH}/{}", id_of(&diagram));
    assert_eq!(answer.header(LOCATION), Some(location.as_str()));

    let fields = diagram.as_object_mut().expect("an object");
    assert_eq!(fields.remove("warnings"), Some(json!([])));
    assert_eq!(fields.remove("skipped"), Some(json!([])));
    let read = v1_get(&server, &location, Some(&made.token)).await;
    assert_eq!(read.json()["data"], diagram);
    let tables = document["schema"]["tables"].as_array().expect("tables");
    assert_eq!(diagram["table_count"], json!(tables.len()));
    assert_eq!(diagram["description"], document["description"]);
    assert_eq!(diagram["revision"], 1);

    let opened = opened_in_editor(&server, &server.owner_token, id_of(&diagram)).await;
    assert_eq!(opened["document"]["id"], diagram["id"]);
    assert_eq!(opened["document"]["schema"], document["schema"]);
}

// AC: AP-06.2
#[tokio::test]
async fn ap_06_2_a_document_with_somebody_elses_id_tells_nothing_about_theirs() {
    let server = SharingServer::start("v1-creating-taken-id").await;
    // The library is the owner's, and the member has no level on it.
    let made = make_api_token(&server, &server.member_token, None, "read_write").await;
    let before = server.owner_diagram().await;
    let mut answers = Vec::new();
    for id in [LIBRARY_ID, "01a2291d-7571-7000-8000-0000000000ff"] {
        let mut document = library();
        document["id"] = json!(id);
        let diagram = created(&server, &made.token, &json!({ "document": document })).await;
        assert_ne!(id_of(&diagram), id);
        assert_eq!(diagram["access"], "admin");
        assert_eq!(diagram["visibility"], "private");
        let new_id = id_of(&diagram).to_owned();
        let mut comparable = diagram.clone();
        for time in ["created_at", "updated_at"] {
            comparable[time] = json!("then");
        }
        answers.push(comparable.to_string().replace(&new_id, "the new id"));
    }
    assert_eq!(answers[0], answers[1]);
    assert_eq!(server.owner_diagram().await, before);
}

// AC: AP-06.3
#[tokio::test]
async fn ap_06_3_a_document_keeps_its_name_and_dialect_unless_named_anew() {
    let server = SharingServer::start("v1-creating-document-names").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let document = library();
    let kept = created(&server, &made.token, &json!({ "document": document })).await;
    assert_eq!(kept["name"], document["name"]);
    assert_eq!(kept["dialect"], document["dialect"]);

    let body = json!({ "document": document, "name": "Archive" });
    let named = created(&server, &made.token, &body).await;
    assert_eq!(named["name"], "Archive");
    let stored = whole_document(&server, &made.token, id_of(&named)).await;
    assert_eq!(stored["name"], "Archive");

    // Also the one it has, and one that is none.
    let count_before = diagram_count(&server).await;
    for dialect in [document["dialect"].clone(), json!("sqlite"), json!(5)] {
        let body = json!({ "document": document, "dialect": dialect });
        let status = StatusCode::UNPROCESSABLE_ENTITY;
        let error = refused(&server, &made.token, &body, status, "invalid_fields").await;
        assert_eq!(error["fields"]["dialect"]["code"], "dialect_not_allowed");
    }
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AP-06.1
#[tokio::test]
async fn ap_06_1_a_document_of_an_older_format_is_stored_in_the_current_one() {
    let server = SharingServer::start("v1-creating-old-document").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let current = read_repository_json(EVERY_FIELD_PATH)["format_version"].clone();
    for (name, document) in fixtures_in("upgrade") {
        assert_ne!(document["format_version"], current, "{name}");
        let body = json!({ "document": document });
        // The fixtures' version 0 was never released, so nothing upgrades it.
        if document["format_version"] == 0 {
            let status = StatusCode::UNPROCESSABLE_ENTITY;
            refused(&server, &made.token, &body, status, "invalid_document").await;
            continue;
        }
        let diagram = created(&server, &made.token, &body).await;
        let stored = whole_document(&server, &made.token, id_of(&diagram)).await;
        assert_eq!(stored["format_version"], current, "{name}");
    }
}

// AC: AP-06.5
#[tokio::test]
async fn ap_06_5_a_wrong_document_has_the_codes_of_a_save_and_stores_nothing() {
    let server = SharingServer::start("v1-creating-wrong-document").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    let mut without_schema = library();
    without_schema
        .as_object_mut()
        .expect("an object")
        .remove("schema");
    let mut wrong_documents = fixtures_in("invalid");
    wrong_documents.extend([
        ("a number".to_owned(), json!(5)),
        ("a text".to_owned(), json!(LIBRARY_DOCUMENT)),
        ("no fields".to_owned(), json!({})),
        ("no schema".to_owned(), without_schema),
    ]);
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    for (name, document) in wrong_documents {
        println!("{name}");
        let body = json!({ "document": document });
        refused(&server, &made.token, &body, status, "invalid_document").await;
    }
    for (name, document) in fixtures_in("newer") {
        println!("{name}");
        let body = json!({ "document": document });
        refused(&server, &made.token, &body, status, "format_too_new").await;
    }
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AP-06.5
#[tokio::test]
async fn ap_06_5_a_zero_byte_is_refused_where_the_database_takes_none() {
    let server = SharingServer::start("v1-creating-zero-byte").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    let with_zero_byte_in = |field: &str| {
        let mut document = library();
        document[field] = json!("before\u{0}after");
        document
    };
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    for field in ["name", "description"] {
        let body = json!({ "document": with_zero_byte_in(field) });
        refused(&server, &made.token, &body, status, "invalid_schema").await;
    }
    assert_eq!(diagram_count(&server).await, count_before);

    // A name in the body takes the place of the one that cannot be stored.
    let body = json!({ "document": with_zero_byte_in("name"), "name": "Library" });
    created(&server, &made.token, &body).await;
    // Anywhere else it is in the document alone, where JSON writes it in words.
    let mut document = library();
    document["schema"]["tables"][0]["comment"] = json!("before\u{0}after");
    let diagram = created(&server, &made.token, &json!({ "document": document })).await;
    let stored = whole_document(&server, &made.token, id_of(&diagram)).await;
    assert_eq!(stored["schema"]["tables"][0]["comment"], "before\u{0}after");

    // The texts that become a diagram: whatever is made of them, the server does not fail.
    for body in [
        json!({ "dbml": "Project shop {\n  Note: 'a\u{0}b'\n}\nTable users {\n  id int\n}\n" }),
        json!({ "dbml": "Table users {\n  id int [note: 'a\u{0}b']\n}\n" }),
        json!({ "ddl": "CREATE TABLE users (id int COMMENT 'a\u{0}b');" }),
        json!({ "ddl": "CREATE TABLE `a\u{0}b` (id int);" }),
    ] {
        let answer = send_new_diagram(&server, &made.token, &body).await;
        assert!(!answer.status.is_server_error(), "{body}");
    }
}
