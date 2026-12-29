//! Who is told of discussions as levels change (RT-03.6): view is enough, and once somebody has no
//! level nothing reaches them any more. SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL`
//! is set.

mod common;

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use common::discussion_steps::{
    discussions_path, message_body, messages_path, numbered_id, thread_body,
};
use common::live_client::{LiveServer, batch_message, rename_diagram};
use common::sharing_server::LIBRARY_ID;
use common::team_server::{MEMBER_USER_ID, grant_path, level_body};

/// The code of a connection to a diagram that its person has no level on.
const DIAGRAM_MISSING: u16 = 4404;

/// How many answers follow the lost level.
const LATER_ANSWERS: u64 = 5;

/// Starts a thread of the owner's on the server that people are connected to.
async fn owner_starts(live: &LiveServer) -> String {
    let thread_id = numbered_id(1);
    let anchor = json!({ "kind": "diagram" });
    let body = thread_body(&thread_id, &numbered_id(2), &anchor, "Is this complete?");
    let path = discussions_path(LIBRARY_ID);
    let started = live
        .send(Method::POST, &path, Some(&body), &live.server.owner_token)
        .await;
    assert_eq!(started.status, StatusCode::CREATED);
    thread_id
}

async fn answer_status(
    live: &LiveServer,
    session_token: &str,
    thread_id: &str,
    number: u64,
) -> StatusCode {
    let body = message_body(&numbered_id(number), "Not yet.");
    let path = messages_path(LIBRARY_ID, thread_id);
    live.send(Method::POST, &path, Some(&body), session_token)
        .await
        .status
}

/// Changes the member's level through the API, which tells their connection.
async fn change_level(live: &LiveServer, level: Option<&str>) {
    let path = grant_path(&format!("users/{MEMBER_USER_ID}"));
    let owner_token = &live.server.owner_token;
    let changed = match level {
        Some(level) => {
            let body = level_body(level);
            live.send(Method::PUT, &path, Some(&body), owner_token)
                .await
        }
        None => live.send(Method::DELETE, &path, None, owner_token).await,
    };
    assert!(changed.status.is_success(), "{}", changed.status);
}

/// Whether the message is an event with this count.
fn is_event(message: &Value, discussion_count: i64) -> bool {
    message["type"] == "discussion" && message["discussion_count"] == discussion_count
}

// AC: RT-03.6
#[tokio::test]
async fn rt_03_6_at_view_everything_still_comes_and_at_none_nothing_does() {
    let live = LiveServer::start("discussion-levels").await;
    live.grant(Some("comment")).await;
    let (owner_token, member_token) = (&live.server.owner_token, &live.server.member_token);
    let mut member = live.member_joins(1).await;
    let thread_id = owner_starts(&live).await;
    assert!(is_event(&member.receive().await, 1));
    let answered = answer_status(&live, member_token, &thread_id, 3).await;
    assert_eq!(answered, StatusCode::CREATED);
    assert!(is_event(&member.receive().await, 2), "one's own too");

    change_level(&live, Some("view")).await;
    let access = member.receive().await;
    assert_eq!(access, json!({ "type": "access", "access": "view" }));
    let refused = answer_status(&live, member_token, &thread_id, 4).await;
    assert_eq!(refused, StatusCode::FORBIDDEN);
    let answered = answer_status(&live, owner_token, &thread_id, 5).await;
    assert_eq!(answered, StatusCode::CREATED);
    assert!(is_event(&member.receive().await, 3));

    change_level(&live, None).await;
    for number in 0..LATER_ANSWERS {
        let answered = answer_status(&live, owner_token, &thread_id, 0x10 + number).await;
        assert_eq!(answered, StatusCode::CREATED);
    }
    assert_eq!(member.receive_close_code().await, DIAGRAM_MISSING);
}

// AC: RT-03.6
#[tokio::test]
async fn rt_03_6_a_change_that_is_being_taken_lets_no_event_through_after_the_level_is_gone() {
    let live = LiveServer::start("discussion-lost-level").await;
    live.grant(Some("edit")).await;
    let thread_id = owner_starts(&live).await;
    let mut member = live.member_joins(1).await;
    // The connection is busy with these while the level goes and the answers come.
    for number in 1..=20 {
        member
            .send(batch_message(number, 1, rename_diagram("Busy")))
            .await;
    }
    change_level(&live, None).await;
    for number in 0..LATER_ANSWERS {
        let owner_token = &live.server.owner_token;
        let answered = answer_status(&live, owner_token, &thread_id, 0x10 + number).await;
        assert_eq!(answered, StatusCode::CREATED);
    }
    loop {
        match member.next_frame().await {
            Some(tokio_tungstenite::tungstenite::Message::Text(text)) => {
                let message: Value = serde_json::from_str(&text).expect("a message is JSON");
                assert!(message["type"] != "discussion", "an event came through");
            }
            Some(tokio_tungstenite::tungstenite::Message::Close(Some(frame))) => {
                assert_eq!(u16::from(frame.code), DIAGRAM_MISSING);
                break;
            }
            Some(_) => {}
            None => panic!("the connection ended without a code"),
        }
    }
}
