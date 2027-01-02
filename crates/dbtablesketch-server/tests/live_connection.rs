//! The live connection (RT-04) over a real socket: who may open it, what joining gives, whom a batch
//! reaches, and when the server ends it. SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL`
//! is set.

mod common;

use axum::body::Body;
use axum::http::header::{COOKIE, ORIGIN, UPGRADE};
use axum::http::{HeaderValue, StatusCode};
use serde_json::{Value, json};
use tokio::io::AsyncReadExt;
use tokio_tungstenite::tungstenite::Message;

use dbtablesketch_server::features::audit::event::AuditSource;

use common::fixed_now;
use common::live_client::{
    LiveServer, batch_id, batch_message, code_message, handshake_request, join_message,
    rename_diagram,
};
use common::sharing_server::{LIBRARY_ID, OWNER_NAME, own_page_request};
use common::team_server::MEMBER_USER_ID;

/// A diagram id nobody has.
const MISSING_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

/// The name of the member, as the shared server adds them.
const MEMBER_NAME: &str = "Grace Hopper";

/// How many batches one person makes while another one joins.
const BATCH_COUNT: i64 = 100;

/// A ping without content, as it is on the wire.
const PING_FRAME: [u8; 2] = [0x89, 0];

fn live_path(diagram_id: &str) -> String {
    format!("/api/diagrams/{diagram_id}/live")
}

fn revisions(batches: &[Value]) -> Vec<i64> {
    batches
        .iter()
        .map(|batch| batch["revision"].as_i64().expect("a batch has a revision"))
        .collect()
}

// AC: RT-04.1
#[tokio::test]
async fn rt_04_1_the_handshake_refuses_in_the_order_session_origin_level_websocket() {
    let live = LiveServer::start("handshake-refused").await;
    let member_token = live.server.member_token.as_str();
    let send = |origin: Option<&'static str>, diagram_id: &'static str, is_signed_in: bool| {
        let mut request = handshake_request(diagram_id, member_token).map(|()| Body::empty());
        let headers = request.headers_mut();
        headers.remove(ORIGIN);
        if let Some(origin) = origin {
            headers.insert(ORIGIN, HeaderValue::from_static(origin));
        }
        if !is_signed_in {
            headers.remove(COOKIE);
        }
        live.server.send_request(request)
    };

    // Whatever else is wrong with it, a stranger only hears that they are not signed in.
    for diagram_id in [LIBRARY_ID, MISSING_DIAGRAM_ID] {
        let answer = send(None, diagram_id, false).await;
        assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
        assert_eq!(answer.error_code(), "unauthenticated");
    }
    for origin in [
        None,
        Some("null"),
        Some("https://attacker.example.net"),
        Some("http://localhost:9090"),
    ] {
        for diagram_id in [LIBRARY_ID, MISSING_DIAGRAM_ID] {
            let answer = send(origin, diagram_id, true).await;
            assert_eq!(answer.status, StatusCode::FORBIDDEN, "{origin:?}");
            assert_eq!(answer.error_code(), "cross_origin", "{origin:?}");
        }
    }

    // Without a level the library is as missing as an id nobody has: status, headers and every byte,
    // to a WebSocket and to any other request.
    let own_origin = Some("http://localhost");
    let missing = send(own_origin, MISSING_DIAGRAM_ID, true).await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
    assert_eq!(missing.error_code(), "not_found");
    assert_eq!(send(own_origin, LIBRARY_ID, true).await, missing);
    let plain_request = || {
        own_page_request(&live_path(LIBRARY_ID), member_token)
            .body(Body::empty())
            .expect("the request is valid")
    };
    assert_eq!(live.server.send_request(plain_request()).await, missing);

    live.grant(Some("view")).await;
    let answer = live.server.send_request(plain_request()).await;
    assert_eq!(answer.status, StatusCode::UPGRADE_REQUIRED);
    assert_eq!(answer.error_code(), "upgrade_required");
    assert_eq!(answer.header(UPGRADE), Some("websocket"));
}

