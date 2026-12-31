//! Reading the discussions of a diagram page by page (DS-02.6), over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message
//! prints a text, a name or an id.

mod common;

use std::collections::BTreeSet;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::discussions::service::{
    PAGE_MESSAGE_COUNT, PAGE_THREAD_COUNT, THREAD_NOT_FOUND_MESSAGE,
};
use serde_json::{Value, json};
use time::Duration;
use time::format_description::well_known::Rfc3339;

use common::discussion_steps::{
    add_message, discussions_path, grant_member, insert_thread, insert_threads, inserted_thread_id,
    numbered_id, owner_user_id, read_discussions, start_thread,
};
use common::fixed_now;
use common::sharing_server::{LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_NAME, SharingServer};

/// A second diagram of the owner.
const OTHER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000702";

/// A server whose member can view the library, and the owner's id.
async fn start_with_reader(test_name: &str) -> (SharingServer, String) {
    let server = SharingServer::start(&format!("discussion-reading-{test_name}")).await;
    grant_member(&server, LIBRARY_ID, AccessLevel::View).await;
    let owner_user_id = owner_user_id(&server).await;
    (server, owner_user_id)
}

fn thread_ids(page: &Value) -> Vec<String> {
    page["threads"]
        .as_array()
        .expect("the threads are a list")
        .iter()
        .map(|thread| thread["id"].as_str().expect("an id").to_owned())
        .collect()
}

fn message_numbers(page: &Value) -> Vec<i64> {
    page["messages"]
        .as_array()
        .expect("the messages are a list")
        .iter()
        .map(|message| message["number"].as_i64().expect("a number"))
        .collect()
}

fn next_cursor(page: &Value) -> &str {
    page["next_cursor"].as_str().expect("another page follows")
}

// AC: DS-02.6
#[tokio::test]
async fn ds_02_6_a_message_between_two_pages_loses_no_thread_and_repeats_none() {
    let (server, owner_user_id) = start_with_reader("list").await;
    insert_threads(&server.database, LIBRARY_ID, &owner_user_id, 120, 2).await;
    let member_token = &server.member_token;
    let ids_of = |numbers: Vec<i64>| -> Vec<String> {
        numbers.into_iter().map(inserted_thread_id).collect()
    };

    let first_page = read_discussions(&server, member_token, "?status=open").await;
    assert_eq!(PAGE_THREAD_COUNT, 50);
    assert!(thread_ids(&first_page) == ids_of((71..=120).rev().collect()));
    assert_eq!(first_page["discussion_count"], 240);

    // One thread the reader has seen, and one from further down.
    for (number, message_number) in [(30, 0x501), (100, 0x502)] {
        let answered = add_message(
            &server,
            &server.owner_token,
            &inserted_thread_id(number),
            &numbered_id(message_number),
            "One more thing",
        )
        .await;
        assert_eq!(answered.status, StatusCode::CREATED);
    }

    let second_path = format!("?status=open&cursor={}", next_cursor(&first_page));
    let second_page = read_discussions(&server, member_token, &second_path).await;
    let expected_numbers = (20..=70).rev().filter(|number| *number != 30).collect();
    assert!(thread_ids(&second_page) == ids_of(expected_numbers));
    assert_eq!(second_page["discussion_count"], 242, "something happened");
    let third_path = format!("?status=open&cursor={}", next_cursor(&second_page));
    let third_page = read_discussions(&server, member_token, &third_path).await;
    assert!(thread_ids(&third_page) == ids_of((1..=19).rev().collect()));
    assert_eq!(third_page["next_cursor"], Value::Null);

    // The first page, read again as the higher count asks for, has what moved.
    let first_page_again = read_discussions(&server, member_token, "").await;
    let expected_numbers = [100, 30]
        .into_iter()
        .chain((73..=120).rev().filter(|number| *number != 100))
        .chain([72])
        .collect();
    assert!(thread_ids(&first_page_again) == ids_of(expected_numbers));
    let unread_flags: Vec<bool> = first_page_again["threads"]
        .as_array()
        .expect("the threads are a list")
        .iter()
        .map(|thread| thread["is_unread"].as_bool().expect("a flag"))
        .collect();
    let expected_flags: Vec<bool> = (0..50).map(|index| index < 2).collect();
    assert_eq!(unread_flags, expected_flags);
    let every_thread: BTreeSet<String> =
        [&first_page_again, &first_page, &second_page, &third_page]
            .into_iter()
            .flat_map(thread_ids)
            .collect();
    assert_eq!(every_thread.len(), 120);
}

