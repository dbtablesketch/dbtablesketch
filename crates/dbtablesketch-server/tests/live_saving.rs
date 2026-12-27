//! One way to save (RT-07): a whole document saved by an editor without a connection takes its place
//! in the order of the live changes (RT-07.4), every reader has each confirmed change (RT-07.3), and a
//! version is tagged while others edit. SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL`
//! is set.

mod common;

use axum::http::header::ETAG;
use axum::http::{Method, StatusCode};
use dbtablesketch_core::file_format::{read_document, write_compact_json};
use serde_json::{Value, json};

use common::live_client::{LiveServer, batch_message, rename_diagram};
use common::sharing_server::{Answer, LIBRARY_DOCUMENT, diagram_path, respaced_library};
use common::team_server::MEMBER_USER_ID;

/// How many batches every reader is asked after.
const BATCH_COUNT: i64 = 50;

/// The library with this name, as an editor saves it.
fn library_named(name: &str) -> String {
    let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    library["name"] = json!(name);
    library.to_string()
}

async fn save(live: &LiveServer, base_revision: i64, document: &str, token: &str) -> Answer {
    let path = format!("{}?base_revision={base_revision}", diagram_path());
    live.send(Method::PUT, &path, Some(document), token).await
}

async fn tag(live: &LiveServer, body: Value) -> Answer {
    let path = format!("{}/versions", diagram_path());
    let token = &live.server.owner_token;
    live.send(Method::POST, &path, Some(&body.to_string()), token)
        .await
}

async fn read(live: &LiveServer, path: &str) -> Answer {
    let answer = live
        .send(Method::GET, path, None, &live.server.owner_token)
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{path}");
    answer
}

fn add_table(table_id: &str) -> Value {
    json!([{ "op": "table.add", "position": { "x": 0, "y": 0 }, "table": {
        "id": table_id, "name": table_id,
        "columns": [{ "id": format!("{table_id}.id"), "name": "id" }],
    } }])
}

// AC: RT-07.3
#[tokio::test]
async fn rt_07_3_every_reader_has_each_confirmed_change_at_once() {
    let live = LiveServer::start("readers").await;
    let shared_path = format!("/api/shared/{}", live.server.make_public().await);
    let table_count = live.stored().await.1["schema"]["tables"]
        .as_array()
        .expect("the library has tables")
        .len();
    let mut owner = live.owner_joins(1).await;
    for number in 1..=BATCH_COUNT {
        let name = format!("Library {number}");
        let mut operations = rename_diagram(&name);
        let added = add_table(&format!("shelf-{number}"));
        operations
            .as_array_mut()
            .expect("a list")
            .push(added[0].clone());
        owner.send(batch_message(number, number, operations)).await;
        let confirmed = owner.receive().await;
        let revision = number + 1;
        assert_eq!(confirmed["type"], "batch", "{confirmed}");
        assert_eq!(confirmed["revision"], revision);

        let list_item = read(&live, "/api/diagrams").await.json()[0].clone();
        let opened = read(&live, &diagram_path()).await.json();
        let shared = read(&live, &shared_path).await;
        assert_eq!(
            shared.header(ETAG),
            Some(format!("W/\"{revision}\"").as_str())
        );
        assert_eq!(list_item["name"], json!(name));
        let new_table_count = table_count + usize::try_from(number).expect("a small number");
        assert_eq!(list_item["table_count"], new_table_count);
        assert_eq!(opened["updated_at"], list_item["updated_at"]);
        for answer in [list_item, opened.clone(), shared.json()] {
            assert_eq!(answer["revision"], revision, "{number}");
        }
        for answer in [opened, shared.json()] {
            assert_eq!(answer["document"]["name"], json!(name));
            let tables = answer["document"]["schema"]["tables"].as_array();
            assert_eq!(tables.map(Vec::len), Some(new_table_count));
        }
    }
}

