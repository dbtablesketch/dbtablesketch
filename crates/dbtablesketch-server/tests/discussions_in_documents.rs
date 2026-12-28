//! Discussions are in nothing made from the document, and stay with their objects when these get
//! another name (DS-01.4, DS-01.5), over the real router and a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a text, a name or an
//! id.

mod common;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, DATE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use serde_json::{Value, json};

use common::discussion_steps::{
    change_library, discuss_library, numbered_id, owner_user_id, read_discussions,
    start_discussing, start_thread,
};
use common::sharing_server::{Answer, LIBRARY_DOCUMENT, SharingServer, diagram_path};

const GROUP_ID: &str = "lending";
const NOTE_ID: &str = "reminder";

/// Everything the owner reads that is made from the document, with its name for the messages.
async fn answers_from_the_document(
    server: &SharingServer,
    version_id: &str,
) -> Vec<(&'static str, Answer)> {
    let mut answers = Vec::new();
    for (name, path) in [
        ("the diagram", diagram_path()),
        ("the list", "/api/diagrams".to_owned()),
        ("the thumbnail", format!("{}/thumbnail", diagram_path())),
        ("the versions", format!("{}/versions", diagram_path())),
        (
            "a version",
            format!("{}/versions/{version_id}", diagram_path()),
        ),
    ] {
        let mut answer = server
            .send(Method::GET, &path, None, Some(&server.owner_token))
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{name}");
        answer.headers.remove(DATE);
        answers.push((name, answer));
    }
    answers
}

async fn upload_thumbnail(server: &SharingServer) {
    let request = Request::put(format!("{}/thumbnail?revision=1", diagram_path()))
        .header(CONTENT_TYPE, "image/webp")
        .header(
            COOKIE,
            format!("dbtablesketch_session={}", server.owner_token),
        )
        .body(Body::from("a small image"))
        .expect("the request is valid");
    let uploaded = server.send_request(request).await;
    assert_eq!(uploaded.status, StatusCode::NO_CONTENT);
}

/// The document of a version as the owner reads it.
async fn version_document(server: &SharingServer, version_id: &str) -> Value {
    let path = format!("{}/versions/{version_id}", diagram_path());
    let answer = server
        .send(Method::GET, &path, None, Some(&server.owner_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    let document = answer.json()["document"].clone();
    assert!(document.is_object(), "the answer has the document");
    document
}

// AC: DS-01.5
#[tokio::test]
async fn ds_01_5_five_threads_are_in_nothing_made_from_the_document() {
    let server = start_discussing("documents", AccessLevel::Comment).await;
    upload_thumbnail(&server).await;
    let version_id = server.tag_version("Before", "", 1).await;
    let answers_before = answers_from_the_document(&server, &version_id).await;

    discuss_library(&server).await;

    let answers_after = answers_from_the_document(&server, &version_id).await;
    for ((name, before), (_, after)) in answers_before.iter().zip(&answers_after) {
        assert!(after.headers == before.headers, "{name}: the headers");
        assert!(after.body == before.body, "{name}: the body");
    }

    // A version tagged while there are threads has the same document as the one from before.
    let later_version_id = server.tag_version("After", "", 1).await;
    let later_document = version_document(&server, &later_version_id).await;
    assert!(later_document == version_document(&server, &version_id).await);
}

/// The library with a group and a note, in which the table `books`, the group and the note have these
/// names.
fn library_with_names([table_name, group_name, note_name]: [&str; 3]) -> String {
    let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    let schema = &mut library["schema"];
    let table = schema["tables"]
        .as_array_mut()
        .expect("the library has tables")
        .iter_mut()
        .find(|table| table["id"] == "books")
        .expect("the library has the table");
    table["name"] = json!(table_name);
    schema["groups"] =
        json!([{ "id": GROUP_ID, "name": group_name, "color": "#2563eb", "comment": "" }]);
    schema["notes"] = json!([{ "id": NOTE_ID, "name": note_name, "content": "Ask about fees",
        "color": "yellow", "font_size": "m", "group_id": null }]);
    let layout = &mut library["layout"];
    layout["groups"][GROUP_ID] =
        json!({ "x": 20, "y": 800, "width": 280, "height": 234, "collapsed": false });
    layout["notes"][NOTE_ID] = json!({ "x": 640, "y": 800, "width": 300, "height": 120 });
    library.to_string()
}

// AC: DS-01.4
#[tokio::test]
async fn ds_01_4_a_renamed_table_group_and_note_keep_their_threads() {
    let server = start_discussing("renamed", AccessLevel::Comment).await;
    let owner_token = &server.owner_token;
    let first_names = library_with_names(["books", "Lending", "Reminder"]);
    server.save(1, &first_names).await;
    for (number, anchor) in (1..).zip(renamed_anchors()) {
        let thread_id = numbered_id(number);
        let message_id = numbered_id(number + 0x10);
        let text = "Is this name right?";
        let started =
            start_thread(&server, owner_token, &thread_id, &message_id, &anchor, text).await;
        assert_eq!(started.status, StatusCode::CREATED);
    }
    let list_before = read_discussions(&server, owner_token, "").await;
    let listed_anchors: Vec<_> = list_before["threads"]
        .as_array()
        .expect("the list has threads")
        .iter()
        .map(|thread| thread["anchor"].clone())
        .rev()
        .collect();
    assert!(listed_anchors == renamed_anchors(), "one thread for each");

    // All three get other names, first in a save and then in a live batch.
    let saved_names = library_with_names(["titles", "Loans", "Fees"]);
    server.save(2, &saved_names).await;
    let list_after_save = read_discussions(&server, owner_token, "").await;
    assert!(list_after_save == list_before, "after a save");

    let owner_user_id = owner_user_id(&server).await;
    let renames = json!([
        { "op": "table.update", "id": "books", "set": { "name": "volumes" } },
        { "op": "group.update", "id": GROUP_ID, "set": { "name": "Desk" } },
        { "op": "note.update", "id": NOTE_ID, "set": { "name": "Charges" } },
    ]);
    change_library(&server, &owner_user_id, renames).await;
    let list_after_batch = read_discussions(&server, owner_token, "").await;
    assert!(list_after_batch == list_before, "after a batch");
}

/// What gets another name, as the threads name it.
fn renamed_anchors() -> [Value; 3] {
    [
        json!({ "kind": "table", "id": "books" }),
        json!({ "kind": "group", "id": GROUP_ID }),
        json!({ "kind": "note", "id": NOTE_ID }),
    ]
}
