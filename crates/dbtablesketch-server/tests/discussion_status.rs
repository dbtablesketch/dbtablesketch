//! Resolving a discussion, opening it again and attaching it to something else (DS-04, DS-05), over the
//! real router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is
//! set). No assertion message prints a text, a name or an id.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::discussions::service::THREAD_NOT_FOUND_MESSAGE;
use serde_json::{Value, json};
use time::format_description::well_known::Rfc3339;

use common::discussion_steps::{
    add_message, change_library, discussions_path, grant_member, insert_thread, mark_read,
    numbered_id, owner_user_id, read_discussions, start_thread,
};
use common::fixed_now;
use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_NAME, SharingServer};
use common::team_server::MEMBER_USER_ID;

/// A second diagram of the owner.
const OTHER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000702";

const NOTE_ID: &str = "reminder";

/// A server whose member has comment on the library, with a thread of the owner's about the anchor. It
/// has the numbered id 1 and its message 2, and neither person has read anything but their own.
async fn start_with_thread(test_name: &str, anchor: &Value) -> (SharingServer, String) {
    let server = SharingServer::start(&format!("discussion-status-{test_name}")).await;
    grant_member(&server, LIBRARY_ID, AccessLevel::Comment).await;
    // The first look, after which every message of somebody else is unread.
    for session_token in [&server.owner_token, &server.member_token] {
        read_discussions(&server, session_token, "/summary").await;
    }
    let thread_id = numbered_id(1);
    let started = start_thread(
        &server,
        &server.owner_token,
        &thread_id,
        &numbered_id(2),
        anchor,
        "Why is this here?",
    )
    .await;
    assert_eq!(started.status, StatusCode::CREATED);
    (server, thread_id)
}

fn whole_diagram() -> Value {
    json!({ "kind": "diagram" })
}

fn table(table_id: &str) -> Value {
    json!({ "kind": "table", "id": table_id })
}

async fn put_below_thread(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    path: &str,
    body: &Value,
) -> Answer {
    server
        .send(
            Method::PUT,
            &format!("{}/{thread_id}/{path}", discussions_path(LIBRARY_ID)),
            Some(&body.to_string()),
            Some(session_token),
        )
        .await
}

async fn set_status(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    status: &str,
) -> Answer {
    let body = json!({ "status": status });
    put_below_thread(server, session_token, thread_id, "status", &body).await
}

async fn attach(
    server: &SharingServer,
    session_token: &str,
    thread_id: &str,
    anchor: &Value,
) -> Answer {
    let body = json!({ "anchor": anchor });
    put_below_thread(server, session_token, thread_id, "anchor", &body).await
}

async fn answer_in(server: &SharingServer, session_token: &str, thread_id: &str, number: u64) {
    let message_id = numbered_id(number);
    let answered = add_message(server, session_token, thread_id, &message_id, "Because").await;
    assert_eq!(answered.status, StatusCode::CREATED);
}

async fn discussion_count(server: &SharingServer) -> i64 {
    server
        .database
        .count(
            "SELECT discussion_count FROM diagrams WHERE id = ?",
            &[LIBRARY_ID],
        )
        .await
}

/// Everything the diagram's row says about its last change.
async fn stored_change(server: &SharingServer) -> Vec<Vec<String>> {
    server
        .database
        .text_rows(
            "SELECT CAST(revision AS TEXT), updated_at FROM diagrams WHERE id = ?",
            &[LIBRARY_ID],
        )
        .await
}

/// What decides whether a thread is unread and where it is in the list: the marks, the messages and
/// the count of the newest one.
async fn stored_reading(server: &SharingServer) -> Vec<Vec<Vec<String>>> {
    let database = &server.database;
    vec![
        database
            .text_rows(
                "SELECT thread_id, user_id, CAST(last_read_number AS TEXT) FROM discussion_reads \
                 ORDER BY thread_id, user_id",
                &[],
            )
            .await,
        database
            .text_rows(
                "SELECT diagram_id, user_id, CAST(read_before AS TEXT) \
                 FROM diagram_discussion_reads ORDER BY diagram_id, user_id",
                &[],
            )
            .await,
        database
            .text_rows(
                "SELECT id, thread_id, CAST(number AS TEXT), text, created_at, \
                 CAST(stored_at_count AS TEXT) FROM discussion_messages ORDER BY id",
                &[],
            )
            .await,
        database
            .text_rows(
                "SELECT id, CAST(last_message_number AS TEXT), \
                 CAST(newest_stored_at_count AS TEXT) FROM discussion_threads ORDER BY id",
                &[],
            )
            .await,
    ]
}