// AC: RT-07.4
#[tokio::test]
async fn rt_07_4_a_saved_document_reaches_everybody_as_one_change() {
    let live = LiveServer::start("saved").await;
    live.grant(Some("edit")).await;
    let share_id = live.server.make_public().await;
    let mut owner = live.owner_joins(1).await;
    owner
        .send(batch_message(1, 1, add_table("reading-rooms")))
        .await;
    assert_eq!(owner.receive().await["revision"], 2);

    let document = library_named("Saved without a connection");
    let answer = save(&live, 2, &document, &live.server.member_token).await;
    assert_eq!(answer.status, StatusCode::OK);
    let saved = answer.json();
    assert_eq!(saved["revision"], 3);
    assert_eq!(saved["visibility"], "public");
    assert_eq!(saved["share_id"], json!(share_id));

    let told = owner.receive().await;
    assert_eq!(told["type"], "batch", "{told}");
    assert_eq!(told["revision"], 3);
    assert_eq!(told["user_id"], MEMBER_USER_ID);
    assert_eq!(told["connection_id"], Value::Null);
    assert_eq!(
        told["operations"],
        json!([{ "op": "document.replace", "json": document }])
    );
    // What everybody reads is what an editor has that ran the batch.
    let (revision, mut stored) = live.stored().await;
    assert_eq!(revision, 3);
    assert_eq!(stored["meta"]["updated_at"], told["updated_at"]);
    let read_back = read_document(document.as_bytes()).expect("the document is readable");
    let mut expected: Value =
        serde_json::from_str(&write_compact_json(&read_back.diagram)).expect("JSON");
    expected["meta"]["updated_at"] = Value::Null;
    stored["meta"]["updated_at"] = Value::Null;
    assert_eq!(stored, expected);
    let list_item = read(&live, "/api/diagrams").await.json()[0].clone();
    assert_eq!(list_item["name"], "Saved without a connection");
    assert_eq!(list_item["updated_at"], saved["updated_at"]);

    // The order goes on, and who comes back gets the save as a batch too.
    owner
        .send(batch_message(2, 3, rename_diagram("After the save")))
        .await;
    assert_eq!(owner.receive().await["revision"], 4);
    owner.assert_was_told_nothing(4).await;
    let mut late = live.member_joins(2).await;
    let missed = late.receive_batches(2).await;
    assert_eq!(missed[0], told);
    assert_eq!(missed[1]["revision"], 4);
}

// AC: RT-07.4
#[tokio::test]
async fn rt_07_4_a_document_saved_from_an_older_revision_changes_nothing() {
    let live = LiveServer::start("saved-old").await;
    let mut owner = live.owner_joins(1).await;
    owner
        .send(batch_message(1, 1, rename_diagram("Changed live")))
        .await;
    assert_eq!(owner.receive().await["revision"], 2);
    let before = live.stored().await;
    let document = library_named("Overwritten");
    for base_revision in [1, 3] {
        let answer = save(&live, base_revision, &document, &live.server.owner_token).await;
        assert_eq!(answer.status, StatusCode::CONFLICT, "{base_revision}");
        assert_eq!(answer.error_code(), "revision_conflict");
        assert_eq!(answer.json()["error"]["revision"], 2);
    }
    assert_eq!(live.stored().await, before);
    owner.assert_was_told_nothing(2).await;

    // Of two at the same moment one is saved.
    let token = &live.server.owner_token;
    let (first, second) = tokio::join!(
        save(&live, 2, &document, token),
        save(&live, 2, &document, token)
    );
    let mut statuses = [first.status, second.status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::OK, StatusCode::CONFLICT]);
    assert_eq!(owner.receive().await["revision"], 3);
    owner.assert_was_told_nothing(3).await;
}

// AC: RT-07.4
#[tokio::test]
async fn rt_07_4_saving_while_others_edit_needs_edit() {
    let live = LiveServer::start("saved-level").await;
    let mut owner = live.owner_joins(1).await;
    let document = library_named("Not allowed");
    // The level is asked first, so an older revision tells nothing either.
    for base_revision in [1, 7] {
        live.grant(None).await;
        let answer = save(&live, base_revision, &document, &live.server.member_token).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{base_revision}");
        live.grant(Some("comment")).await;
        let answer = save(&live, base_revision, &document, &live.server.member_token).await;
        assert_eq!(answer.status, StatusCode::FORBIDDEN, "{base_revision}");
    }
    owner.assert_was_told_nothing(1).await;
    assert_eq!(live.stored().await.0, 1);
}

// AC: RT-07.4
#[tokio::test]
async fn rt_07_4_changes_of_another_server_are_met_before_a_document_is_saved() {
    let live = LiveServer::start("saved-other-server").await;
    let mut owner = live.owner_joins(1).await;
    // `server` answers as another server on the same database, where nobody is connected.
    live.server.save(1, &library_named("Elsewhere")).await;
    let document = library_named("Too late");
    let answer = save(&live, 1, &document, &live.server.owner_token).await;
    assert_eq!(answer.status, StatusCode::CONFLICT);
    assert_eq!(answer.json()["error"]["revision"], 2);
    assert_eq!(owner.receive().await, json!({ "type": "reload_needed" }));

    let mut owner = live.owner_joins(2).await;
    let answer = save(&live, 2, &document, &live.server.owner_token).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_eq!(owner.receive().await["revision"], 3);
}

