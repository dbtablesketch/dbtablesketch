//! What one connection may cost the others (RT-04.10), and what a server that stops does with them
//! (the server's half of RT-04.8), over real sockets. SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set.

mod common;

use std::time::Duration;

use axum::http::StatusCode;
use dbtablesketch_server::features::live::connection::MOST_PRESENCE_BYTES;
use dbtablesketch_server::features::live::open_connections::MOST_CONNECTIONS_TO_A_DIAGRAM;
use serde_json::{Value, json};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio_tungstenite::tungstenite::Message;

use common::live_client::{LiveClient, LiveServer, batch_id, batch_message, rename_diagram};

/// The length of each batch that an editor does not read.
const LONG_TEXT_BYTES: usize = 1024 * 1024;

/// How many of them there are: more than may wait and the network holds together.
const LONG_BATCH_COUNT: i64 = 40;

/// The start of a text frame that says it is longer than any server takes, with its mask.
const ENDLESS_FRAME_START: [u8; 14] = [0x81, 0xff, 0, 0, 0, 0xff, 0, 0, 0, 0, 1, 2, 3, 4];

/// A close frame with the code 1009, as it is on the wire.
const TOO_LARGE_CLOSE_FRAME: [u8; 4] = [0x88, 2, 0x03, 0xf1];

fn describe_diagram(description: &str) -> Value {
    json!([{ "op": "diagram.update", "set": { "description": description } }])
}

fn delete_table(table_id: &str) -> Value {
    json!([{ "op": "table.delete", "id": table_id }])
}

/// Every batch the editor still gets, by revision, and the code the connection then ends with.
async fn read_to_the_end(client: &mut LiveClient) -> (Vec<i64>, Option<u16>) {
    let mut revisions = Vec::new();
    let mut close_code = None;
    while let Some(frame) = client.next_frame().await {
        match frame {
            Message::Text(text) => {
                let message: Value = serde_json::from_str(&text).expect("a message is JSON");
                if message["type"] == "presence" {
                    continue;
                }
                assert_eq!(message["type"], "batch");
                revisions.push(message["revision"].as_i64().expect("a revision"));
            }
            Message::Close(frame) => close_code = frame.map(|frame| frame.code.into()),
            _ => {}
        }
    }
    (revisions, close_code)
}

async fn assert_too_large(client: &mut LiveClient, number: i64) {
    let refused = client.receive().await;
    assert_eq!(refused["type"], "refused");
    assert_eq!(refused["batch_id"], batch_id(number));
    assert_eq!(refused["code"], "diagram_too_large");
    assert!(refused["message"].is_string());
}

// AC: RT-04.10
#[tokio::test]
async fn rt_04_10_an_editor_that_never_reads_is_closed_with_4408_and_holds_up_nobody() {
    let live = LiveServer::start("never-reads").await;
    live.grant(Some("view")).await;
    let mut slow = live.member_joins(1).await;
    let mut owner = live.owner_joins(1).await;
    let long_text = "a".repeat(LONG_TEXT_BYTES);
    for number in 1..=LONG_BATCH_COUNT {
        owner
            .send(batch_message(number, number, describe_diagram(&long_text)))
            .await;
        // Each is confirmed while the slow one has not read a single message.
        assert_eq!(owner.receive().await["revision"], number + 1);
    }

    let (revisions, close_code) = read_to_the_end(&mut slow).await;
    assert_eq!(close_code, Some(4408));
    let last_revision = revisions.last().copied().unwrap_or(1);
    let expected: Vec<i64> = (2..=last_revision).collect();
    assert_eq!(revisions, expected, "what it got has no gap");
    assert!(last_revision <= LONG_BATCH_COUNT, "{last_revision}");

    // It comes back and gets the rest, though that is more than may wait for it.
    let mut returned = live.member_joins(last_revision).await;
    for revision in last_revision + 1..=LONG_BATCH_COUNT + 1 {
        assert_eq!(returned.receive().await["revision"], revision);
    }
    owner.assert_was_told_nothing(LONG_BATCH_COUNT + 1).await;
}

