//! What is left of a discussion after a message, a diagram or an account is deleted (DS-01.7, DS-04.2,
//! DS-06.4, DS-06.5), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a text, a name or an id.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use serde_json::{Value, json};

use common::discussion_steps::{
    change_message, delete_message, delete_thread, discussion_count, discussions_path,
    has_answered, has_started, is_stored_anywhere, mark_read, mention_of, numbered_id,
    read_discussions, start_discussing,
};
use common::sharing_server::{LIBRARY_ID, MEMBER_EMAIL, SharingServer, diagram_path};
use common::team_server::MEMBER_USER_ID;
use common::user_requests::USERS_PATH;
use common::valid_password;

const MEMBER_NAME: &str = "Grace Hopper";

/// Every table of the discussions.
const DISCUSSION_TABLES: [&str; 5] = [
    "diagram_discussion_reads",
    "discussion_mentions",
    "discussion_messages",
    "discussion_reads",
    "discussion_threads",
];

/// The rows of every table of the discussions.
async fn discussion_rows(server: &SharingServer) -> Vec<String> {
    let mut contents = server.database.contents().await;
    DISCUSSION_TABLES
        .iter()
        .flat_map(|table_name| contents.remove(*table_name).expect("the table is there"))
        .collect()
}

async fn has_deleted(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    message_id: &str,
) {
    let deleted = delete_message(server, session_token, thread_id, message_id).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
}

async fn open_threads(server: &SharingServer, session_token: &str) -> Vec<Value> {
    let list = read_discussions(server, session_token, "").await;
    list["threads"].as_array().expect("a list").clone()
}

// AC: DS-06.5
#[tokio::test]
async fn ds_06_5_a_first_message_with_answers_stays_without_its_text() {
    let server = start_discussing("first-deleted", AccessLevel::Comment).await;
    let member_token = &server.member_token;
    let (thread_id, first_id, answer_id) = (numbered_id(1), numbered_id(2), numbered_id(3));
    has_started(&server, member_token, &thread_id, &first_id, "Typed first").await;
    has_answered(&server, member_token, &thread_id, &answer_id, "Second").await;
    let count_before = discussion_count(&server).await;

    has_deleted(&server, member_token, &thread_id, &first_id).await;

    assert!(!is_stored_anywhere(&server.database, "Typed first").await);
    assert_eq!(discussion_count(&server).await, count_before + 1);
    let thread = read_discussions(&server, member_token, &format!("/{thread_id}")).await;
    let messages = thread["messages"].as_array().expect("the messages");
    assert_eq!(messages.len(), 2);
    assert_eq!(messages[0]["text"], Value::Null);
    assert_eq!(messages[0]["edited_at"], Value::Null);
    assert_eq!(messages[1]["text"], "Second");
    let threads = open_threads(&server, member_token).await;
    assert_eq!(threads.len(), 1);
    assert_eq!(threads[0]["first_message_beginning"], Value::Null);
    assert_eq!(threads[0]["answer_count"], 1);

    // It is deleted, so nothing more can be done with it.
    let contents_before = server.database.contents().await;
    let changed = change_message(&server, member_token, &thread_id, &first_id, "Back").await;
    let deleted = delete_message(&server, member_token, &thread_id, &first_id).await;
    for answer in [changed, deleted] {
        assert_eq!(answer.status, StatusCode::NOT_FOUND);
    }
    assert!(server.database.contents().await == contents_before);

    // The answer is the last one with a text, so the thread goes with it.
    has_deleted(&server, member_token, &thread_id, &answer_id).await;
    assert!(!is_stored_anywhere(&server.database, &thread_id).await);
    assert!(open_threads(&server, member_token).await.is_empty());
    assert_eq!(discussion_count(&server).await, count_before + 2);
}