// AC: DS-02.6
#[tokio::test]
async fn ds_02_6_a_message_between_two_pages_of_a_thread_moves_no_older_one() {
    let (server, owner_user_id) = start_with_reader("messages").await;
    insert_threads(&server.database, LIBRARY_ID, &owner_user_id, 1, 250).await;
    let thread_id = inserted_thread_id(1);
    let member_token = &server.member_token;

    let newest_page = read_discussions(&server, member_token, &format!("/{thread_id}")).await;
    assert_eq!(PAGE_MESSAGE_COUNT, 100);
    assert_eq!(
        message_numbers(&newest_page),
        (151..=250).collect::<Vec<_>>()
    );
    assert!(newest_page["id"] == *thread_id);
    assert_eq!(newest_page["status"], "open");
    assert_eq!(
        newest_page["anchor"],
        json!({ "kind": "table", "id": "table-1" })
    );
    assert!(newest_page["started_by"]["name"] == OWNER_NAME);

    let answered = add_message(
        &server,
        &server.owner_token,
        &thread_id,
        &numbered_id(0x501),
        "One more thing",
    )
    .await;
    assert_eq!(answered.status, StatusCode::CREATED);

    let second_path = format!("/{thread_id}?cursor={}", next_cursor(&newest_page));
    let second_page = read_discussions(&server, member_token, &second_path).await;
    assert_eq!(
        message_numbers(&second_page),
        (51..=150).collect::<Vec<_>>()
    );
    let oldest_path = format!("/{thread_id}?cursor={}", next_cursor(&second_page));
    let oldest_page = read_discussions(&server, member_token, &oldest_path).await;
    assert_eq!(message_numbers(&oldest_page), (1..=50).collect::<Vec<_>>());
    assert_eq!(oldest_page["next_cursor"], Value::Null);

    let newest_page_again = read_discussions(&server, member_token, &format!("/{thread_id}")).await;
    assert_eq!(
        message_numbers(&newest_page_again),
        (152..=251).collect::<Vec<_>>()
    );
}