// AC: RT-04.1
#[tokio::test]
async fn rt_04_1_from_view_on_the_connection_opens_and_tells_the_level() {
    let live = LiveServer::start("handshake-open").await;
    let mut connection_ids = Vec::new();
    for level in ["view", "comment", "edit", "admin"] {
        live.grant(Some(level)).await;
        // `connect` fails for any answer but 101.
        let (_client, joined) = live.join(&live.server.member_token, 1).await;
        let connection_id = joined["connection_id"].clone();
        assert!(!connection_ids.contains(&connection_id), "{joined}");
        // The connection before may still be there.
        let people = joined["people"].clone();
        let own_entry = people.as_array().and_then(|people| people.last());
        let own_entry = own_entry.expect("the person is among those who are there");
        assert_eq!(own_entry["connection_id"], connection_id);
        assert_eq!(own_entry["access"], level);
        assert_eq!(
            joined,
            json!({ "type": "joined", "revision": 1, "access": level,
                "connection_id": connection_id, "user_id": MEMBER_USER_ID, "people": people,
                "discussion_count": 0 })
        );
        connection_ids.push(connection_id);
    }
}

#[tokio::test]
async fn two_people_get_each_others_batches_and_their_own_as_the_confirmation() {
    let live = LiveServer::start("two-people").await;
    live.grant(Some("edit")).await;
    let (mut owner, owner_joined) = live.join(&live.server.owner_token, 1).await;
    let (mut member, member_joined) = live.join(&live.server.member_token, 1).await;

    let by_the_owner = rename_diagram("By the owner");
    owner.send(batch_message(1, 1, by_the_owner.clone())).await;
    let first = owner.receive().await;
    assert_eq!(member.receive().await, first);
    let updated_at = first["updated_at"].clone();
    assert!(updated_at.is_string(), "{first}");
    assert_eq!(
        first,
        json!({ "type": "batch", "revision": 2, "batch_id": batch_id(1),
            "connection_id": owner_joined["connection_id"], "user_id": live.owner_user_id,
            "user_name": OWNER_NAME, "operations": by_the_owner, "created_ids": [], "updated_at": updated_at,
            "code_changes": null, "is_code_written_again": false, "replaced": [] })
    );

    // Made before the owner's came in, so it names what it took the place of.
    member
        .send(batch_message(2, 1, rename_diagram("By the member")))
        .await;
    let second = member.receive().await;
    assert_eq!(owner.receive().await, second);
    assert_eq!(second["revision"], 3);
    assert_eq!(second["connection_id"], member_joined["connection_id"]);
    assert_eq!(second["user_id"], MEMBER_USER_ID);
    assert_eq!(second["user_name"], MEMBER_NAME);
    assert_eq!(
        second["replaced"],
        json!([{ "user_id": live.owner_user_id, "id": LIBRARY_ID, "field": "name" }])
    );

    // The same batch again is answered as the first time, to its sender alone.
    member
        .send(batch_message(2, 1, rename_diagram("By the member")))
        .await;
    assert_eq!(member.receive().await, second);
    owner.assert_was_told_nothing(3).await;
    let (revision, document) = live.stored().await;
    assert_eq!(revision, 3);
    assert_eq!(document["name"], "By the member");
}

#[tokio::test]
async fn who_joins_in_the_middle_of_100_batches_has_them_all_once() {
    let live = LiveServer::start("join-in-the-middle").await;
    live.grant(Some("view")).await;
    let mut owner = live.owner_joins(1).await;
    for number in 1..=BATCH_COUNT {
        owner
            .send(batch_message(
                number,
                1,
                rename_diagram(&format!("Name {number}")),
            ))
            .await;
    }
    let mut owners_batches = owner.receive_batches(30).await;

    // The owner's other batches are on their way while the member joins.
    let mut member = live.member_joins(1).await;
    let count = usize::try_from(BATCH_COUNT).expect("a small number");
    let members_batches = member.receive_batches(count).await;

    owners_batches.extend(owner.receive_batches(count - 30).await);
    let expected: Vec<i64> = (2..=BATCH_COUNT + 1).collect();
    assert_eq!(revisions(&members_batches), expected);
    assert_eq!(members_batches, owners_batches);
    member.assert_was_told_nothing(BATCH_COUNT + 1).await;
}