// AC: DS-06.5
#[tokio::test]
async fn ds_06_5_a_deleted_answer_is_gone_with_its_place_and_its_unread_mark() {
    let server = start_discussing("answer-deleted", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let (thread_id, answer_id) = (numbered_id(1), numbered_id(3));
    has_started(&server, member_token, &thread_id, &numbered_id(2), "First").await;
    let other_thread_id = numbered_id(4);
    has_started(
        &server,
        member_token,
        &other_thread_id,
        &numbered_id(5),
        "Other",
    )
    .await;
    has_answered(&server, owner_token, &thread_id, &answer_id, "Typed second").await;
    let threads = open_threads(&server, member_token).await;
    assert!(threads[0]["id"] == json!(thread_id), "the newest is first");
    assert_eq!(threads[0]["is_unread"], true);

    has_deleted(&server, owner_token, &thread_id, &answer_id).await;

    assert!(!is_stored_anywhere(&server.database, "Typed second").await);
    assert!(!is_stored_anywhere(&server.database, &answer_id).await);
    let threads = open_threads(&server, member_token).await;
    assert_eq!(threads.len(), 2, "both are still in the list");
    assert!(threads[0]["id"] == json!(other_thread_id));
    assert!(threads[1]["id"] == json!(thread_id));
    assert_eq!(threads[1]["answer_count"], 0);
    assert_eq!(threads[1]["is_unread"], false);
    assert!(threads[1]["newest_message"]["author"]["id"] == json!(MEMBER_USER_ID));
    let summary = read_discussions(&server, member_token, "/summary").await;
    assert_eq!(summary["unread_count"], 0);

    // Its number is not given again, so a new answer is unread for whoever had read that one.
    has_answered(&server, owner_token, &thread_id, &numbered_id(6), "Third").await;
    let thread = read_discussions(&server, member_token, &format!("/{thread_id}")).await;
    assert_eq!(thread["messages"][1]["number"], 3);
    let threads = open_threads(&server, member_token).await;
    assert_eq!(threads[0]["is_unread"], true);
}

// AC: DS-06.5
#[tokio::test]
async fn ds_06_5_the_only_message_takes_its_thread_along() {
    let server = start_discussing("only-message", AccessLevel::Comment).await;
    let member_token = &server.member_token;
    let (thread_id, message_id) = (numbered_id(1), numbered_id(2));
    has_started(&server, member_token, &thread_id, &message_id, "Alone").await;
    let marked = mark_read(&server, &server.owner_token, &thread_id, &message_id).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);

    has_deleted(&server, member_token, &thread_id, &message_id).await;

    assert!(!is_stored_anywhere(&server.database, &thread_id).await);
    let summary = read_discussions(&server, member_token, "/summary").await;
    assert_eq!(summary["anchors"], json!([]));
}

// AC: DS-04.2
#[tokio::test]
async fn ds_04_2_changing_and_deleting_a_message_open_no_resolved_thread() {
    let server = start_discussing("stays-resolved", AccessLevel::Comment).await;
    let member_token = &server.member_token;
    let (thread_id, first_id, answer_id) = (numbered_id(1), numbered_id(2), numbered_id(3));
    has_started(&server, member_token, &thread_id, &first_id, "First").await;
    has_answered(&server, member_token, &thread_id, &answer_id, "Second").await;
    has_answered(&server, member_token, &thread_id, &numbered_id(4), "Third").await;
    let resolved = server
        .send(
            Method::PUT,
            &format!("{}/{thread_id}/status", discussions_path(LIBRARY_ID)),
            Some(&json!({ "status": "resolved" }).to_string()),
            Some(member_token),
        )
        .await;
    assert_eq!(resolved.status, StatusCode::OK);

    let changed = change_message(&server, member_token, &thread_id, &first_id, "New").await;
    assert_eq!(changed.status, StatusCode::OK);
    has_deleted(&server, member_token, &thread_id, &answer_id).await;
    has_deleted(&server, member_token, &thread_id, &first_id).await;

    let thread = read_discussions(&server, member_token, &format!("/{thread_id}")).await;
    let resolved_body = resolved.json();
    for field in ["status", "resolved_at", "resolved_by"] {
        assert!(thread[field] == resolved_body[field], "{field}");
    }
}