/// The number of unread threads the summary tells this session.
async fn unread_count(server: &SharingServer, session_token: &str) -> i64 {
    read_discussions(server, session_token, "/summary").await["unread_count"]
        .as_i64()
        .expect("a number")
}

/// The ids of the threads the list has with this status.
async fn listed_ids(server: &SharingServer, session_token: &str, status: &str) -> Vec<Value> {
    let list = read_discussions(server, session_token, &format!("?status={status}")).await;
    let threads = list["threads"].as_array().expect("a list");
    threads.iter().map(|thread| thread["id"].clone()).collect()
}

// AC: DS-04.1
#[tokio::test]
async fn ds_04_1_a_thread_is_resolved_and_opened_again_with_every_message() {
    let (server, thread_id) = start_with_thread("both-ways", &table("books")).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    answer_in(&server, member_token, &thread_id, 3).await;
    let thread_path = format!("/{thread_id}");
    let open_thread = read_discussions(&server, owner_token, &thread_path).await;
    let change_before = stored_change(&server).await;
    let count_before = discussion_count(&server).await;

    // The owner's thread, resolved by the member.
    server.clock.set(fixed_now() + time::Duration::minutes(5));
    let resolved_at = (fixed_now() + time::Duration::minutes(5))
        .format(&Rfc3339)
        .expect("the time is written");
    let resolved = set_status(&server, member_token, &thread_id, "resolved").await;
    assert_eq!(resolved.status, StatusCode::OK);
    let resolved_body = resolved.json();
    assert!(resolved_body.get("messages").is_none());
    assert_eq!(resolved_body["status"], "resolved");
    assert!(resolved_body["resolved_at"] == json!(resolved_at));
    assert!(
        resolved_body["resolved_by"] == json!({ "id": MEMBER_USER_ID, "name": "Grace Hopper" }),
        "who resolved it, by id and name only"
    );
    assert!(resolved_body["started_by"]["name"] == json!(OWNER_NAME));
    assert_eq!(discussion_count(&server).await, count_before + 1);

    for session_token in [owner_token, member_token] {
        let summary = read_discussions(&server, session_token, "/summary").await;
        assert_eq!(summary["anchors"], json!([]), "no badge");
        assert_eq!(listed_ids(&server, session_token, "open").await.len(), 0);
        assert!(listed_ids(&server, session_token, "resolved").await == [json!(thread_id)]);
        let read = read_discussions(&server, session_token, &thread_path).await;
        assert!(read["messages"] == open_thread["messages"]);
        for field in ["status", "resolved_at", "resolved_by", "anchor"] {
            assert!(read[field] == resolved_body[field], "{field}");
        }
    }

    let reopened = set_status(&server, owner_token, &thread_id, "open").await;
    assert_eq!(reopened.status, StatusCode::OK);
    let reopened_body = reopened.json();
    assert!(reopened_body.get("messages").is_none());
    assert_eq!(reopened_body["status"], "open");
    assert_eq!(reopened_body["resolved_at"], Value::Null);
    assert_eq!(reopened_body["resolved_by"], Value::Null);
    assert_eq!(discussion_count(&server).await, count_before + 2);
    assert!(read_discussions(&server, owner_token, &thread_path).await == open_thread);
    assert!(listed_ids(&server, member_token, "open").await == [json!(thread_id)]);
    assert!(
        stored_change(&server).await == change_before,
        "no change of the diagram"
    );
}