#[tokio::test]
async fn who_joins_later_is_told_the_names_of_now_and_none_of_a_deleted_account() {
    let live = LiveServer::start("names").await;
    live.grant(Some("edit")).await;
    let database = &live.server.database;
    let mut member = live.member_joins(1).await;
    member
        .send(batch_message(1, 1, rename_diagram("By the member")))
        .await;
    assert_eq!(member.receive().await["user_name"], MEMBER_NAME);

    database
        .execute(
            "UPDATE users SET name = 'Grace Murray' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let mut owner = live.owner_joins(1).await;
    let renamed = owner.receive().await;
    assert_eq!(renamed["user_id"], MEMBER_USER_ID);
    assert_eq!(renamed["user_name"], "Grace Murray");

    let source = AuditSource::by_user(MEMBER_USER_ID, fixed_now());
    let users = &database.database.users;
    let is_deleted = users.delete_account(MEMBER_USER_ID, source).await;
    assert!(is_deleted.expect("the account is deleted"));
    let mut owner = live.owner_joins(1).await;
    let deleted = owner.receive().await;
    assert_eq!(deleted["revision"], 2);
    assert_eq!(deleted["user_id"], Value::Null);
    assert_eq!(deleted["user_name"], Value::Null);
}

// AC: RT-04.2
#[tokio::test]
async fn rt_04_2_a_batch_from_view_or_comment_is_refused_and_reaches_nobody() {
    let live = LiveServer::start("level-too-low").await;
    let mut owner = live.owner_joins(1).await;
    let mut revision = 1;
    for (number, level) in [(1, "view"), (2, "comment")] {
        live.grant(Some(level)).await;
        let mut member = live.member_joins(revision).await;
        let contents = live.server.database.contents().await;
        for message in [
            batch_message(number + 10, revision, rename_diagram("By the member")),
            code_message(number + 20, revision, json!([])),
        ] {
            member.send(message.clone()).await;
            let refused = member.receive().await;
            assert_eq!(refused["type"], "refused", "{level}: {refused}");
            assert_eq!(refused["batch_id"], message["batch_id"], "{level}");
            assert_eq!(refused["code"], "forbidden", "{level}");
            // The editor keeps the change, and is told what it may do.
            let access = json!({ "type": "access", "access": level });
            assert_eq!(member.receive().await, access, "{level}");
        }
        assert!(live.server.database.contents().await == contents, "{level}");

        // Both still get every change, and the owner's own is the next thing they hear of.
        owner
            .send(batch_message(number, revision, rename_diagram(level)))
            .await;
        revision += 1;
        let batch = member.receive().await;
        assert_eq!(batch["revision"], revision, "{level}: {batch}");
        assert_eq!(owner.receive().await, batch, "{level}");
    }
}

#[tokio::test]
async fn a_batch_that_cannot_be_taken_is_refused_to_its_sender_alone() {
    let live = LiveServer::start("refused").await;
    live.grant(Some("view")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let missing_table = json!([{ "op": "table.delete", "id": "no-such-table" }]);
    owner.send(batch_message(1, 1, missing_table)).await;
    let refused = owner.receive().await;
    assert_eq!(refused["type"], "refused", "{refused}");
    assert_eq!(refused["batch_id"], batch_id(1));
    assert!(refused["message"].is_string(), "{refused}");

    let unfinished_code = json!([{ "from": 0, "to": 0, "insert": "Table a {\n" }]);
    owner.send(code_message(2, 1, unfinished_code)).await;
    let refused = owner.receive().await;
    assert_eq!(refused["batch_id"], batch_id(2));
    assert_eq!(refused["code"], "code_conflict");

    member.assert_was_told_nothing(1).await;
    assert_eq!(live.stored().await.0, 1);
}

#[tokio::test]
async fn an_editor_that_has_to_load_the_diagram_again_changes_nothing_until_it_joins() {
    let live = LiveServer::start("reload-needed").await;
    let mut owner = live.connect(&live.server.owner_token).await;
    let reload_needed = json!({ "type": "reload_needed" });
    for revision in [0, 7] {
        owner.send(join_message(revision)).await;
        assert_eq!(owner.receive().await, reload_needed, "{revision}");
        // On its way when the editor was told.
        owner
            .send(batch_message(1, 1, rename_diagram("Too early")))
            .await;
        assert_eq!(owner.receive().await, reload_needed, "{revision}");
    }
    assert_eq!(live.stored().await.0, 1);

    owner.assert_was_told_nothing(1).await;
    // A whole document saved over the diagram is told by no batch.
    let library = &live.server;
    let saved = library
        .save(1, common::sharing_server::LIBRARY_DOCUMENT)
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    live.tend_at(30).await;
    assert_eq!(owner.receive().await, reload_needed);
    owner.assert_was_told_nothing(2).await;
}

#[tokio::test]
async fn a_message_that_cannot_be_read_closes_the_connection_with_1008() {
    let live = LiveServer::start("unreadable").await;
    for frame in [
        Message::text("not JSON"),
        Message::text(json!({ "type": "leave" }).to_string()),
        Message::text(json!({ "type": "join", "revision": "1" }).to_string()),
        Message::binary(join_message(1).to_string().into_bytes()),
    ] {
        let mut owner = live.owner_joins(1).await;
        owner.send_frame(frame.clone()).await;
        assert_eq!(owner.receive_close_code().await, 1008, "{frame:?}");
        assert!(owner.next_frame().await.is_none(), "{frame:?}");
    }

    // One that can is no reason.
    let mut owner = live.owner_joins(1).await;
    let presence = json!({ "type": "presence", "cursor": { "x": 1, "y": 2 }, "selection": [],
        "code_selection": null, "code_revision": null, "view": null,
        "place": "canvas", "is_presenting": false, "following": null });
    owner.send(presence).await;
    owner.assert_was_told_nothing(1).await;
}

#[tokio::test]
async fn an_editor_that_answers_no_ping_is_dropped_after_two() {
    let live = LiveServer::start("no-answer").await;
    let mut silent = live.owner_joins(1).await.into_stream();
    for seconds in [20, 40] {
        live.tend_at(seconds).await;
        let mut frame = [0; 2];
        silent
            .read_exact(&mut frame)
            .await
            .expect("the connection is open");
        assert_eq!(frame, PING_FRAME, "after {seconds} seconds");
    }
    live.tend_at(60).await;
    let mut rest = Vec::new();
    // The end of the connection, without a word before it.
    let _ = silent.read_to_end(&mut rest).await;
    assert!(rest.is_empty(), "{rest:?}");
}

#[tokio::test]
async fn an_editor_that_answers_its_pings_stays() {
    let live = LiveServer::start("answers").await;
    let mut owner = live.owner_joins(1).await;
    for round in 1..=5 {
        live.tend_at(20 * round).await;
        let frame = owner.next_frame().await;
        assert!(matches!(frame, Some(Message::Ping(_))), "{frame:?}");
        // The answer goes out with the next message, and the server has heard both by its reply.
        owner.assert_was_told_nothing(1).await;
    }
}

#[tokio::test]
async fn every_30_seconds_a_new_level_is_told_and_a_lost_one_closes_with_4404() {
    let live = LiveServer::start("level-changes").await;
    live.grant(Some("edit")).await;
    let mut member = live.member_joins(1).await;
    live.grant(Some("view")).await;
    live.tend_at(29).await;
    member.assert_was_told_nothing(1).await;

    // Joining told the new level already, so only a further one is news.
    live.grant(Some("comment")).await;
    live.tend_at(59).await;
    assert_eq!(
        member.receive().await,
        json!({ "type": "access", "access": "comment" })
    );
    live.tend_at(89).await;
    member.assert_was_told_nothing(1).await;

    live.grant(None).await;
    live.tend_at(119).await;
    assert_eq!(member.receive_close_code().await, 4404);
}

#[tokio::test]
async fn a_batch_or_a_join_after_the_access_ended_closes_with_4404_at_once() {
    let live = LiveServer::start("access-ended").await;
    for message in [
        batch_message(1, 1, rename_diagram("By the member")),
        join_message(1),
    ] {
        live.grant(Some("edit")).await;
        let mut member = live.member_joins(1).await;
        live.grant(None).await;
        member.send(message.clone()).await;
        assert_eq!(member.receive_close_code().await, 4404, "{message}");
    }
    assert_eq!(live.stored().await.0, 1);
}

// AC: RT-04.4
#[tokio::test]
async fn rt_04_4_who_is_signed_out_or_whose_session_ran_out_is_closed_with_4401() {
    let live = LiveServer::start("session-ended").await;
    live.grant(Some("view")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let database = &live.server.database;
    let last_used_times = "SELECT last_used_at FROM sessions WHERE user_id = ?";
    let owners_last_use = database.text(last_used_times, &[&live.owner_user_id]).await;
    database
        .execute("DELETE FROM sessions WHERE user_id = ?", &[MEMBER_USER_ID])
        .await;
    live.tend_at(30).await;
    assert_eq!(member.receive_close_code().await, 4401);
    owner.assert_was_told_nothing(1).await;

    // An open tab is no use of the session: it is not renewed, and ends after its 30 days.
    let day = 24 * 60 * 60;
    live.tend_at(29 * day).await;
    owner.assert_was_told_nothing(1).await;
    assert_eq!(
        database.text(last_used_times, &[&live.owner_user_id]).await,
        owners_last_use
    );
    live.tend_at(30 * day).await;
    assert_eq!(owner.receive_close_code().await, 4401);
}