// AC: RT-04.10
#[tokio::test]
async fn rt_04_10_a_batch_over_the_limit_or_that_makes_the_diagram_so_is_refused() {
    let document_bytes = {
        let live = LiveServer::start("too-large-size").await;
        live.stored().await.1.to_string().len()
    };
    let most_bytes = document_bytes + 2_000;
    let live = LiveServer::start_with("too-large", |state| {
        state.with_max_diagram_bytes(most_bytes)
    })
    .await;
    live.grant(Some("view")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;

    let too_long = "a".repeat(most_bytes);
    owner
        .send(batch_message(1, 1, describe_diagram(&too_long)))
        .await;
    assert_too_large(&mut owner, 1).await;
    let too_much = "a".repeat(3_000);
    owner
        .send(batch_message(2, 1, describe_diagram(&too_much)))
        .await;
    assert_too_large(&mut owner, 2).await;
    member.assert_was_told_nothing(1).await;
    assert_eq!(live.stored().await.0, 1);

    // One that fits is taken, and then there is no more room for a second one.
    let fitting = "a".repeat(1_500);
    owner
        .send(batch_message(3, 1, describe_diagram(&fitting)))
        .await;
    assert_eq!(owner.receive().await["revision"], 2);
    assert_eq!(member.receive().await["revision"], 2);
    owner
        .send(batch_message(4, 2, rename_diagram(&fitting)))
        .await;
    assert_too_large(&mut owner, 4).await;
    owner.send(batch_message(5, 2, describe_diagram(""))).await;
    assert_eq!(owner.receive().await["revision"], 3);
}

// AC: RT-04.10
#[tokio::test]
async fn rt_04_10_a_diagram_that_is_too_large_already_can_only_become_smaller() {
    let live = LiveServer::start_with("too-large-already", |state| {
        state.with_max_diagram_bytes(1_000)
    })
    .await;
    let mut owner = live.owner_joins(1).await;
    owner
        .send(batch_message(
            1,
            1,
            rename_diagram("A longer name than before"),
        ))
        .await;
    assert_too_large(&mut owner, 1).await;
    owner
        .send(batch_message(2, 1, delete_table("authors")))
        .await;
    assert_eq!(owner.receive().await["revision"], 2);
}

// AC: RT-04.10
#[tokio::test]
async fn rt_04_10_a_presence_over_16_kib_closes_with_1009_and_a_smaller_one_does_not() {
    let live = LiveServer::start("presence").await;
    let presence_of = |length: usize| {
        let with_id = |id: &str| {
            json!({ "type": "presence", "cursor": null, "selection": [id],
                "code_selection": null, "code_revision": null, "view": null,
                "place": "canvas", "is_presenting": false, "following": null })
            .to_string()
        };
        with_id(&"a".repeat(length - with_id("").len()))
    };
    let mut owner = live.owner_joins(1).await;
    owner.send_text(&presence_of(MOST_PRESENCE_BYTES)).await;
    owner.assert_was_told_nothing(1).await;
    owner.send_text(&presence_of(MOST_PRESENCE_BYTES + 1)).await;
    assert_eq!(owner.receive_close_code().await, 1009);
}

#[tokio::test]
async fn a_message_longer_than_the_server_reads_closes_with_1009() {
    let live = LiveServer::start("endless").await;
    let mut stream = live.owner_joins(1).await.into_stream();
    stream
        .write_all(&ENDLESS_FRAME_START)
        .await
        .expect("the start is sent");
    let mut answer = [0; 4];
    stream
        .read_exact(&mut answer)
        .await
        .expect("the server answers");
    assert_eq!(answer, TOO_LARGE_CLOSE_FRAME);
}

#[tokio::test]
async fn one_person_opens_so_many_connections_to_a_diagram_and_no_more() {
    let live = LiveServer::start("connections").await;
    live.grant(Some("view")).await;
    let mut connections = Vec::new();
    for _ in 0..MOST_CONNECTIONS_TO_A_DIAGRAM {
        connections.push(live.connect(&live.server.member_token).await);
    }
    let refused = live.refused_status(&live.server.member_token).await;
    assert_eq!(refused, StatusCode::TOO_MANY_REQUESTS);
    // Which is nobody else's concern.
    live.owner_joins(1).await;
}

#[tokio::test]
async fn a_server_that_stops_answers_what_it_took_and_closes_with_1001() {
    let live = LiveServer::start("stops").await;
    live.grant(Some("view")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    for number in 1..=50 {
        owner
            .send(batch_message(
                number,
                1,
                rename_diagram(&format!("Name {number}")),
            ))
            .await;
    }
    assert_eq!(owner.receive().await["revision"], 2);
    live.service.stop_connections();

    let (told_revisions, close_code) = read_to_the_end(&mut owner).await;
    assert_eq!(close_code, Some(1001));
    let last_revision = told_revisions.last().copied().unwrap_or(2);
    assert_eq!(live.stored().await.0, last_revision, "each one is answered");
    assert_eq!(read_to_the_end(&mut member).await.1, Some(1001));

    // Both are gone, so there is nothing to wait for.
    live.service
        .connections_ended(Duration::from_secs(60))
        .await;
    let mut late = live.connect(&live.server.owner_token).await;
    assert_eq!(late.receive_close_code().await, 1001);
}
