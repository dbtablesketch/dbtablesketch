//! What each person has read of the discussions (DS-03.5, DS-03.6) and the numbers the badges show
//! (DS-03.7), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a text, a name or an id.

mod common;

use std::time::Instant;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::discussions::service::{
    MESSAGE_NOT_FOUND_MESSAGE, THREAD_NOT_FOUND_MESSAGE,
};
use futures_util::future::join;
use serde_json::{Value, json};

use common::discussion_steps::{
    add_message, change_message, discussions_path, grant_member, has_started, insert_threads,
    mark_read, mention_of, numbered_id, owner_user_id, read_discussions, start_thread,
};
use common::sharing_server::{Answer, LIBRARY_ID, MEMBER_EMAIL, SharingServer, session_token};
use common::team_server::MEMBER_USER_ID;
use common::valid_password;

/// A server whose member has this level on the library.
async fn start_with_member(test_name: &str, level: AccessLevel) -> SharingServer {
    let server = SharingServer::start(&format!("discussion-marks-{test_name}")).await;
    grant_member(&server, LIBRARY_ID, level).await;
    server
}

fn whole_diagram() -> Value {
    json!({ "kind": "diagram" })
}

/// Starts a thread of the owner's about the whole diagram, its message with the next id.
async fn owner_starts(server: &SharingServer, number: u64) -> String {
    let thread_id = numbered_id(number);
    let started = start_thread(
        server,
        &server.owner_token,
        &thread_id,
        &numbered_id(number + 1),
        &whole_diagram(),
        "Why is this here?",
    )
    .await;
    assert_eq!(started.status, StatusCode::CREATED);
    thread_id
}

async fn answer_in(server: &SharingServer, session_token: &str, thread_id: &str, number: u64) {
    let message_id = numbered_id(number);
    let answered = add_message(server, session_token, thread_id, &message_id, "Because").await;
    assert_eq!(answered.status, StatusCode::CREATED);
}

/// The number of unread threads the summary tells this session.
async fn unread_count(server: &SharingServer, session_token: &str) -> i64 {
    read_discussions(server, session_token, "/summary").await["unread_count"]
        .as_i64()
        .expect("a number")
}

/// Marks everything as read that a reader with this count has seen.
async fn mark_all_read(server: &SharingServer, session_token: &str, seen_count: &Value) -> Answer {
    let path = format!("{}/read", discussions_path(LIBRARY_ID));
    let body = json!({ "discussion_count": seen_count }).to_string();
    server
        .send(Method::PUT, &path, Some(&body), Some(session_token))
        .await
}

