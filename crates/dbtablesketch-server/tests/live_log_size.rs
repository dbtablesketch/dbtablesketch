//! What the confirmed batches of a diagram take in the database when somebody without a live connection
//! saves whole documents beside others (RT-07.4): each save is a batch, and only the newest stay.
//! SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::live::repository::MOST_BATCH_BYTES;
use serde_json::{Value, json};

use common::live_client::{LiveServer, batch_message, join_message, rename_diagram};
use common::sharing_server::{LIBRARY_DOCUMENT, diagram_path};

/// How long the text is that makes the library as large as a diagram with many tables.
const COMMENT_BYTES: usize = 3_000_000;

/// How many whole documents are saved, one with each autosave.
const SAVE_COUNT: i64 = 20;

/// A library whose first table has a long comment.
fn large_library(number: i64) -> String {
    let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    library["name"] = json!(format!("Library {number}"));
    library["schema"]["tables"][0]["comment"] = json!("a".repeat(COMMENT_BYTES));
    library.to_string()
}

/// How many batches the library has, and how many bytes they take.
async fn stored_batches(live: &LiveServer) -> (i64, i64) {
    let rows = live
        .server
        .database
        .text_rows(
            "SELECT CAST(COUNT(*) AS TEXT), \
             CAST(SUM(octet_length(batch) + octet_length(written_fields)) AS TEXT) \
             FROM diagram_batches",
            &[],
        )
        .await;
    let number = |text: &String| text.parse().expect("a number");
    (number(&rows[0][0]), number(&rows[0][1]))
}

#[tokio::test]
async fn whole_documents_saved_beside_others_do_not_fill_the_database() {
    let live = LiveServer::start("log-size").await;
    live.grant(Some("edit")).await;
    let mut owner = live.owner_joins(1).await;
    for number in 1..=SAVE_COUNT {
        let path = format!("{}?base_revision={number}", diagram_path());
        let document = large_library(number);
        let token = &live.server.member_token;
        let answer = live.send(Method::PUT, &path, Some(&document), token).await;
        assert_eq!(answer.status, StatusCode::OK, "{number}");
        assert_eq!(owner.receive().await["revision"], number + 1);
    }
    let document_bytes = i64::try_from(COMMENT_BYTES).expect("a small number");
    let (batch_count, batch_bytes) = stored_batches(&live).await;
    assert_eq!(batch_count, SAVE_COUNT);
    assert!(batch_bytes > SAVE_COUNT * document_bytes, "{batch_bytes}");

    // Only what is in the stored document may go, which is written after 10 seconds.
    live.tend_at(10).await;
    let (batch_count, batch_bytes) = stored_batches(&live).await;
    // The last one that fits can begin just under the limit.
    let most_bytes = MOST_BATCH_BYTES + document_bytes * 11 / 10;
    assert!(
        batch_bytes < most_bytes,
        "{batch_count} batches with {batch_bytes} bytes"
    );
    assert!(batch_bytes >= MOST_BATCH_BYTES, "{batch_bytes}");

    // Whoever is connected goes on as before, and hears nothing of it.
    let last_revision = SAVE_COUNT + 1;
    owner
        .send(batch_message(1, last_revision, rename_diagram("Branches")))
        .await;
    let confirmed = owner.receive().await;
    assert_eq!(confirmed["type"], "batch", "{confirmed}");
    assert_eq!(confirmed["revision"], last_revision + 1);
    let (revision, stored) = live.stored().await;
    assert_eq!(revision, last_revision + 1);
    assert_eq!(stored["name"], "Branches");

    // Coming back with a revision whose changes are there gets them, and with an older one loads again.
    let token = &live.server.member_token;
    let (mut member, _) = live.join(token, last_revision - 1).await;
    let missing = member.receive_batches(2).await;
    assert_eq!(missing[0]["revision"], last_revision);
    let mut late = live.connect(token).await;
    late.send(join_message(1)).await;
    assert_eq!(late.receive().await["type"], "reload_needed");
}

#[tokio::test]
async fn usual_changes_stay_for_whoever_comes_back() {
    let live = LiveServer::start("log-size-usual").await;
    let mut owner = live.owner_joins(1).await;
    for number in 1..=SAVE_COUNT {
        let operations = rename_diagram(&format!("Library {number}"));
        owner.send(batch_message(number, number, operations)).await;
        owner.receive().await;
    }
    drop(owner);
    // Nobody receives by now or soon, so the stored batches are measured when the document is written.
    live.tend_at(10).await;
    assert_eq!(stored_batches(&live).await.0, SAVE_COUNT);
}