// AC: DS-04.1
#[tokio::test]
async fn ds_04_1_another_status_or_thread_stores_nothing() {
    let (server, thread_id) = start_with_thread("refused", &whole_diagram()).await;
    let member_token = &server.member_token;
    let other_document = LIBRARY_DOCUMENT.replace(LIBRARY_ID, OTHER_DIAGRAM_ID);
    let created = server
        .send(
            Method::POST,
            "/api/diagrams",
            Some(&other_document),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let other_thread_id = numbered_id(9);
    insert_thread(
        &server.database,
        &other_thread_id,
        OTHER_DIAGRAM_ID,
        MEMBER_USER_ID,
    )
    .await;
    let contents_before = server.database.contents().await;

    for body in [
        json!({ "status": "closed" }),
        json!({ "status": "Resolved" }),
        json!({ "status": "" }),
        json!({ "status": true }),
        json!({ "status": null }),
        json!({}),
    ] {
        let answer = put_below_thread(&server, member_token, &thread_id, "status", &body).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
        assert_eq!(answer.error_code(), "invalid_status", "{body}");
    }
    for path in ["status", "anchor"] {
        let no_object = put_below_thread(&server, member_token, &thread_id, path, &json!(1)).await;
        assert_eq!(no_object.status, StatusCode::BAD_REQUEST, "{path}");
        assert_eq!(no_object.error_code(), "invalid_json", "{path}");
    }
    let expected_body = json!({
        "error": { "code": "not_found", "message": THREAD_NOT_FOUND_MESSAGE }
    });
    for (missing_id, case) in [
        (other_thread_id.as_str(), "of another diagram"),
        (&numbered_id(8), "unknown"),
        ("no-id", "no id"),
        ("%00", "a character no database takes"),
    ] {
        for answer in [
            set_status(&server, member_token, missing_id, "resolved").await,
            set_status(&server, member_token, missing_id, "open").await,
            attach(&server, member_token, missing_id, &table("books")).await,
            attach(&server, member_token, missing_id, &whole_diagram()).await,
        ] {
            assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
            assert_eq!(answer.json(), expected_body, "{case}");
        }
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-04.3
#[tokio::test]
async fn ds_04_3_a_thread_resolved_again_keeps_the_first_person_and_time() {
    let (server, thread_id) = start_with_thread("again", &whole_diagram()).await;
    let first = set_status(&server, &server.member_token, &thread_id, "resolved").await;
    assert_eq!(first.status, StatusCode::OK);
    let contents_before = server.database.contents().await;
    server.clock.set(fixed_now() + time::Duration::hours(1));
    let second = set_status(&server, &server.owner_token, &thread_id, "resolved").await;
    assert!(second == first, "the same answer");
    assert!(server.database.contents().await == contents_before);

    let reopened = set_status(&server, &server.owner_token, &thread_id, "open").await;
    assert_eq!(reopened.status, StatusCode::OK);
    let contents_before = server.database.contents().await;
    let opened_again = set_status(&server, &server.member_token, &thread_id, "open").await;
    assert!(opened_again == reopened, "the same answer");
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-04.3
#[tokio::test]
async fn ds_04_3_a_reply_and_a_resolve_at_once_leave_what_the_last_one_stored() {
    for is_reply_first in [true, false] {
        let case = format!("reply first: {is_reply_first}");
        let (server, thread_id) = start_with_thread("at-once", &whole_diagram()).await;
        let count_before = discussion_count(&server).await;
        // Another transaction holds the library, so both have started before either can go on. The one
        // that is first starts a moment earlier.
        let holding = server
            .database
            .execute_uncommitted(
                "UPDATE diagrams SET name = name WHERE id = ?",
                &[LIBRARY_ID],
            )
            .await;
        let head_start = Duration::from_millis(100);
        let (reply_delay, resolve_delay) = if is_reply_first {
            (Duration::ZERO, head_start)
        } else {
            (head_start, Duration::ZERO)
        };
        let message_id = numbered_id(3);
        let replying = async {
            tokio::time::sleep(reply_delay).await;
            let member_token = &server.member_token;
            add_message(&server, member_token, &thread_id, &message_id, "Wait").await
        };
        let resolving = async {
            tokio::time::sleep(resolve_delay).await;
            set_status(&server, &server.owner_token, &thread_id, "resolved").await
        };
        let let_go_later = async {
            tokio::time::sleep(Duration::from_millis(400)).await;
            holding.commit().await;
        };
        let (replied, resolved, ()) = tokio::join!(replying, resolving, let_go_later);
        assert_eq!(replied.status, StatusCode::CREATED, "{case}");
        assert_eq!(resolved.status, StatusCode::OK, "{case}");
        assert_eq!(resolved.json()["status"], "resolved", "{case}");
        assert_eq!(discussion_count(&server).await, count_before + 2, "{case}");

        let reply_count = server
            .database
            .count(
                "SELECT stored_at_count FROM discussion_messages WHERE id = ?",
                &[&message_id],
            )
            .await;
        let expected_reply_count = count_before + if is_reply_first { 1 } else { 2 };
        assert_eq!(reply_count, expected_reply_count, "{case}: the order");
        let (status, other_status) = if is_reply_first {
            ("resolved", "open")
        } else {
            ("open", "resolved")
        };
        for session_token in [&server.owner_token, &server.member_token] {
            let read = read_discussions(&server, session_token, &format!("/{thread_id}")).await;
            assert_eq!(read["status"], status, "{case}");
            assert_eq!(read["resolved_by"].is_null(), !is_reply_first, "{case}");
            assert_eq!(read["resolved_at"].is_null(), !is_reply_first, "{case}");
            assert_eq!(read["messages"].as_array().map(Vec::len), Some(2), "{case}");
            assert_eq!(
                listed_ids(&server, session_token, status).await.len(),
                1,
                "{case}"
            );
            assert_eq!(
                listed_ids(&server, session_token, other_status).await.len(),
                0,
                "{case}"
            );
        }
    }
}

// AC: DS-05.3
#[tokio::test]
async fn ds_05_3_a_thread_is_attached_to_an_object_and_to_the_whole_diagram() {
    let (server, thread_id) = start_with_thread("attached", &table("books")).await;
    let member_token = &server.member_token;
    change_library(
        &server,
        &owner_user_id(&server).await,
        json!([
            { "op": "group.add", "group": { "id": "lending", "name": "Lending" },
              "member_ids": ["books"] },
            { "op": "note.add", "note": { "id": NOTE_ID, "content": "Ask about fees" },
              "position": { "x": 50, "y": 400 } },
        ]),
    )
    .await;
    let change_before = stored_change(&server).await;
    // The table still exists, and the group and the note are only in the batch.
    for anchor in [
        table("authors"),
        json!({ "kind": "group", "id": "lending" }),
        json!({ "kind": "note", "id": NOTE_ID }),
        whole_diagram(),
    ] {
        let count_before = discussion_count(&server).await;
        let attached = attach(&server, member_token, &thread_id, &anchor).await;
        assert_eq!(attached.status, StatusCode::OK, "{anchor}");
        let body = attached.json();
        assert!(body.get("messages").is_none(), "{anchor}");
        assert_eq!(body["anchor"], anchor);
        assert_eq!(body["status"], "open", "{anchor}");
        assert_eq!(
            discussion_count(&server).await,
            count_before + 1,
            "{anchor}"
        );
        let summary = read_discussions(&server, member_token, "/summary").await;
        assert_eq!(
            summary["anchors"],
            json!([{ "anchor": anchor, "open_count": 1, "unread_count": 1 }])
        );

        // Sent again it changes nothing.
        let contents_before = server.database.contents().await;
        let sent_again = attach(&server, member_token, &thread_id, &anchor).await;
        assert!(sent_again == attached, "{anchor}: the same answer");
        assert!(server.database.contents().await == contents_before);
    }
    assert!(
        stored_change(&server).await == change_before,
        "no change of the diagram"
    );
}

// AC: DS-05.3
#[tokio::test]
async fn ds_05_3_an_object_the_diagram_lacks_or_of_another_kind_changes_nothing() {
    let (server, thread_id) = start_with_thread("lacking", &table("books")).await;
    change_library(
        &server,
        &owner_user_id(&server).await,
        json!([{ "op": "table.delete", "id": "books" }]),
    )
    .await;
    let contents_before = server.database.contents().await;
    for (anchor, case) in [
        (table("books"), "its own object, which is gone"),
        (table("unknown"), "unknown"),
        (table("\0"), "a character no database takes"),
        (json!({ "kind": "group", "id": "authors" }), "another kind"),
    ] {
        let refused = attach(&server, &server.member_token, &thread_id, &anchor).await;
        assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY, "{case}");
        assert_eq!(refused.error_code(), "anchor_not_found", "{case}");
    }
    for (anchor, case) in [
        (json!({ "kind": "table" }), "no id"),
        (json!({ "kind": "column", "id": "authors.id" }), "no anchor"),
    ] {
        let refused = attach(&server, &server.member_token, &thread_id, &anchor).await;
        assert_eq!(refused.status, StatusCode::BAD_REQUEST, "{case}");
        assert_eq!(refused.error_code(), "invalid_json", "{case}");
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-05.4
#[tokio::test]
async fn ds_05_4_an_attached_thread_keeps_everything_and_stays_when_the_old_object_is_back() {
    let (server, thread_id) = start_with_thread("stays", &whole_diagram()).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let owner_user_id = owner_user_id(&server).await;
    let note = json!({ "kind": "note", "id": NOTE_ID });
    let add_note = json!([
        { "op": "note.add", "note": { "id": NOTE_ID, "content": "Ask about fees" },
          "position": { "x": 50, "y": 400 } },
    ]);
    change_library(&server, &owner_user_id, add_note.clone()).await;
    let on_note = attach(&server, member_token, &thread_id, &note).await;
    assert_eq!(on_note.status, StatusCode::OK);
    answer_in(&server, member_token, &thread_id, 3).await;
    let marked = mark_read(&server, owner_token, &thread_id, &numbered_id(3)).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
    let resolved = set_status(&server, member_token, &thread_id, "resolved").await;
    assert_eq!(resolved.status, StatusCode::OK);

    change_library(
        &server,
        &owner_user_id,
        json!([{ "op": "note.delete", "id": NOTE_ID }]),
    )
    .await;
    server
        .database
        .execute(
            "UPDATE discussion_threads SET last_anchor_name = 'Ask about fees' WHERE id = ?",
            &[&thread_id],
        )
        .await;
    let reading_before = stored_reading(&server).await;
    let thread_path = format!("/{thread_id}");
    let mut expected_thread = read_discussions(&server, owner_token, &thread_path).await;
    expected_thread["anchor"] = table("books");
    assert_eq!(unread_count(&server, owner_token).await, 0);
    assert_eq!(unread_count(&server, member_token).await, 1);

    let attached = attach(&server, member_token, &thread_id, &table("books")).await;
    assert_eq!(attached.status, StatusCode::OK);
    assert_eq!(attached.json()["status"], "resolved");
    let count_with_name = server
        .database
        .count(
            "SELECT COUNT(*) FROM discussion_threads WHERE last_anchor_name IS NOT NULL",
            &[],
        )
        .await;
    assert_eq!(count_with_name, 0, "the name of the old object is gone");

    change_library(&server, &owner_user_id, add_note).await;
    assert!(read_discussions(&server, owner_token, &thread_path).await == expected_thread);
    assert!(stored_reading(&server).await == reading_before);
    assert_eq!(unread_count(&server, owner_token).await, 0);
    assert_eq!(unread_count(&server, member_token).await, 1);
}

// AC: DS-04.1
#[tokio::test]
async fn ds_04_1_no_status_and_no_attaching_makes_a_thread_unread_or_moves_it() {
    let (server, thread_id) = start_with_thread("unread", &whole_diagram()).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let newer_thread_id = numbered_id(4);
    let started = start_thread(
        &server,
        owner_token,
        &newer_thread_id,
        &numbered_id(5),
        &whole_diagram(),
        "And this?",
    )
    .await;
    assert_eq!(started.status, StatusCode::CREATED);
    // The member has read the older thread and not the newer one.
    let marked = mark_read(&server, member_token, &thread_id, &numbered_id(2)).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
    let reading_before = stored_reading(&server).await;
    let order = [json!(newer_thread_id), json!(thread_id)];
    assert!(listed_ids(&server, member_token, "open").await == order);

    for changer_token in [owner_token, member_token] {
        for answer in [
            set_status(&server, changer_token, &thread_id, "resolved").await,
            attach(&server, changer_token, &thread_id, &table("books")).await,
            set_status(&server, changer_token, &thread_id, "open").await,
            attach(&server, changer_token, &thread_id, &whole_diagram()).await,
        ] {
            assert_eq!(answer.status, StatusCode::OK);
        }
        assert_eq!(unread_count(&server, owner_token).await, 0);
        assert_eq!(unread_count(&server, member_token).await, 1);
        assert!(listed_ids(&server, member_token, "open").await == order);
    }
    assert!(stored_reading(&server).await == reading_before);
}