// AC: DS-02.6
#[tokio::test]
async fn ds_02_6_the_list_tells_what_a_thread_is_about_and_its_newest_message() {
    let (server, owner_user_id) = start_with_reader("entries").await;
    let owner_token = &server.owner_token;
    let (long_thread_id, resolved_thread_id) = (numbered_id(1), numbered_id(2));
    // One character more than the list tells, each of four bytes and two UTF-16 units.
    let long_text = "\u{1f600}".repeat(301);
    let table_anchor = json!({ "kind": "table", "id": "books" });
    let diagram_anchor = json!({ "kind": "diagram" });
    for (thread_id, message_number, anchor, text) in [
        (&long_thread_id, 0x11, &table_anchor, long_text.as_str()),
        (&resolved_thread_id, 0x12, &diagram_anchor, "Short"),
    ] {
        let started = start_thread(
            &server,
            owner_token,
            thread_id,
            &numbered_id(message_number),
            anchor,
            text,
        )
        .await;
        assert_eq!(started.status, StatusCode::CREATED);
    }
    let answered_at = fixed_now() + Duration::minutes(5);
    server.clock.set(answered_at);
    let answered = add_message(
        &server,
        owner_token,
        &long_thread_id,
        &numbered_id(0x13),
        "An answer",
    )
    .await;
    assert_eq!(answered.status, StatusCode::CREATED);
    server
        .database
        .execute(
            "UPDATE discussion_threads SET resolved_at = '2026-12-13T09:30:00Z', resolved_by = ? \
             WHERE id = ?",
            &[&owner_user_id, &resolved_thread_id],
        )
        .await;

    let wire_time = |time: time::OffsetDateTime| time.format(&Rfc3339).expect("a time is written");
    let owner = json!({ "id": owner_user_id, "name": OWNER_NAME, "avatar_id": null });
    let expected_open = json!({
        "threads": [{
            "id": long_thread_id,
            "anchor": table_anchor,
            "last_anchor_name": null,
            "pin": null,
            "last_spot": null,
            "first_message_beginning": "\u{1f600}".repeat(300),
            "first_message_mentions": [],
            "answer_count": 1,
            "newest_message": { "author": owner, "created_at": wire_time(answered_at) },
            "is_unread": false,
        }],
        "next_cursor": null,
        "discussion_count": 3,
    });
    let open = read_discussions(&server, &server.member_token, "?status=open").await;
    assert!(open == expected_open, "the open threads");
    let expected_resolved = json!({
        "threads": [{
            "id": resolved_thread_id,
            "anchor": diagram_anchor,
            "last_anchor_name": null,
            "pin": null,
            "last_spot": null,
            "first_message_beginning": "Short",
            "first_message_mentions": [],
            "answer_count": 0,
            "newest_message": { "author": owner, "created_at": wire_time(fixed_now()) },
            "is_unread": false,
        }],
        "next_cursor": null,
        "discussion_count": 3,
    });
    let resolved = read_discussions(&server, &server.member_token, "?status=resolved").await;
    assert!(resolved == expected_resolved, "the resolved threads");
    let thread = read_discussions(
        &server,
        &server.member_token,
        &format!("/{resolved_thread_id}"),
    )
    .await;
    assert_eq!(thread["status"], "resolved");

    // What is left of a deleted first message, and of an account that was deleted.
    server
        .database
        .execute(
            "UPDATE discussion_messages SET text = NULL WHERE thread_id = ? AND number = 1",
            &[&long_thread_id],
        )
        .await;
    server
        .database
        .execute(
            "UPDATE discussion_messages SET author_user_id = NULL WHERE thread_id = ?",
            &[&long_thread_id],
        )
        .await;
    let open = read_discussions(&server, &server.member_token, "?status=open").await;
    let entry = &open["threads"][0];
    assert_eq!(entry["first_message_beginning"], Value::Null);
    assert_eq!(entry["newest_message"]["author"], Value::Null);
}