/// The `discussion_count` that the list or the summary at this path answers.
async fn seen_count(server: &SharingServer, session_token: &str, path: &str) -> Value {
    read_discussions(server, session_token, path).await["discussion_count"].clone()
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

// AC: DS-03.5
#[tokio::test]
async fn ds_03_5_a_mark_holds_in_every_session_of_the_person_and_for_nobody_else() {
    let server = start_with_member("sessions", AccessLevel::View).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let body = json!({ "email": MEMBER_EMAIL, "password": valid_password() }).to_string();
    let signed_in = server
        .send(Method::POST, "/api/auth/sign-in", Some(&body), None)
        .await;
    assert_eq!(signed_in.status, StatusCode::OK);
    let other_member_token = session_token(&signed_in);
    assert_eq!(unread_count(&server, member_token).await, 0);
    assert_eq!(unread_count(&server, owner_token).await, 0);

    let thread_id = owner_starts(&server, 1).await;
    answer_in(&server, owner_token, &thread_id, 3).await;
    let count_before = discussion_count(&server).await;
    assert_eq!(unread_count(&server, member_token).await, 1);
    assert_eq!(unread_count(&server, owner_token).await, 0, "one's own");

    let first_seen = mark_read(&server, member_token, &thread_id, &numbered_id(2)).await;
    assert_eq!(first_seen.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_count(&server, member_token).await, 1, "one is left");
    let all_seen = mark_read(&server, member_token, &thread_id, &numbered_id(3)).await;
    assert_eq!(all_seen.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_count(&server, member_token).await, 0);
    assert_eq!(unread_count(&server, &other_member_token).await, 0);

    let older_one = mark_read(&server, &other_member_token, &thread_id, &numbered_id(2)).await;
    assert_eq!(older_one.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_count(&server, member_token).await, 0, "it stays");
    let stored_marks = server
        .database
        .text_rows(
            "SELECT user_id, CAST(last_read_number AS TEXT) FROM discussion_reads",
            &[],
        )
        .await;
    assert!(stored_marks == [[MEMBER_USER_ID.to_owned(), "2".to_owned()]]);
    assert_eq!(
        discussion_count(&server).await,
        count_before,
        "a mark is nobody else's business"
    );

    // Another message, and it is unread again.
    answer_in(&server, owner_token, &thread_id, 4).await;
    assert_eq!(unread_count(&server, &other_member_token).await, 1);
}

// AC: DS-03.5
#[tokio::test]
async fn ds_03_5_one_s_own_answer_leaves_the_message_before_it_unread() {
    let server = start_with_member("own-answer", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    assert_eq!(unread_count(&server, member_token).await, 0);
    let thread_id = owner_starts(&server, 1).await;
    answer_in(&server, member_token, &thread_id, 3).await;
    assert_eq!(unread_count(&server, member_token).await, 1);
    let seen = mark_read(&server, member_token, &thread_id, &numbered_id(2)).await;
    assert_eq!(seen.status, StatusCode::NO_CONTENT);
    assert_eq!(
        unread_count(&server, member_token).await,
        0,
        "only the person's own message is after the mark"
    );
    assert_eq!(unread_count(&server, owner_token).await, 0, "a first look");
}

// AC: DS-03.5
#[tokio::test]
async fn ds_03_5_a_message_of_another_thread_marks_nothing() {
    let server = start_with_member("other-message", AccessLevel::View).await;
    let thread_id = owner_starts(&server, 1).await;
    owner_starts(&server, 0x11).await;
    let contents_before = server.database.contents().await;
    let member_token = &server.member_token;
    for (marked_thread_id, message_id, message) in [
        (&thread_id, numbered_id(0x12), MESSAGE_NOT_FOUND_MESSAGE),
        (&thread_id, numbered_id(0xff), MESSAGE_NOT_FOUND_MESSAGE),
        (&numbered_id(0xff), numbered_id(2), THREAD_NOT_FOUND_MESSAGE),
        (&"read".to_owned(), numbered_id(2), THREAD_NOT_FOUND_MESSAGE),
    ] {
        let answer = mark_read(&server, member_token, marked_thread_id, &message_id).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND);
        assert_eq!(answer.json()["error"]["message"], message);
    }
    let no_id = mark_read(&server, member_token, &thread_id, "newest").await;
    assert_eq!(no_id.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(no_id.error_code(), "invalid_fields");
    let path = format!("{}/{thread_id}/read", discussions_path(LIBRARY_ID));
    let no_message = server
        .send(Method::PUT, &path, Some("{}"), Some(member_token))
        .await;
    assert_eq!(no_message.status, StatusCode::BAD_REQUEST);
    assert_eq!(no_message.error_code(), "invalid_json");
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-03.6
#[tokio::test]
async fn ds_03_6_what_was_there_before_the_first_look_is_read() {
    let server = start_with_member("first-look", AccessLevel::View).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let old_thread_id = owner_starts(&server, 1).await;
    owner_starts(&server, 0x11).await;

    // The list and the summary at once, as an editor with its panel open asks for them.
    let (list, summary) = join(
        read_discussions(&server, member_token, ""),
        read_discussions(&server, member_token, "/summary"),
    )
    .await;
    for thread in list["threads"].as_array().expect("a list") {
        assert_eq!(thread["is_unread"], false);
    }
    assert_eq!(
        summary,
        json!({
            "anchors": [{ "anchor": whole_diagram(), "open_count": 2, "unread_count": 0 }],
            "unread_count": 0,
            "canvas_threads": [],
            "unread_canvas_thread_count": 0,
            "discussion_count": 2,
        })
    );
    let stored_looks = server
        .database
        .text_rows(
            "SELECT user_id, CAST(read_before AS TEXT) FROM diagram_discussion_reads \
             WHERE diagram_id = ?",
            &[LIBRARY_ID],
        )
        .await;
    assert!(stored_looks == [[MEMBER_USER_ID.to_owned(), "2".to_owned()]]);

    // What comes after it is not, in an old thread and in a new one.
    answer_in(&server, owner_token, &old_thread_id, 3).await;
    owner_starts(&server, 0x21).await;
    assert_eq!(unread_count(&server, member_token).await, 2);
}

// AC: DS-03.6
#[tokio::test]
async fn ds_03_6_mark_all_as_read_clears_the_marks_of_one_person() {
    let server = start_with_member("mark-all", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    for session_token in [owner_token, member_token] {
        assert_eq!(unread_count(&server, session_token).await, 0);
    }
    let thread_id = owner_starts(&server, 1).await;
    owner_starts(&server, 0x11).await;
    answer_in(&server, member_token, &thread_id, 3).await;
    assert_eq!(unread_count(&server, member_token).await, 2);
    assert_eq!(unread_count(&server, owner_token).await, 1);

    let seen = seen_count(&server, member_token, "/summary").await;
    let marked = mark_all_read(&server, member_token, &seen).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_count(&server, member_token).await, 0);
    assert_eq!(unread_count(&server, owner_token).await, 1, "not theirs");
    assert_eq!(discussion_count(&server).await, 3);

    answer_in(&server, owner_token, &thread_id, 4).await;
    assert_eq!(unread_count(&server, member_token).await, 1);
}

// AC: DS-03.6
#[tokio::test]
async fn ds_03_6_a_message_after_the_count_was_read_stays_unread() {
    let server = start_with_member("mark-seen", AccessLevel::View).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    assert_eq!(unread_count(&server, member_token).await, 0);
    let mut thread_number = 0;
    for path in ["", "/summary"] {
        thread_number += 0x10;
        let seen_thread_id = owner_starts(&server, thread_number).await;
        let seen = seen_count(&server, member_token, path).await;
        // In a thread the person has seen and in a new one, before their request arrives.
        answer_in(&server, owner_token, &seen_thread_id, thread_number + 2).await;
        thread_number += 0x10;
        owner_starts(&server, thread_number).await;
        let marked = mark_all_read(&server, member_token, &seen).await;
        assert_eq!(marked.status, StatusCode::NO_CONTENT);
        assert_eq!(unread_count(&server, member_token).await, 2, "{path}");

        // A count from the future marks only what is there.
        let marked = mark_all_read(&server, member_token, &json!(i64::MAX)).await;
        assert_eq!(marked.status, StatusCode::NO_CONTENT);
        assert_eq!(unread_count(&server, member_token).await, 0, "{path}");
        // An older one, from another tab for example, takes nothing back.
        let marked = mark_all_read(&server, member_token, &seen).await;
        assert_eq!(marked.status, StatusCode::NO_CONTENT);
        assert_eq!(unread_count(&server, member_token).await, 0, "{path}");
    }
    answer_in(&server, owner_token, &numbered_id(0x10), 0xf0).await;
    assert_eq!(unread_count(&server, member_token).await, 1);
}

// AC: DS-03.6
#[tokio::test]
async fn ds_03_6_a_mention_from_before_the_first_look_is_unread_until_it_is_read() {
    let server = start_with_member("old-mention", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    owner_starts(&server, 1).await;
    let mention = mention_of(MEMBER_USER_ID);
    for number in [0x10, 0x20] {
        let (thread_id, message_id) = (numbered_id(number), numbered_id(number + 1));
        has_started(&server, owner_token, &thread_id, &message_id, &mention).await;
        answer_in(&server, owner_token, &thread_id, number + 2).await;
    }

    let list = read_discussions(&server, member_token, "").await;
    let unread_marks: Vec<_> = list["threads"]
        .as_array()
        .expect("a list")
        .iter()
        .map(|thread| thread["is_unread"].clone())
        .collect();
    assert_eq!(unread_marks, [true, true, false], "the newest first");
    let summary = read_discussions(&server, member_token, "/summary").await;
    assert_eq!(summary["unread_count"], 2);
    assert_eq!(summary["anchors"][0]["unread_count"], 2);
    assert_eq!(unread_count(&server, owner_token).await, 0);

    // By reading the message, without the answer after it.
    let seen = mark_read(
        &server,
        member_token,
        &numbered_id(0x10),
        &numbered_id(0x11),
    )
    .await;
    assert_eq!(seen.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_count(&server, member_token).await, 1);

    // By Mark all as read, up to what the person has seen.
    let seen = seen_count(&server, member_token, "/summary").await;
    has_started(
        &server,
        owner_token,
        &numbered_id(0x30),
        &numbered_id(0x31),
        &mention,
    )
    .await;
    assert_eq!(unread_count(&server, member_token).await, 2);
    let marked = mark_all_read(&server, member_token, &seen).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_count(&server, member_token).await, 1, "a later one");
    let seen = seen_count(&server, member_token, "/summary").await;
    let marked = mark_all_read(&server, member_token, &seen).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_count(&server, member_token).await, 0);
}

// AC: DS-03.6
#[tokio::test]
async fn ds_03_6_a_mention_added_to_a_read_message_is_unread_and_goes_with_it() {
    let server = start_with_member("new-mention", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let (thread_id, message_id) = (owner_starts(&server, 1).await, numbered_id(2));
    assert_eq!(unread_count(&server, member_token).await, 0);
    let read_it = async || {
        let seen = mark_read(&server, member_token, &thread_id, &message_id).await;
        assert_eq!(seen.status, StatusCode::NO_CONTENT);
    };
    let has_changed = async |text: &str| {
        let changed = change_message(&server, owner_token, &thread_id, &message_id, text).await;
        assert_eq!(changed.status, StatusCode::OK);
    };
    read_it().await;
    let mention = mention_of(MEMBER_USER_ID);

    has_changed(&format!("Look, {mention}")).await;
    assert_eq!(unread_count(&server, member_token).await, 1);
    read_it().await;
    assert_eq!(unread_count(&server, member_token).await, 0);
    // One that was read is no news in the next text.
    has_changed(&format!("Look here, {mention}")).await;
    assert_eq!(unread_count(&server, member_token).await, 0);

    has_changed("Nobody").await;
    has_changed(&mention).await;
    assert_eq!(unread_count(&server, member_token).await, 1);
    has_changed("Nobody").await;
    assert_eq!(unread_count(&server, member_token).await, 0);
}

// AC: DS-03.6
#[tokio::test]
async fn ds_03_6_mark_all_as_read_without_a_count_marks_nothing() {
    let server = start_with_member("mark-no-count", AccessLevel::View).await;
    let member_token = &server.member_token;
    assert_eq!(unread_count(&server, member_token).await, 0);
    owner_starts(&server, 1).await;
    let contents_before = server.database.contents().await;
    let negative = mark_all_read(&server, member_token, &json!(-1)).await;
    assert_eq!(negative.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(negative.error_code(), "invalid_fields");
    assert_eq!(
        negative.json()["error"]["fields"]["discussion_count"]["code"],
        "count_invalid"
    );
    for no_count in [Value::Null, json!("1"), json!(1.5)] {
        let answer = mark_all_read(&server, member_token, &no_count).await;
        assert_eq!(answer.status, StatusCode::BAD_REQUEST, "{no_count}");
        assert_eq!(answer.error_code(), "invalid_json", "{no_count}");
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-03.7
#[tokio::test]
async fn ds_03_7_the_summary_has_the_open_and_unread_numbers_of_each_object() {
    let server = start_with_member("summary", AccessLevel::View).await;
    let member_token = &server.member_token;
    let nothing = read_discussions(&server, member_token, "/summary").await;
    assert_eq!(
        nothing,
        json!({ "anchors": [], "unread_count": 0, "canvas_threads": [],
            "unread_canvas_thread_count": 0, "discussion_count": 0 })
    );
    let books = json!({ "kind": "table", "id": "books" });
    let members = json!({ "kind": "table", "id": "members" });
    for (number, anchor) in [
        (0x10, &books),
        (0x20, &books),
        (0x30, &books),
        (0x40, &members),
        (0x50, &whole_diagram()),
    ] {
        let started = start_thread(
            &server,
            &server.owner_token,
            &numbered_id(number),
            &numbered_id(number + 1),
            anchor,
            "Why is this here?",
        )
        .await;
        assert_eq!(started.status, StatusCode::CREATED);
    }
    let seen = mark_read(
        &server,
        member_token,
        &numbered_id(0x10),
        &numbered_id(0x11),
    )
    .await;
    assert_eq!(seen.status, StatusCode::NO_CONTENT);
    let owner_user_id = owner_user_id(&server).await;
    // Both resolved before the member read them.
    for resolved_number in [0x30, 0x40] {
        server
            .database
            .execute(
                "UPDATE discussion_threads SET resolved_at = '2026-12-13T09:30:00Z', \
                 resolved_by = ? WHERE id = ?",
                &[&owner_user_id, &numbered_id(resolved_number)],
            )
            .await;
    }
    let expected_summary = |unread_books: i64, unread_diagram: i64, unread_count: i64| {
        json!({
            "anchors": [
                { "anchor": whole_diagram(), "open_count": 1, "unread_count": unread_diagram },
                { "anchor": books, "open_count": 2, "unread_count": unread_books },
            ],
            "unread_count": unread_count,
            "canvas_threads": [],
            "unread_canvas_thread_count": 0,
            "discussion_count": 5,
        })
    };
    let summary = read_discussions(&server, member_token, "/summary").await;
    assert_eq!(summary, expected_summary(1, 1, 4));

    // A deleted account's message is somebody else's still, and a deleted message is nothing to read.
    server
        .database
        .execute(
            "UPDATE discussion_messages SET author_user_id = NULL WHERE thread_id = ?",
            &[&numbered_id(0x20)],
        )
        .await;
    server
        .database
        .execute(
            "UPDATE discussion_messages SET text = NULL WHERE thread_id = ?",
            &[&numbered_id(0x50)],
        )
        .await;
    let summary = read_discussions(&server, member_token, "/summary").await;
    assert_eq!(summary, expected_summary(1, 0, 3));
}

/// Prints how long the summary takes and judges only its numbers, since the time depends on the
/// machine; `.config/nextest.toml` runs it alone and shows what it prints.
// AC: DS-03.7
#[tokio::test]
async fn ds_03_7_the_summary_of_500_threads_with_20_messages_each() {
    const REQUEST_COUNT: usize = 20;
    let server = start_with_member("speed", AccessLevel::View).await;
    let owner_user_id = owner_user_id(&server).await;
    insert_threads(&server.database, LIBRARY_ID, &owner_user_id, 500, 20).await;
    let set_read_before = async |read_before: &str| {
        server
            .database
            .execute("DELETE FROM diagram_discussion_reads", &[])
            .await;
        server
            .database
            .execute(
                "INSERT INTO diagram_discussion_reads (diagram_id, user_id, read_before) \
                 VALUES (?, ?, CAST(CAST(? AS TEXT) AS BIGINT))",
                &[LIBRARY_ID, MEMBER_USER_ID, read_before],
            )
            .await;
    };
    for (case, read_before, expected_unread_count) in [
        ("all read", "10000", 0),
        ("half unread", "9750", 250),
        ("all unread", "0", 500),
    ] {
        set_read_before(read_before).await;
        let mut milliseconds = Vec::with_capacity(REQUEST_COUNT);
        for _ in 0..REQUEST_COUNT {
            let start = Instant::now();
            let summary = read_discussions(&server, &server.member_token, "/summary").await;
            milliseconds.push(start.elapsed().as_secs_f64() * 1_000.0);
            assert_eq!(summary["unread_count"], expected_unread_count, "{case}");
            assert_eq!(
                summary["anchors"].as_array().expect("a list").len(),
                500,
                "{case}"
            );
        }
        milliseconds.sort_by(f64::total_cmp);
        println!(
            "summary, {case}: {:.1} ms, slowest {:.1} ms",
            milliseconds[REQUEST_COUNT / 2],
            milliseconds[REQUEST_COUNT - 1]
        );
    }
}
