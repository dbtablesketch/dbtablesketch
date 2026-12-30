//! Discussions told over the live connection (RT-03.2, RT-03.3, RT-03.5, RT-03.7, RT-03.8): what each
//! stored write tells and to whom, in which order, and how somebody finds what they missed. SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set. No assertion message prints a message's
//! text.

mod common;

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::state::AppState;
use futures_util::future::join_all;
use serde_json::{Value, json};

use common::discussion_steps::{
    discussion_count, discussions_path, has_answered, has_started, mention_of, message_body,
    message_path, messages_path, numbered_id, thread_body,
};
use common::live_client::{LiveClient, LiveServer, batch_message, rename_diagram};
use common::sharing_server::{Answer, LIBRARY_ID, OWNER_EMAIL, OWNER_NAME};
use common::team_server::MEMBER_USER_ID;
use dbtablesketch_server::features::live::live_diagram::{JoinAnswer, LiveEvent, LiveSeat};
use dbtablesketch_server::features::live::service::LiveService;

/// How many answers are sent at the same time.
const ANSWERS_AT_ONCE: u64 = 40;

/// How many events leave the document as it was (RT-03.7).
const EVENT_COUNT: u64 = 100;

fn whole_diagram() -> Value {
    json!({ "kind": "diagram" })
}

fn thread_path(thread_id: &str, rest: &str) -> String {
    format!("{}/{thread_id}{rest}", discussions_path(LIBRARY_ID))
}

/// Sends a request of the owner's to the server that people are connected to.
async fn owner_sends(live: &LiveServer, method: Method, path: &str, body: Option<&str>) -> Answer {
    live.send(method, path, body, &live.server.owner_token)
        .await
}

/// Starts a thread of the owner's about the whole diagram, its message with the next id.
async fn owner_starts(live: &LiveServer, number: u64) -> String {
    let thread_id = numbered_id(number);
    let body = thread_body(
        &thread_id,
        &numbered_id(number + 1),
        &whole_diagram(),
        "Is this complete?",
    );
    let path = discussions_path(LIBRARY_ID);
    let started = owner_sends(live, Method::POST, &path, Some(&body)).await;
    assert_eq!(started.status, StatusCode::CREATED);
    thread_id
}

async fn owner_answers(live: &LiveServer, thread_id: &str, number: u64) -> Answer {
    let body = message_body(&numbered_id(number), "Not yet.");
    let path = messages_path(LIBRARY_ID, thread_id);
    let answered = owner_sends(live, Method::POST, &path, Some(&body)).await;
    assert_eq!(answered.status, StatusCode::CREATED);
    answered
}

/// The next message, which has to be of this type.
async fn receive_type(client: &mut LiveClient, message_type: &str) -> Value {
    let message = client.receive().await;
    assert!(message["type"] == message_type, "another type of message");
    message
}

/// The event that everybody gets for what the owner did.
fn event(live: &LiveServer, count: i64, thread_id: &str, change: &Value) -> Value {
    let mut event = json!({ "type": "discussion", "discussion_count": count,
        "thread_id": thread_id, "user_id": live.owner_user_id, "user_name": OWNER_NAME });
    for (field, value) in change.as_object().expect("an object") {
        event[field] = value.clone();
    }
    event
}

