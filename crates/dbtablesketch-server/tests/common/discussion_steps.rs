//! Steps of the tests with discussions: requests to start and answer them, changes of the document
//! that people have made live, and a discussion that is there from the start.

use axum::http::Method;
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::live::{LiveBatch, LiveDocument};
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::diagrams::service::list_fields_of;
use dbtablesketch_server::features::live::repository::{AppendOutcome, BatchContent, NewBatch};
use serde_json::value::RawValue;
use serde_json::{Value, json};

use super::sharing_server::{Answer, LIBRARY_ID, SharingServer};
use super::{TestDatabase, fixed_now};

/// A UUID v7 for each number, for threads and messages.
pub fn numbered_id(number: u64) -> String {
    format!("0193b8a0-0000-7000-8000-{number:012x}")
}

pub fn thread_body(thread_id: &str, message_id: &str, anchor: &Value, text: &str) -> String {
    json!({
        "thread_id": thread_id,
        "message_id": message_id,
        "anchor": anchor,
        "text": text,
    })
    .to_string()
}

pub fn message_body(message_id: &str, text: &str) -> String {
    json!({ "message_id": message_id, "text": text }).to_string()
}

pub fn discussions_path(diagram_id: &str) -> String {
    format!("/api/diagrams/{diagram_id}/discussions")
}

pub fn messages_path(diagram_id: &str, thread_id: &str) -> String {
    format!("{}/{thread_id}/messages", discussions_path(diagram_id))
}

/// Starts a thread on the library.
pub async fn start_thread(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
    anchor: &Value,
    text: &str,
) -> Answer {
    server
        .send(
            Method::POST,
            &discussions_path(LIBRARY_ID),
            Some(&thread_body(thread_id, message_id, anchor, text)),
            Some(session_token),
        )
        .await
}

/// Answers in a thread of the library.
pub async fn add_message(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
    text: &str,
) -> Answer {
    server
        .send(
            Method::POST,
            &messages_path(LIBRARY_ID, thread_id),
            Some(&message_body(message_id, text)),
            Some(session_token),
        )
        .await
}

/// Changes the library as an editor does live: the change is a confirmed batch, which is not in the
/// stored document.
pub async fn change_library(server: &SharingServer, owner_user_id: &str, operations: Value) {
    let state = server.state();
    let stored = state
        .diagrams
        .find(LIBRARY_ID)
        .await
        .expect("the diagram is read")
        .expect("the library is there");
    let read = read_document(stored.document.as_bytes()).expect("the library is readable");
    let revision = u64::try_from(stored.revision).expect("a small number");
    let mut live_document = LiveDocument::new(read.diagram, revision);
    let run = live_document
        .run(
            LiveBatch {
                operations: &operations,
                created_ids: &[],
                updated_at: "2026-12-28T10:00:00.000Z",
            },
            &mut || "made".to_owned(),
        )
        .expect("the batch runs");
    let new_batch = NewBatch {
        diagram_id: LIBRARY_ID.to_owned(),
        revision: stored.revision + 1,
        batch_id: format!("batch-{}", stored.revision + 1),
        content: BatchContent {
            operations: RawValue::from_string(operations.to_string()).expect("the list is JSON"),
            created_ids: run.created_ids,
            updated_at: run.updated_at,
            connection_id: None,
            replaced: Vec::new(),
        },
        written: run.written,
        list_fields: list_fields_of(live_document.diagram()).expect("the list fields"),
        created_at: fixed_now(),
    };
    let appended = state
        .batches
        .append_batch(LevelCheck::new(owner_user_id, AccessLevel::Edit), new_batch)
        .await
        .expect("the batch is stored");
    assert!(matches!(appended, AppendOutcome::Stored { .. }));
}

/// Stores an open thread about a diagram without any, with one message whose id is the thread's.
pub async fn insert_thread(
    database: &TestDatabase,
    thread_id: &str,
    diagram_id: &str,
    user_id: &str,
) {
    database
        .execute(
            "UPDATE diagrams SET discussion_count = 1 WHERE id = ?",
            &[diagram_id],
        )
        .await;
    database
        .execute(
            "INSERT INTO discussion_threads (id, diagram_id, anchor_kind, started_by, created_at, \
             last_message_number, newest_stored_at_count) \
             VALUES (?, ?, 'diagram', ?, '2026-12-13T09:30:00Z', 1, 1)",
            &[thread_id, diagram_id, user_id],
        )
        .await;
    database
        .execute(
            "INSERT INTO discussion_messages (id, thread_id, number, author_user_id, text, \
             created_at, stored_at_count) \
             VALUES (?, ?, 1, ?, 'Is this finished?', '2026-12-13T09:30:00Z', 1)",
            &[thread_id, thread_id, user_id],
        )
        .await;
}
