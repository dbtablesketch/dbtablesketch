//! A diagram's whole document at `/v1` (AP-05), over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use serde_json::{Value, json};

use common::discussion_steps::{grant_member, numbered_id, owner_user_id, start_thread};
use common::live_client::{LiveServer, batch_message, rename_diagram};
use common::openapi_answers::assert_described;
use common::sharing_server::{
    Answer, LIBRARY_ID, OWNER_EMAIL, OWNER_NAME, SharingServer, respaced_library,
};
use common::team_server::MEMBER_USER_ID;
use common::v1_diagrams::{EVERY_FIELD_PATH, read_repository_file};
use common::v1_requests::{assert_v1_answer, make_api_token, v1_get, v1_library_path, v1_request};

fn library_document_path() -> String {
    format!("{}/schema-full", v1_library_path())
}

fn text_of(answer: &Answer) -> String {
    String::from_utf8(answer.body.clone()).expect("the answer is UTF-8")
}

// AC: AP-05.1
#[tokio::test]
async fn ap_05_1_the_document_has_the_bytes_that_were_saved() {
    let server = SharingServer::start("v1-document-bytes").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let saved = respaced_library();
    server.save(1, &saved).await;

    let answer = v1_get(&server, &library_document_path(), Some(&made.token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    let in_the_app = server.owner_diagram().await;
    assert_eq!(in_the_app["revision"], 2);
    let expected = format!(
        r#"{{"data":{{"revision":2,"updated_at":{},"document":{}}}}}"#,
        in_the_app["updated_at"],
        saved.trim()
    );
    assert!(text_of(&answer) == expected, "{}", text_of(&answer));
}

// AC: AP-05.1
#[tokio::test]
async fn ap_05_1_the_drawing_and_the_rows_are_in_it() {
    let server = SharingServer::start("v1-document-fields").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let saved = read_repository_file(EVERY_FIELD_PATH);
    let owner_token = Some(server.owner_token.as_str());
    let created = server
        .send(Method::POST, "/api/diagrams", Some(&saved), owner_token)
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let id = created.json()["id"].as_str().expect("an id").to_owned();

    let path = format!("/v1/diagrams/{id}/schema-full");
    let answer = v1_get(&server, &path, Some(&made.token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert!(text_of(&answer).contains(saved.trim()), "the saved bytes");
    let document = &answer.json()["data"]["document"];
    for pointer in [
        "/layout/tables",
        "/layout/groups",
        "/layout/notes",
        "/schema/groups/0/color",
        "/schema/notes/0/content",
    ] {
        let found = document.pointer(pointer);
        let is_filled = match found {
            Some(Value::Object(fields)) => !fields.is_empty(),
            Some(value) => !value.is_null(),
            None => false,
        };
        assert!(is_filled, "the document has {pointer}");
    }
    let tables = document["schema"]["tables"].as_array().expect("a list");
    let has_rows = |table: &Value| table["records"]["rows"][0].is_array();
    assert!(tables.iter().any(has_rows), "a table has sample rows");
}

// AC: AP-05.1
#[tokio::test]
async fn ap_05_1_a_confirmed_batch_is_in_the_next_answer() {
    let live = LiveServer::start("v1-document").await;
    let made = make_api_token(&live.server, &live.server.owner_token, None, "read").await;
    let mut owner = live.owner_joins(1).await;
    let renamed = batch_message(1, 1, rename_diagram("Library while live"));
    owner.send(renamed).await;
    let confirmed = owner.receive().await;
    assert_eq!(confirmed["type"], "batch", "{confirmed}");

    let path = library_document_path();
    let answer = live
        .send_request(v1_request(Method::GET, &path, Some(&made.token)))
        .await;
    assert_v1_answer(&answer, &path);
    assert_described(&Method::GET, &path, &answer);
    assert_eq!(answer.status, StatusCode::OK);
    let data = answer.json()["data"].clone();
    assert_eq!(data["revision"], 2);
    assert_eq!(data["document"]["name"], "Library while live");
}

// AC: AP-05.3
#[tokio::test]
async fn ap_05_3_nothing_that_stands_beside_the_document_is_in_it() {
    let server = SharingServer::start("v1-document-alone").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let thread_id = numbered_id(1);
    let message_id = numbered_id(2);
    let thread_text = "Who counts the returned books?";
    let version_id = server
        .tag_version("Before the move", "Kept for the auditors", 1)
        .await;
    grant_member(&server, LIBRARY_ID, AccessLevel::Comment).await;
    let started = start_thread(
        &server,
        &server.owner_token,
        &thread_id,
        &message_id,
        &json!({ "kind": "table", "id": "books" }),
        thread_text,
    )
    .await;
    assert_eq!(started.status, StatusCode::CREATED);
    let share_id = server.make_public().await;
    let owner_id = owner_user_id(&server).await;

    let answer = v1_get(&server, &library_document_path(), Some(&made.token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    let body = answer.json();
    let field_names = |value: &Value| -> Vec<String> {
        let mut names: Vec<String> = value
            .as_object()
            .expect("an object")
            .keys()
            .cloned()
            .collect();
        names.sort_unstable();
        names
    };
    assert_eq!(field_names(&body), ["data"]);
    assert_eq!(
        field_names(&body["data"]),
        ["document", "revision", "updated_at"]
    );
    assert_eq!(
        field_names(&body["data"]["document"]),
        [
            "dbml_text",
            "description",
            "dialect",
            "format",
            "format_version",
            "id",
            "layout",
            "meta",
            "name",
            "schema",
            "settings"
        ]
    );
    let text = text_of(&answer);
    for (beside, meaning) in [
        (thread_text, "a thread's text"),
        (thread_id.as_str(), "a thread"),
        (message_id.as_str(), "a message"),
        (version_id.as_str(), "a version"),
        ("Before the move", "a version's name"),
        ("Kept for the auditors", "a version's note"),
        (share_id.as_str(), "the share id"),
        (owner_id.as_str(), "the owner"),
        (MEMBER_USER_ID, "a person with a grant"),
        (OWNER_NAME, "the owner's name"),
        (OWNER_EMAIL, "the owner's email address"),
    ] {
        assert!(!text.contains(beside), "the answer has {meaning}");
    }
}
