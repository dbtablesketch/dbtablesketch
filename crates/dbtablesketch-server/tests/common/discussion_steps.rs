//! Steps of the tests with discussions: requests to start and answer them, changes of the document
//! that people have made live, and a discussion that is there from the start.

use axum::http::{Method, StatusCode};
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::live::{LiveBatch, LiveDocument};
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::diagrams::service::list_fields_of;
use dbtablesketch_server::features::discussions::anchor::{
    named_objects, names_of_removed, objects_of,
};
use dbtablesketch_server::features::live::repository::{AppendOutcome, BatchContent, NewBatch};
use serde_json::value::RawValue;
use serde_json::{Value, json};

use super::sharing_server::{Answer, LIBRARY_ID, SharingServer};
use super::team_server::MEMBER_USER_ID;
use super::{TestDatabase, fixed_now};

/// A UUID v7 for each number, for threads and messages.
pub fn numbered_id(number: u64) -> String {
    format!("0193b8a0-0000-7000-8000-{number:012x}")
}

/// How the text of a message mentions the account with this id.
pub fn mention_of(user_id: &str) -> String {
    format!("@{{{user_id}}}")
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

/// Starts a canvas thread on the library, whose pin is there.
pub async fn start_pinned(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
    anchor: &Value,
    pin: &Value,
) -> Answer {
    let body = json!({
        "thread_id": thread_id,
        "message_id": message_id,
        "anchor": anchor,
        "pin": pin,
        "text": "Is this in the right place?",
    });
    server
        .send(
            Method::POST,
            &discussions_path(LIBRARY_ID),
            Some(&body.to_string()),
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
    let objects_before = named_objects(&read.diagram);
    let mut live_document = LiveDocument::new(read.diagram, revision);
    let run = live_document
        .run(
            LiveBatch {
                operations: &operations,
                created_ids: &[],
                updated_at: "2026-12-28T10:00:00.000Z",
                code_changes: None,
            },
            &mut || "made".to_owned(),
        )
        .expect("the batch runs");
    let new_batch = NewBatch {
        diagram_id: LIBRARY_ID.to_owned(),
        revision: stored.revision + 1,
        batch_id: format!("batch-{}", stored.revision + 1),
        content: BatchContent {
            operations: Some(
                RawValue::from_string(operations.to_string()).expect("the list is JSON"),
            ),
            schema_change: None,
            code_changes: None,
            is_code_written_again: false,
            first_text: None,
            created_ids: run.created_ids,
            updated_at: run.updated_at,
            connection_id: None,
            replaced: Vec::new(),
        },
        written: run.written,
        list_fields: list_fields_of(live_document.diagram()).expect("the list fields"),
        removed_objects: names_of_removed(objects_before, &objects_of(live_document.diagram())),
        created_at: fixed_now(),
        applied_proposal: None,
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

/// The id of the thread with this number of [`insert_threads`].
pub fn inserted_thread_id(number: i64) -> String {
    format!("0193b8a0-0000-7000-8001-{number:012}")
}

/// The id of the message of [`insert_threads`] that was stored at this count.
pub fn inserted_message_id(stored_at_count: i64) -> String {
    format!("0193b8a0-0000-7000-8002-{stored_at_count:012}")
}

/// Stores many open threads of one person's in a diagram without any, straight in the tables. The
/// thread with the number `n` is about the table `table-n`. Every thread gets its first message, in the
/// order of their numbers, then every thread its second, and so on.
pub async fn insert_threads(
    database: &TestDatabase,
    diagram_id: &str,
    user_id: &str,
    thread_count: i64,
    message_count: i64,
) {
    let total_count = (thread_count * message_count).to_string();
    let earlier_count = (thread_count * (message_count - 1)).to_string();
    let (thread_count, message_count) = (thread_count.to_string(), message_count.to_string());
    database
        .execute(
            "INSERT INTO discussion_threads (id, diagram_id, anchor_kind, anchor_id, started_by, \
             created_at, last_message_number, newest_stored_at_count) \
             WITH RECURSIVE numbers (number) AS (SELECT 1 UNION ALL SELECT number + 1 FROM numbers \
             WHERE number < CAST(CAST(? AS TEXT) AS BIGINT)) \
             SELECT '0193b8a0-0000-7000-8001-' \
             || SUBSTR(CAST(1000000000000 + number AS TEXT), 2), CAST(? AS TEXT), 'table', \
             'table-' || CAST(number AS TEXT), CAST(? AS TEXT), '2026-12-13T09:30:00Z', \
             CAST(CAST(? AS TEXT) AS BIGINT), CAST(CAST(? AS TEXT) AS BIGINT) + number FROM numbers",
            &[
                &thread_count,
                diagram_id,
                user_id,
                &message_count,
                &earlier_count,
            ],
        )
        .await;
    // Counted back from the thread's newest message, which has the highest number.
    database
        .execute(
            "INSERT INTO discussion_messages (id, thread_id, number, author_user_id, text, \
             created_at, stored_at_count) \
             WITH RECURSIVE numbers (number) AS (SELECT 1 UNION ALL SELECT number + 1 FROM numbers \
             WHERE number < CAST(CAST(? AS TEXT) AS BIGINT)), \
             placed_messages (thread_id, number, stored_at_count) AS ( \
             SELECT discussion_threads.id, numbers.number, \
             discussion_threads.newest_stored_at_count \
             - (discussion_threads.last_message_number - numbers.number) \
             * CAST(CAST(? AS TEXT) AS BIGINT) \
             FROM discussion_threads CROSS JOIN numbers WHERE discussion_threads.diagram_id = ?) \
             SELECT '0193b8a0-0000-7000-8002-' \
             || SUBSTR(CAST(1000000000000 + stored_at_count AS TEXT), 2), thread_id, number, \
             CAST(? AS TEXT), 'Why is this here?', '2026-12-13T09:30:00Z', stored_at_count \
             FROM placed_messages",
            &[&message_count, &thread_count, diagram_id, user_id],
        )
        .await;
    database
        .execute(
            "UPDATE diagrams SET discussion_count = CAST(CAST(? AS TEXT) AS BIGINT) WHERE id = ?",
            &[&total_count, diagram_id],
        )
        .await;
}

/// The id of the library's owner, who is the only other account beside the member.
pub async fn owner_user_id(server: &SharingServer) -> String {
    server
        .database
        .text("SELECT id FROM users WHERE id <> ?", &[MEMBER_USER_ID])
        .await
}

/// The id of the library's owner, whoever else has an account.
async fn library_owner_id(server: &SharingServer) -> String {
    server
        .database
        .text(
            "SELECT owner_user_id FROM diagrams WHERE id = ?",
            &[LIBRARY_ID],
        )
        .await
}

/// Gives the member this level on a diagram, which they have none on.
pub async fn grant_member(server: &SharingServer, diagram_id: &str, level: AccessLevel) {
    server
        .database
        .execute(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
            &[diagram_id, MEMBER_USER_ID, level.as_str()],
        )
        .await;
}

/// Reads below the library's discussions, `/summary` for example, which has to be there.
pub async fn read_discussions(server: &SharingServer, session_token: &str, path: &str) -> Value {
    let path = format!("{}{path}", discussions_path(LIBRARY_ID));
    let answer = server
        .send(Method::GET, &path, None, Some(session_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

/// Marks a thread of the library as read up to a message.
pub async fn mark_read(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
) -> Answer {
    server
        .send(
            Method::PUT,
            &format!("{}/{thread_id}/read", discussions_path(LIBRARY_ID)),
            Some(&json!({ "message_id": message_id }).to_string()),
            Some(session_token),
        )
        .await
}

pub fn message_path(thread_id: &str, message_id: &str) -> String {
    format!("{}/{message_id}", messages_path(LIBRARY_ID, thread_id))
}

/// Gives a message of the library another text.
pub async fn change_message(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
    text: &str,
) -> Answer {
    server
        .send(
            Method::PUT,
            &message_path(thread_id, message_id),
            Some(&json!({ "text": text }).to_string()),
            Some(session_token),
        )
        .await
}

/// Deletes a message of the library.
pub async fn delete_message(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
) -> Answer {
    let path = message_path(thread_id, message_id);
    server
        .send(Method::DELETE, &path, None, Some(session_token))
        .await
}

/// Deletes a thread of the library.
pub async fn delete_thread(server: &SharingServer, session_token: &str, thread_id: &str) -> Answer {
    let path = format!("{}/{thread_id}", discussions_path(LIBRARY_ID));
    server
        .send(Method::DELETE, &path, None, Some(session_token))
        .await
}

/// The library's `discussion_count`.
pub async fn discussion_count(server: &SharingServer) -> i64 {
    server
        .database
        .count(
            "SELECT discussion_count FROM diagrams WHERE id = ?",
            &[LIBRARY_ID],
        )
        .await
}

/// A server whose member has this level on the library. Both people have looked at its discussions, so
/// each message of somebody else from now on is unread.
pub async fn start_discussing(test_name: &str, level: AccessLevel) -> SharingServer {
    let server = SharingServer::start(&format!("discussion-{test_name}")).await;
    grant_member(&server, LIBRARY_ID, level).await;
    for session_token in [&server.owner_token, &server.member_token] {
        read_discussions(&server, session_token, "/summary").await;
    }
    server
}

/// Starts a thread about the whole library, which has to work.
pub async fn has_started(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
    text: &str,
) {
    let anchor = json!({ "kind": "diagram" });
    let started = start_thread(server, session_token, thread_id, message_id, &anchor, text).await;
    assert_eq!(started.status, StatusCode::CREATED);
}

/// Answers in a thread of the library, which has to work.
pub async fn has_answered(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
    text: &str,
) {
    let answered = add_message(server, session_token, thread_id, message_id, text).await;
    assert_eq!(answered.status, StatusCode::CREATED);
}

/// Whether this text is in any row of any table.
pub async fn is_stored_anywhere(database: &TestDatabase, text: &str) -> bool {
    database
        .contents()
        .await
        .values()
        .flatten()
        .any(|row| row.contains(text))
}

/// Discusses the library as two people do: the owner starts five threads, the member, who has to have
/// comment, answers in the first one, mentions the owner there and resolves the second. The third is a
/// canvas thread. Everything is stored through the API.
pub async fn discuss_library(server: &SharingServer) {
    let anchors = [
        json!({ "kind": "diagram" }),
        json!({ "kind": "table", "id": "books" }),
        json!({ "kind": "table", "id": "books" }),
        json!({ "kind": "table", "id": "loans" }),
        json!({ "kind": "table", "id": "members" }),
    ];
    let count_before = discussion_count(server).await;
    let mut thread_ids = Vec::new();
    for (thread_number, anchor) in (0x100_u64..).zip(&anchors) {
        let thread_id = numbered_id(thread_number);
        let message_id = numbered_id(thread_number + 0x100);
        let text = "Is this complete?";
        let owner_token = &server.owner_token;
        let started = if thread_number == 0x102 {
            let pin = json!({ "x": 20.5, "y": 40.5 });
            start_pinned(server, owner_token, &thread_id, &message_id, anchor, &pin).await
        } else {
            start_thread(server, owner_token, &thread_id, &message_id, anchor, text).await
        };
        assert_eq!(started.status, StatusCode::CREATED);
        thread_ids.push(thread_id);
    }
    let member_token = &server.member_token;
    let answer_id = numbered_id(0x300);
    has_answered(server, member_token, &thread_ids[0], &answer_id, "Not yet.").await;
    let question = format!("Is it, {}?", mention_of(&library_owner_id(server).await));
    let question_id = numbered_id(0x301);
    has_answered(
        server,
        member_token,
        &thread_ids[0],
        &question_id,
        &question,
    )
    .await;
    let resolved = server
        .send(
            Method::PUT,
            &format!("{}/{}/status", discussions_path(LIBRARY_ID), thread_ids[1]),
            Some(&json!({ "status": "resolved" }).to_string()),
            Some(member_token),
        )
        .await;
    assert_eq!(resolved.status, StatusCode::OK);
    assert_eq!(discussion_count(server).await, count_before + 8);
}