// AC: RT-03.2
#[tokio::test]
async fn rt_03_2_each_event_has_what_the_rest_answer_has() {
    let live = LiveServer::start("discussion-kinds").await;
    live.grant(Some("view")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let thread_id = numbered_id(1);
    let (first_id, second_id, third_id) = (numbered_id(2), numbered_id(3), numbered_id(4));
    let answers_path = messages_path(LIBRARY_ID, &thread_id);

    let table = json!({ "kind": "table", "id": "books" });
    let start = thread_body(&thread_id, &first_id, &table, "Is this complete?");
    let second = message_body(&second_id, "Not yet.");
    let third = message_body(&third_id, "Now it is.");
    let new_text = format!("Nearly, {}.", mention_of(MEMBER_USER_ID));
    let new_text = json!({ "text": new_text }).to_string();
    let resolve = json!({ "status": "resolved" }).to_string();
    let attach = json!({ "anchor": whole_diagram() }).to_string();
    let requests = [
        (
            Method::POST,
            discussions_path(LIBRARY_ID),
            start,
            "thread_started",
            "thread",
        ),
        (
            Method::POST,
            answers_path.clone(),
            second,
            "message_added",
            "message",
        ),
        (
            Method::POST,
            answers_path,
            third,
            "message_added",
            "message",
        ),
        (
            Method::PUT,
            message_path(&thread_id, &second_id),
            new_text,
            "message_changed",
            "message",
        ),
        (
            Method::PUT,
            thread_path(&thread_id, "/status"),
            resolve,
            "status_changed",
            "thread",
        ),
        (
            Method::PUT,
            thread_path(&thread_id, "/anchor"),
            attach,
            "anchor_changed",
            "thread",
        ),
    ];
    let mut count = 0;
    let mut heard = Vec::new();
    for (method, path, body, kind, content) in requests {
        let answer = owner_sends(&live, method, &path, Some(&body)).await;
        assert!(answer.status.is_success(), "{kind}: {}", answer.status);
        count += 1;
        let mut change = json!({ "kind": kind });
        change[content] = answer.json();
        let expected = event(&live, count, &thread_id, &change);
        for client in [&mut owner, &mut member] {
            let told = client.receive().await;
            assert!(told == expected, "{kind} is told as it is answered");
            heard.push(told);
        }
    }

    // A deleted one has no answer to compare with but what the thread has from then on.
    let deletions = [
        (message_path(&thread_id, &third_id), Some(&third_id)),
        (message_path(&thread_id, &first_id), Some(&first_id)),
        // The last one with a text.
        (message_path(&thread_id, &second_id), None),
    ];
    for (path, message_id) in deletions {
        let answer = owner_sends(&live, Method::DELETE, &path, None).await;
        assert_eq!(answer.status, StatusCode::NO_CONTENT);
        count += 1;
        let change = if let Some(message_id) = message_id {
            let thread = owner_sends(&live, Method::GET, &thread_path(&thread_id, ""), None).await;
            let messages = thread.json()["messages"].clone();
            let left = messages
                .as_array()
                .expect("a list")
                .iter()
                .find(|message| message["id"] == *message_id)
                .cloned();
            assert_eq!(left.is_some(), *message_id == first_id);
            json!({ "kind": "message_deleted", "message_id": message_id, "message": left })
        } else {
            json!({ "kind": "thread_deleted" })
        };
        let expected = event(&live, count, &thread_id, &change);
        for client in [&mut owner, &mut member] {
            assert!(client.receive().await == expected, "the deletion {count}");
        }
    }

    let other_thread_id = owner_starts(&live, 0x10).await;
    let path = thread_path(&other_thread_id, "");
    let deleted = owner_sends(&live, Method::DELETE, &path, None).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let change = json!({ "kind": "thread_deleted" });
    let expected = event(&live, count + 2, &other_thread_id, &change);
    for client in [&mut owner, &mut member] {
        heard.push(receive_type(client, "discussion").await);
        assert!(client.receive().await == expected, "a deleted thread");
    }
    let heard = json!(heard).to_string();
    assert!(!heard.contains(OWNER_EMAIL), "an email was told");
}

// AC: RT-03.2
#[tokio::test]
async fn rt_03_2_what_is_refused_fails_or_changes_nothing_is_told_to_nobody() {
    let live = LiveServer::start("discussion-silence").await;
    live.grant(Some("view")).await;
    let thread_id = owner_starts(&live, 1).await;
    let (first_id, other_id) = (numbered_id(2), numbered_id(0x20));
    let mut owner = live.owner_joins(1).await;
    let (owner_token, member_token) = (&live.server.owner_token, &live.server.member_token);
    let count_before = discussion_count(&live.server).await;

    let threads = discussions_path(LIBRARY_ID);
    let answers = messages_path(LIBRARY_ID, &thread_id);
    let status = thread_path(&thread_id, "/status");
    let anchor = thread_path(&thread_id, "/anchor");
    let first_message = message_path(&thread_id, &first_id);
    let missing_answers = messages_path(LIBRARY_ID, &other_id);
    let missing_table = json!({ "kind": "table", "id": "no-such-table" });
    let start_again = thread_body(&thread_id, &first_id, &whole_diagram(), "Is this complete?");
    let id_taken = thread_body(&other_id, &first_id, &whole_diagram(), "Mine?");
    let no_anchor = thread_body(&other_id, &numbered_id(0x21), &missing_table, "Where?");
    let answer = message_body(&other_id, "Not yet.");
    let empty = message_body(&other_id, " ");
    let open = json!({ "status": "open" }).to_string();
    let same_anchor = json!({ "anchor": whole_diagram() }).to_string();
    let to_missing = json!({ "anchor": missing_table }).to_string();
    let same_text = json!({ "text": "Is this complete?" }).to_string();
    let cases = [
        (Method::POST, &threads, Some(&start_again), owner_token, 201),
        (Method::PUT, &status, Some(&open), owner_token, 200),
        (Method::PUT, &anchor, Some(&same_anchor), owner_token, 200),
        (
            Method::PUT,
            &first_message,
            Some(&same_text),
            owner_token,
            200,
        ),
        (Method::POST, &threads, Some(&id_taken), owner_token, 409),
        (Method::POST, &threads, Some(&no_anchor), owner_token, 422),
        (Method::POST, &answers, Some(&empty), owner_token, 422),
        (Method::PUT, &anchor, Some(&to_missing), owner_token, 422),
        (
            Method::POST,
            &missing_answers,
            Some(&answer),
            owner_token,
            404,
        ),
        (Method::POST, &answers, Some(&answer), member_token, 403),
        (Method::DELETE, &first_message, None, member_token, 403),
    ];
    for (place, (method, path, body, session_token, status)) in cases.into_iter().enumerate() {
        let answered = live
            .send(method, path, body.map(String::as_str), session_token)
            .await;
        assert_eq!(answered.status.as_u16(), status, "request {place}");
    }
    assert_eq!(discussion_count(&live.server).await, count_before);
    owner.assert_was_told_nothing(1).await;
}

// AC: RT-03.3
#[tokio::test]
async fn rt_03_3_answers_at_once_arrive_in_the_order_of_their_counts() {
    let live = LiveServer::start("discussion-order").await;
    let thread_id = owner_starts(&live, 1).await;
    let mut owner = live.owner_joins(1).await;
    join_all((0..ANSWERS_AT_ONCE).map(|number| owner_answers(&live, &thread_id, 0x100 + number)))
        .await;
    // Counts and numbers without a gap, so nobody reads anything again.
    for place in 0..i64::try_from(ANSWERS_AT_ONCE).expect("a small number") {
        let told = receive_type(&mut owner, "discussion").await;
        assert_eq!(told["discussion_count"], 2 + place);
        assert_eq!(told["message"]["number"], 2 + place);
    }
    owner.assert_was_told_nothing(1).await;
}

// AC: RT-03.3
#[tokio::test]
async fn rt_03_3_joining_tells_the_count_and_everything_after_it_comes() {
    let live = LiveServer::start("discussion-joined").await;
    let (client, joined) = live.join(&live.server.owner_token, 1).await;
    assert_eq!(joined["discussion_count"], 0);
    let thread_id = owner_starts(&live, 1).await;
    // Whoever lost the connection sees by the count that something is missing.
    drop(client);
    owner_answers(&live, &thread_id, 3).await;
    let (mut client, joined) = live.join(&live.server.owner_token, 1).await;
    assert_eq!(joined["discussion_count"], 2);
    owner_answers(&live, &thread_id, 4).await;
    let told = receive_type(&mut client, "discussion").await;
    assert_eq!(told["discussion_count"], 3);
}

// AC: RT-03.3
#[tokio::test]
async fn rt_03_3_somebody_who_joins_while_others_write_misses_nothing() {
    let live = LiveServer::start("discussion-joining").await;
    let thread_id = owner_starts(&live, 1).await;
    let writing = async {
        for number in 0..ANSWERS_AT_ONCE {
            owner_answers(&live, &thread_id, 0x100 + number).await;
        }
    };
    let joining = join_all((0..5).map(|_| live.join(&live.server.owner_token, 1)));
    let ((), joined_clients) = tokio::join!(writing, joining);
    let last_count = discussion_count(&live.server).await;
    for (mut client, joined) in joined_clients {
        let mut known_count = joined["discussion_count"].as_i64().expect("a count");
        while known_count < last_count {
            let told = receive_type(&mut client, "discussion").await;
            let told_count = told["discussion_count"].as_i64().expect("a count");
            // One that was told before the count was read is no news.
            if told_count > known_count {
                assert_eq!(told_count, known_count + 1, "nothing is left out");
                known_count = told_count;
            }
        }
    }
}

// AC: RT-03.5
#[tokio::test]
async fn rt_03_5_what_somebody_has_read_is_told_to_them_alone() {
    let live = LiveServer::start("discussion-marks").await;
    live.grant(Some("view")).await;
    let member_token = &live.server.member_token;
    // The first look, after which each message of somebody else is unread.
    let summary_path = format!("{}/summary", discussions_path(LIBRARY_ID));
    live.send(Method::GET, &summary_path, None, member_token)
        .await;
    let thread_id = owner_starts(&live, 1).await;
    owner_answers(&live, &thread_id, 3).await;
    let mut owner = live.owner_joins(1).await;
    let mut member_tabs = [live.member_joins(1).await, live.member_joins(1).await];

    let read_path = thread_path(&thread_id, "/read");
    let read_second = json!({ "message_id": numbered_id(3) }).to_string();
    let read_first = json!({ "message_id": numbered_id(2) }).to_string();
    // The same mark again and an earlier one move nothing, and tell nothing.
    for body in [&read_second, &read_second, &read_first] {
        let marked = live
            .send(Method::PUT, &read_path, Some(body), member_token)
            .await;
        assert_eq!(marked.status, StatusCode::NO_CONTENT);
    }
    let expected =
        json!({ "type": "discussion_read", "thread_id": thread_id, "last_read_number": 2 });
    for tab in &mut member_tabs {
        assert_eq!(tab.receive().await, expected);
        tab.assert_was_told_nothing(1).await;
    }

    owner_answers(&live, &thread_id, 4).await;
    for client in member_tabs.iter_mut().chain([&mut owner]) {
        receive_type(client, "discussion").await;
    }
    let all_path = format!("{}/read", discussions_path(LIBRARY_ID));
    let read_all = json!({ "discussion_count": 3 }).to_string();
    for _ in 0..2 {
        let marked = live
            .send(Method::PUT, &all_path, Some(&read_all), member_token)
            .await;
        assert_eq!(marked.status, StatusCode::NO_CONTENT);
    }
    let expected =
        json!({ "type": "discussion_read", "thread_id": null, "last_read_number": null });
    for tab in &mut member_tabs {
        assert_eq!(tab.receive().await, expected);
        tab.assert_was_told_nothing(1).await;
    }
    owner.assert_was_told_nothing(1).await;
}

/// The library's `revision` and `updated_at`, and the ids of its kept batches.
async fn document_state(live: &LiveServer) -> (Vec<Vec<String>>, Vec<Vec<String>>) {
    let database = &live.server.database;
    let diagram = database
        .text_rows(
            "SELECT CAST(revision AS TEXT), CAST(updated_at AS TEXT) FROM diagrams WHERE id = ?",
            &[LIBRARY_ID],
        )
        .await;
    let batches = database
        .text_rows(
            "SELECT batch_id FROM diagram_batches WHERE diagram_id = ? ORDER BY revision",
            &[LIBRARY_ID],
        )
        .await;
    (diagram, batches)
}

// AC: RT-03.7
#[tokio::test]
async fn rt_03_7_a_hundred_events_leave_the_document_as_it_was() {
    let live = LiveServer::start("discussion-document").await;
    let mut owner = live.owner_joins(1).await;
    owner
        .send(batch_message(1, 1, rename_diagram("Before")))
        .await;
    owner.receive_batches(1).await;
    let state_before = document_state(&live).await;
    assert_eq!(state_before.1.len(), 1, "the batch is kept");
    let stored_before = live.stored().await;

    live.server
        .clock
        .set(common::fixed_now() + time::Duration::seconds(5));
    let thread_id = owner_starts(&live, 1).await;
    for number in 1..EVENT_COUNT {
        owner_answers(&live, &thread_id, 0x100 + number).await;
    }
    for _ in 0..EVENT_COUNT {
        receive_type(&mut owner, "discussion").await;
    }
    assert!(document_state(&live).await == state_before);
    assert!(live.stored().await == stored_before);

    // The next change is the next revision, and says nothing of what was in between.
    owner
        .send(batch_message(2, 2, rename_diagram("After")))
        .await;
    let batches = owner.receive_batches(1).await;
    assert_eq!(batches[0]["revision"], 3);
    assert_eq!(batches[0]["replaced"], json!([]));
}

/// Takes a place in the library on this server.
async fn join_library(service: &LiveService, user_id: &str) -> LiveSeat {
    match service.join(user_id, LIBRARY_ID, 1).await {
        Ok(JoinAnswer::Joined(seat)) => seat,
        _ => panic!("not joined"),
    }
}

// AC: RT-03.8
#[tokio::test]
async fn rt_03_8_another_server_tells_the_new_count_after_30_seconds() {
    let live = LiveServer::start("discussion-servers").await;
    live.grant(Some("comment")).await;
    let mut member = live.member_joins(1).await;
    live.tend_at(0).await;
    // `server` is another process on the same database, with open diagrams of its own.
    let (server, thread_id) = (&live.server, numbered_id(1));
    has_started(
        server,
        &server.owner_token,
        &thread_id,
        &numbered_id(2),
        "Is this complete?",
    )
    .await;
    has_answered(
        server,
        &server.owner_token,
        &thread_id,
        &numbered_id(3),
        "Not yet.",
    )
    .await;

    live.tend_at(29).await;
    member.assert_was_told_nothing(1).await;
    // Joining again read the count, so a second connection has to show that the look tells it.
    let state = AppState {
        clock: server.clock.clone(),
        ..server.database.state()
    };
    let there = LiveService::from_ref(&state);
    let mut seat = join_library(&there, MEMBER_USER_ID).await;
    assert_eq!(seat.discussion_count, 2);
    owner_answers(&live, &thread_id, 4).await;
    receive_type(&mut member, "discussion").await;

    server
        .clock
        .set(common::fixed_now() + time::Duration::seconds(58));
    there.tend_open_diagrams().await;
    assert!(seat.events.try_recv().is_err(), "not due yet");
    server
        .clock
        .set(common::fixed_now() + time::Duration::seconds(59));
    there.tend_open_diagrams().await;
    assert!(matches!(
        seat.events.try_recv(),
        Ok(LiveEvent::BesideBatches(_))
    ));
    there.tend_open_diagrams().await;
    assert!(seat.events.try_recv().is_err(), "told once");
}

// AC: RT-03.8
#[tokio::test]
async fn rt_03_8_the_count_of_another_server_comes_over_the_connection() {
    let live = LiveServer::start("discussion-count").await;
    let mut owner = live.owner_joins(1).await;
    let (server, thread_id) = (&live.server, numbered_id(1));
    has_started(
        server,
        &server.owner_token,
        &thread_id,
        &numbered_id(2),
        "Is this complete?",
    )
    .await;
    live.tend_at(30).await;
    let expected = json!({ "type": "discussion_count", "discussion_count": 1 });
    assert_eq!(owner.receive().await, expected);

    // What this server stores is no news for its next look.
    owner_answers(&live, &thread_id, 3).await;
    receive_type(&mut owner, "discussion").await;
    live.tend_at(60).await;
    owner.assert_was_told_nothing(1).await;
}