// AC: DS-01.7
#[tokio::test]
async fn ds_01_7_a_deleted_diagram_takes_its_discussions_along() {
    let server = start_discussing("diagram-deleted", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let (thread_id, message_id) = (numbered_id(1), numbered_id(2));
    let text = mention_of(MEMBER_USER_ID);
    has_started(&server, owner_token, &thread_id, &message_id, &text).await;
    let marked = mark_read(&server, member_token, &thread_id, &message_id).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
    let contents = server.database.contents().await;
    for table_name in DISCUSSION_TABLES {
        assert!(!contents[table_name].is_empty(), "nothing in {table_name}");
    }

    let deleted = server
        .send(Method::DELETE, &diagram_path(), None, Some(owner_token))
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert!(discussion_rows(&server).await.is_empty());
}

// AC: DS-01.7, DS-06.4
#[tokio::test]
async fn ds_01_7_a_deleted_account_leaves_its_messages_and_nothing_of_the_person() {
    for is_by_admin in [false, true] {
        let case = format!("by the admin: {is_by_admin}");
        let server = start_discussing("account-deleted", AccessLevel::Comment).await;
        let (owner_token, member_token) = (&server.owner_token, &server.member_token);
        // One the member started and resolved, and one of the owner's with an answer of the member's.
        // The member's own id is `numbered_id(2)`, so no message has it.
        let (members_thread_id, owners_thread_id) = (numbered_id(1), numbered_id(3));
        has_started(
            &server,
            member_token,
            &members_thread_id,
            &numbered_id(6),
            "Mine",
        )
        .await;
        has_started(
            &server,
            owner_token,
            &owners_thread_id,
            &numbered_id(4),
            &mention_of(MEMBER_USER_ID),
        )
        .await;
        has_answered(
            &server,
            member_token,
            &owners_thread_id,
            &numbered_id(5),
            "Kept",
        )
        .await;
        let marked = mark_read(&server, member_token, &owners_thread_id, &numbered_id(4)).await;
        assert_eq!(marked.status, StatusCode::NO_CONTENT, "{case}");
        let resolved = server
            .send(
                Method::PUT,
                &format!(
                    "{}/{members_thread_id}/status",
                    discussions_path(LIBRARY_ID)
                ),
                Some(&json!({ "status": "resolved" }).to_string()),
                Some(member_token),
            )
            .await;
        assert_eq!(resolved.status, StatusCode::OK, "{case}");
        let is_named = |rows: &[String]| {
            rows.iter().any(|row| {
                [MEMBER_USER_ID, MEMBER_NAME, MEMBER_EMAIL]
                    .iter()
                    .any(|secret| row.contains(secret))
            })
        };
        assert!(is_named(&discussion_rows(&server).await), "{case}: before");

        let (path, body, session_token) = if is_by_admin {
            (
                format!("{USERS_PATH}/{MEMBER_USER_ID}"),
                json!({ "confirmation": MEMBER_EMAIL, "new_owners": {} }),
                owner_token,
            )
        } else {
            (
                "/api/account".to_owned(),
                json!({ "confirmation": MEMBER_EMAIL, "password": valid_password() }),
                member_token,
            )
        };
        let deleted = server
            .send(
                Method::DELETE,
                &path,
                Some(&body.to_string()),
                Some(session_token),
            )
            .await;
        assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{case}");

        assert!(!is_named(&discussion_rows(&server).await), "{case}: after");
        let path = format!("/{members_thread_id}");
        let thread = read_discussions(&server, owner_token, &path).await;
        assert_eq!(thread["status"], "resolved", "{case}");
        for field in ["started_by", "resolved_by"] {
            assert_eq!(thread[field], Value::Null, "{case}: {field}");
        }
        assert_eq!(thread["messages"][0]["author"], Value::Null, "{case}");
        assert_eq!(thread["messages"][0]["text"], "Mine", "{case}");
        let path = format!("/{owners_thread_id}");
        let thread = read_discussions(&server, owner_token, &path).await;
        assert_eq!(thread["messages"][1]["author"], Value::Null, "{case}");
        assert_eq!(thread["messages"][1]["text"], "Kept", "{case}");
    }
}

// AC: DS-06.4
#[tokio::test]
async fn ds_06_4_a_message_of_a_deleted_account_is_somebody_elses() {
    let server = start_discussing("nobodys-message", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let (thread_id, answer_id) = (numbered_id(1), numbered_id(3));
    has_started(&server, member_token, &thread_id, &numbered_id(2), "First").await;
    has_answered(&server, owner_token, &thread_id, &answer_id, "Second").await;
    // As the deletion of the account that wrote it leaves the answer.
    let changed_count = server
        .database
        .execute(
            "UPDATE discussion_messages SET author_user_id = NULL WHERE id = ?",
            &[&answer_id],
        )
        .await;
    assert_eq!(changed_count, 1);
    let contents_before = server.database.contents().await;

    let answers = [
        delete_thread(&server, member_token, &thread_id).await,
        delete_message(&server, member_token, &thread_id, &answer_id).await,
        change_message(&server, member_token, &thread_id, &answer_id, "Mine").await,
        // Not even the diagram's owner changes it.
        change_message(&server, owner_token, &thread_id, &answer_id, "Mine").await,
    ];
    for answer in answers {
        assert_eq!(answer.status, StatusCode::FORBIDDEN);
    }
    assert!(server.database.contents().await == contents_before);
    has_deleted(&server, owner_token, &thread_id, &answer_id).await;
    let deleted = delete_thread(&server, member_token, &thread_id).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
}