// AC: DS-02.6
#[tokio::test]
async fn ds_02_6_a_query_that_cannot_be_read_and_a_thread_of_elsewhere_are_refused() {
    let (server, owner_user_id) = start_with_reader("refused").await;
    let created = server
        .send(
            Method::POST,
            "/api/diagrams",
            Some(&LIBRARY_DOCUMENT.replace(LIBRARY_ID, OTHER_DIAGRAM_ID)),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    grant_member(&server, OTHER_DIAGRAM_ID, AccessLevel::View).await;
    let thread_id = numbered_id(1);
    insert_thread(&server.database, &thread_id, LIBRARY_ID, &owner_user_id).await;
    let contents_before = server.database.contents().await;
    let member_sends = async |method: Method, diagram_id: &str, path: &str| {
        let path = format!("{}{path}", discussions_path(diagram_id));
        server
            .send(method, &path, None, Some(&server.member_token))
            .await
    };

    for path in [
        "?status=closed".to_owned(),
        "?cursor=first".to_owned(),
        "?cursor=0".to_owned(),
        "?cursor=1&cursor=2".to_owned(),
        format!("/{thread_id}?cursor=first"),
    ] {
        let answer = member_sends(Method::GET, LIBRARY_ID, &path).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(answer.error_code(), "invalid_fields");
    }

    let missing = member_sends(Method::GET, LIBRARY_ID, &format!("/{}", numbered_id(2))).await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
    assert_eq!(missing.json()["error"]["message"], THREAD_NOT_FOUND_MESSAGE);
    let elsewhere = member_sends(Method::GET, OTHER_DIAGRAM_ID, &format!("/{thread_id}")).await;
    assert_eq!(elsewhere.status, StatusCode::NOT_FOUND);
    assert_eq!(elsewhere.body, missing.body);
    let no_id = member_sends(Method::GET, LIBRARY_ID, "/anything").await;
    assert_eq!(no_id.body, missing.body);

    // Neither path is ever a thread's.
    for (method, path) in [(Method::GET, "/read"), (Method::PUT, "/summary")] {
        let answer = member_sends(method, LIBRARY_ID, path).await;
        assert_eq!(answer.status, StatusCode::METHOD_NOT_ALLOWED, "{path}");
    }
    assert!(server.database.contents().await == contents_before);
}

#[tokio::test]
async fn the_list_for_one_object_has_its_threads_alone_page_by_page() {
    let (server, owner_user_id) = start_with_reader("object").await;
    insert_threads(&server.database, LIBRARY_ID, &owner_user_id, 120, 1).await;
    // Every second thread is about one object, which the library does not have to have.
    server
        .database
        .execute(
            "UPDATE discussion_threads SET anchor_id = 'gone', last_anchor_name = 'desk.gone' \
             WHERE newest_stored_at_count % 2 = 0",
            &[],
        )
        .await;
    let member_token = &server.member_token;
    let of_object = "anchor_kind=table&anchor_id=gone";
    let ids_of = |numbers: Vec<i64>| -> Vec<String> {
        numbers
            .into_iter()
            .map(|number| inserted_thread_id(number * 2))
            .collect()
    };

    let first_page = read_discussions(&server, member_token, &format!("?{of_object}")).await;
    assert!(thread_ids(&first_page) == ids_of((11..=60).rev().collect()));
    assert!(first_page["threads"][0]["last_anchor_name"] == "desk.gone");
    let second_path = format!("?{of_object}&cursor={}", next_cursor(&first_page));
    let second_page = read_discussions(&server, member_token, &second_path).await;
    assert!(thread_ids(&second_page) == ids_of((1..=10).rev().collect()));
    assert_eq!(second_page["next_cursor"], Value::Null);

    server
        .database
        .execute(
            "UPDATE discussion_threads SET resolved_at = '2026-12-13T09:30:00Z' WHERE id = ?",
            &[&inserted_thread_id(8)],
        )
        .await;
    let resolved_path = format!("?status=resolved&{of_object}");
    let resolved = read_discussions(&server, member_token, &resolved_path).await;
    assert!(thread_ids(&resolved) == [inserted_thread_id(8)]);
    // The same id of another kind is another object.
    let group_path = "?anchor_kind=group&anchor_id=gone";
    let of_group = read_discussions(&server, member_token, group_path).await;
    assert!(thread_ids(&of_group).is_empty());

    for (query, field) in [
        ("anchor_kind=table", "anchor_id"),
        ("anchor_id=gone", "anchor_kind"),
        ("anchor_kind=column&anchor_id=gone", "anchor_kind"),
    ] {
        let path = format!("{}?{query}", discussions_path(LIBRARY_ID));
        let refused = server
            .send(Method::GET, &path, None, Some(member_token))
            .await;
        assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY, "{query}");
        assert_eq!(refused.error_code(), "invalid_fields", "{query}");
        let body = String::from_utf8(refused.body).expect("the body is text");
        assert!(body.contains(&format!("\"{field}\"")), "{query}");
    }
}