#[tokio::test]
async fn a_document_with_dbml_text_is_saved_whole_while_others_are_connected() {
    let live = LiveServer::start("saved-text").await;
    let mut owner = live.owner_joins(1).await;
    let mut document: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("JSON");
    document["dbml_text"] = json!("// The library\n");
    let text = document.to_string();
    let answer = save(&live, 1, &text, &live.server.owner_token).await;
    assert_eq!(answer.status, StatusCode::OK);
    let told = owner.receive().await;
    assert_eq!(told["operations"][0]["json"], json!(text));
    // The text said nothing of the diagram, so it is written again as with any other change.
    assert_eq!(told["is_code_written_again"], true);
    let stored = live.stored().await.1["dbml_text"].clone();
    let stored = stored.as_str().expect("the diagram has a text");
    assert!(stored.contains("Table books"), "{stored}");

    // One that says what the diagram has stays as it is, byte for byte.
    let with_comment = format!("// Müller's 📚\n{stored}\n\n");
    document["dbml_text"] = json!(with_comment);
    let answer = save(&live, 2, &document.to_string(), &live.server.owner_token).await;
    assert_eq!(answer.status, StatusCode::OK);
    let told = owner.receive().await;
    assert_eq!(told["code_changes"], json!([]));
    assert_eq!(told["is_code_written_again"], false);
    assert_eq!(live.stored().await.1["dbml_text"], json!(with_comment));
}

#[tokio::test]
async fn a_document_saved_while_nobody_is_connected_is_stored_as_it_was_sent() {
    let live = LiveServer::start("saved-alone").await;
    let mut owner = live.owner_joins(1).await;
    owner
        .send(batch_message(1, 1, rename_diagram("Not written yet")))
        .await;
    assert_eq!(owner.receive().await["revision"], 2);
    drop(owner);
    // The server notices the end of a connection by itself; until then a save is a batch.
    let batch_count = || async {
        let database = &live.server.database;
        database
            .count("SELECT COUNT(*) FROM diagram_batches", &[])
            .await
    };
    let mut revision = 2;
    let document = respaced_library();
    loop {
        let stored_before = batch_count().await;
        let answer = save(&live, revision, &document, &live.server.owner_token).await;
        assert_eq!(answer.status, StatusCode::OK);
        revision += 1;
        assert_eq!(answer.json()["revision"], revision);
        if batch_count().await == stored_before {
            break;
        }
        tokio::task::yield_now().await;
    }
    let body = String::from_utf8(read(&live, &diagram_path()).await.body).expect("text");
    assert!(body.contains(document.trim()), "every byte is as sent");

    // What the server had open before the save is not written over it, and who joins has the save.
    live.tend_at(60).await;
    let (stored_revision, stored) = live.stored().await;
    assert_eq!(stored_revision, revision);
    assert_eq!(
        stored,
        serde_json::from_str::<Value>(&document).expect("JSON")
    );
    let mut owner = live.owner_joins(revision).await;
    owner
        .send(batch_message(2, revision, rename_diagram("Goes on")))
        .await;
    assert_eq!(owner.receive().await["revision"], revision + 1);
}

// The server half of RT-07.5.
#[tokio::test]
async fn a_version_without_a_revision_holds_everything_confirmed_before() {
    let live = LiveServer::start("tagged").await;
    let mut owner = live.owner_joins(1).await;
    for number in 1..=3 {
        let name = format!("Library {number}");
        owner
            .send(batch_message(number, number, rename_diagram(&name)))
            .await;
        assert_eq!(owner.receive().await["revision"], number + 1);
        let body = if number == 1 {
            json!({ "name": "While others edit", "revision": null })
        } else {
            json!({ "name": "While others edit" })
        };
        let answer = tag(&live, body).await;
        assert_eq!(answer.status, StatusCode::CREATED);
        let version = answer.json();
        assert_eq!(version["revision"], number + 1);
        let version_id = version["version_id"].as_str().expect("an id");
        let path = format!("{}/versions/{version_id}", diagram_path());
        let tagged = read(&live, &path).await.json();
        assert_eq!(tagged["revision"], number + 1);
        assert_eq!(tagged["document"], live.stored().await.1);
        assert_eq!(tagged["document"]["name"], json!(name));
    }
    let with_an_older_revision = tag(&live, json!({ "name": "Older", "revision": 2 })).await;
    assert_eq!(with_an_older_revision.status, StatusCode::CONFLICT);
}

// The server half of RT-07.5.
#[tokio::test]
async fn tagging_beside_many_changes_never_conflicts() {
    let live = LiveServer::start("tagged-beside").await;
    let mut owner = live.owner_joins(1).await;
    let changes = async {
        for number in 1..=BATCH_COUNT {
            let name = format!("Library {number}");
            owner
                .send(batch_message(number, number, rename_diagram(&name)))
                .await;
            assert_eq!(owner.receive().await["revision"], number + 1);
        }
    };
    let tags = async {
        for _ in 0..10 {
            let answer = tag(&live, json!({ "name": "Beside" })).await;
            assert_eq!(answer.status, StatusCode::CREATED);
            let version = answer.json();
            let version_id = version["version_id"].as_str().expect("an id");
            let path = format!("{}/versions/{version_id}", diagram_path());
            let document = read(&live, &path).await.json()["document"].clone();
            let revision = version["revision"].as_i64().expect("a revision");
            if revision > 1 {
                assert_eq!(document["name"], json!(format!("Library {}", revision - 1)));
            }
        }
    };
    tokio::join!(changes, tags);
}
