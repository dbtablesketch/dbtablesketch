//! What people draw for each other while presenting (the server's half of RT-09), over real sockets:
//! who is told of it, when it goes, what one person may share, and that nothing of it stays. SQLite,
//! or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set.

mod common;

use std::collections::BTreeMap;
use std::io::{self, Write};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::live::outgoing_queue::PRESENCE_INTERVAL;
use dbtablesketch_server::features::live::shared_drawings::{
    MOST_DRAWING_MESSAGE_BYTES, MOST_DRAWING_MESSAGES_AT_ONCE, MOST_STROKES,
};
use dbtablesketch_server::logging::log_subscriber;
use serde_json::{Value, json};
use tokio_tungstenite::tungstenite::Message;

use common::live_client::{LiveClient, LiveServer, batch_message, join_message, rename_diagram};
use common::sharing_server::LIBRARY_ID;

/// How soon the drawings of somebody who stops are gone (RT-09.3).
const LONGEST_AFTER_STOPPING: Duration = Duration::from_secs(2);

/// The length of each batch that an editor does not read, and how many there are: fewer than may wait.
const LONG_TEXT_BYTES: usize = 1024 * 1024;
const LONG_BATCH_COUNT: i64 = 12;

/// How many messages are drawn between two batches.
const DRAWINGS_BETWEEN_BATCHES: usize = 10;

/// Numbers and texts that nothing else has, to look for.
const TELLING_X: f64 = 48_153.625;
const TELLING_WIDTH: f64 = 62_344.375;
const TELLING_TEXT: &str = "<img src=x onerror=alert(1)> a text to look for";
const TELLING_ID: &str = "a-drawn-stroke-to-look-for";

/// An editor that keeps what it is told of the others' drawings.
struct Presenter {
    client: LiveClient,
    connection_id: String,
    /// By connection, from the bottom to the top.
    strokes: BTreeMap<String, Vec<Value>>,
    lasers: BTreeMap<String, Value>,
    /// How many messages told of drawings.
    told_count: u32,
    /// Every other message, but for presence.
    others: Vec<Value>,
}

impl Presenter {
    /// Joins without presenting.
    async fn join(live: &LiveServer, session_token: &str) -> Self {
        let (client, joined) = live.join(session_token, 1).await;
        Self {
            client,
            connection_id: joined["connection_id"].as_str().expect("an id").to_owned(),
            strokes: BTreeMap::new(),
            lasers: BTreeMap::new(),
            told_count: 0,
            others: Vec::new(),
        }
    }

    /// Joins, presents and has had the first message.
    async fn present(live: &LiveServer, session_token: &str) -> Self {
        let mut presenter = Self::join(live, session_token).await;
        presenter.set_presenting(true).await;
        presenter
            .hear_until(|presenter| presenter.told_count > 0)
            .await;
        presenter
    }

    async fn set_presenting(&mut self, is_presenting: bool) {
        self.client.send(presence_message(is_presenting)).await;
    }

    async fn draw(&mut self, steps: Value) {
        self.client
            .send(json!({ "type": "drawing", "at": 250, "steps": steps }))
            .await;
    }

    /// Takes in the next message, whatever it is.
    async fn hear(&mut self) {
        let message = self.client.receive_any().await;
        match message["type"].as_str() {
            Some("presence") => {}
            Some("drawings") => self.take_in(&message),
            _ => self.others.push(message),
        }
    }

    async fn hear_until(&mut self, is_reached: impl Fn(&Self) -> bool) {
        while !is_reached(self) {
            self.hear().await;
        }
    }

    fn take_in(&mut self, message: &Value) {
        assert_eq!(message["is_first"], self.told_count == 0, "{message}");
        self.told_count += 1;
        for left in list_of(&message["left"]) {
            let left = left.as_str().expect("an id");
            assert!(self.strokes.remove(left).is_some(), "who left shared");
            self.lasers.remove(left);
        }
        for person in list_of(&message["people"]) {
            let connection_id = person["connection_id"].as_str().expect("an id").to_owned();
            assert_ne!(connection_id, self.connection_id, "its own is no news");
            let strokes = self.strokes.entry(connection_id.clone()).or_default();
            for step in list_of(&person["steps"]) {
                if step["kind"] == "laser" {
                    self.lasers
                        .insert(connection_id.clone(), step["laser"].clone());
                } else {
                    take_step(strokes, step);
                }
            }
        }
    }

    fn stroke_ids_of(&self, connection_id: &str) -> Option<Vec<&str>> {
        let strokes = self.strokes.get(connection_id)?;
        let ids = strokes.iter().map(|stroke| stroke["id"].as_str());
        Some(ids.map(|id| id.expect("an id")).collect())
    }

    fn has_laser_at(&self, connection_id: &str, x: f64) -> bool {
        self.lasers
            .get(connection_id)
            .is_some_and(|laser| laser["x"] == x)
    }

    /// Joins again and checks that nothing was drawn for it until then.
    async fn assert_was_told_of_no_drawing(&mut self) {
        let told_before = self.told_count;
        self.client.send(join_message(1)).await;
        self.hear_until(|presenter| {
            let last = presenter.others.last();
            last.is_some_and(|message| message["type"] == "joined")
        })
        .await;
        assert_eq!(self.told_count, told_before);
    }
}

/// Does one step to an editor's copy, as an editor does.
fn take_step(strokes: &mut Vec<Value>, step: &Value) {
    let place_of = |strokes: &[Value], id: &Value| {
        let place = strokes.iter().position(|stroke| stroke["id"] == *id);
        place.expect("a step is about a stroke the editor has")
    };
    match step["kind"].as_str().expect("a kind") {
        "put_stroke" => {
            let stroke = &step["stroke"];
            strokes.retain(|other| other["id"] != stroke["id"]);
            let place = match &step["before"] {
                Value::Null => strokes.len(),
                before => place_of(strokes, before),
            };
            strokes.insert(place, stroke.clone());
        }
        "add_points" => {
            let place = place_of(strokes, &step["id"]);
            let points = strokes[place]["points"].as_array_mut().expect("a list");
            points.extend_from_slice(list_of(&step["points"]));
        }
        "move_stroke" => {
            let place = place_of(strokes, &step["id"]);
            for point in strokes[place]["points"].as_array_mut().expect("a list") {
                for axis in ["x", "y"] {
                    let moved = number_of(&point[axis]) + number_of(&step[axis]);
                    point[axis] = json!(moved);
                }
            }
        }
        "remove_strokes" => {
            for id in list_of(&step["ids"]) {
                strokes.remove(place_of(strokes, id));
            }
        }
        kind => panic!("no step the server tells: {kind}"),
    }
}

fn list_of(value: &Value) -> &[Value] {
    value.as_array().expect("a list")
}

fn number_of(value: &Value) -> f64 {
    value.as_f64().expect("a number")
}

fn presence_message(is_presenting: bool) -> Value {
    json!({ "type": "presence", "cursor": null, "selection": [], "code_selection": null,
        "code_revision": null, "view": null, "place": "canvas", "is_presenting": is_presenting,
        "following": null })
}

fn start_sharing() -> Value {
    json!({ "kind": "sharing", "is_on": true })
}

fn stop_sharing() -> Value {
    json!({ "kind": "sharing", "is_on": false })
}

fn pen(id: &str) -> Value {
    json!({ "id": id, "tool": "pen", "color": "red", "width": 4.5,
        "points": [{ "x": 1.5, "y": 2.5 }] })
}

fn put(stroke: Value) -> Value {
    json!({ "kind": "put_stroke", "stroke": stroke, "before": null })
}

fn laser_at(x: f64) -> Value {
    json!({ "kind": "laser", "laser": { "x": x, "y": 0.5, "color": "ink", "size": "thick",
        "at": 240 } })
}

// AC: RT-09.2
#[tokio::test]
async fn rt_09_2_whoever_presents_is_told_what_is_drawn_and_nobody_else() {
    let live = LiveServer::start("drawings-told").await;
    // Everybody with a level can share, also who only views.
    live.grant(Some("view")).await;
    let mut sharer = Presenter::present(&live, &live.server.member_token).await;
    let mut onlooker = Presenter::present(&live, &live.server.owner_token).await;
    let mut editing = Presenter::join(&live, &live.server.owner_token).await;
    let sharer_id = sharer.connection_id.clone();

    let text = json!({ "id": "b", "tool": "text", "color": "ink", "width": 24.5,
        "points": [{ "x": 0.5, "y": 0.5 }], "text": TELLING_TEXT });
    sharer
        .draw(json!([start_sharing(), put(pen("a")), put(text.clone())]))
        .await;
    onlooker
        .hear_until(|onlooker| onlooker.stroke_ids_of(&sharer_id).as_deref() == Some(&["a", "b"]))
        .await;
    assert_eq!(onlooker.strokes[&sharer_id], [pen("a"), text.clone()]);

    // On while it is drawn, moved, and erased; and an undo brings one back under another.
    sharer
        .draw(json!([
            { "kind": "add_points", "id": "a", "points": [{ "x": 3.5, "y": 4.5 }] },
            { "kind": "move_stroke", "id": "a", "x": 1.5, "y": -1.5 },
            laser_at(7.5),
        ]))
        .await;
    onlooker
        .hear_until(|onlooker| onlooker.has_laser_at(&sharer_id, 7.5))
        .await;
    let moved = json!([{ "x": 3.0, "y": 1.0 }, { "x": 5.0, "y": 3.0 }]);
    assert_eq!(onlooker.strokes[&sharer_id][0]["points"], moved);
    sharer
        .draw(json!([{ "kind": "remove_strokes", "ids": ["a"] }]))
        .await;
    onlooker
        .hear_until(|onlooker| onlooker.stroke_ids_of(&sharer_id).as_deref() == Some(&["b"]))
        .await;
    sharer
        .draw(json!([{ "kind": "put_stroke", "stroke": pen("a"), "before": "b" }]))
        .await;
    onlooker
        .hear_until(|onlooker| onlooker.stroke_ids_of(&sharer_id).as_deref() == Some(&["a", "b"]))
        .await;

    editing.assert_was_told_of_no_drawing().await;
    sharer.assert_was_told_of_no_drawing().await;
}

// AC: RT-09.2
#[tokio::test]
async fn rt_09_2_a_slow_reader_gets_every_batch_and_the_newest_drawing() {
    let live = LiveServer::start("drawings-slow").await;
    live.grant(Some("view")).await;
    let started_at = Instant::now();
    let mut slow = Presenter::present(&live, &live.server.member_token).await;
    let mut owner = Presenter::present(&live, &live.server.owner_token).await;
    owner.draw(json!([start_sharing(), put(pen("a"))])).await;
    let long_text = "a".repeat(LONG_TEXT_BYTES);
    let mut point_count = 1;
    for number in 1..=LONG_BATCH_COUNT {
        for _ in 0..DRAWINGS_BETWEEN_BATCHES {
            point_count += 1;
            let point = json!({ "x": point_count, "y": 0.5 });
            owner
                .draw(json!([{ "kind": "add_points", "id": "a", "points": [point] }]))
                .await;
        }
        let describe = json!([{ "op": "diagram.update", "set": { "description": long_text } }]);
        owner
            .client
            .send(batch_message(number, number, describe))
            .await;
        // Confirmed while the slow one has not read a single message.
        assert_eq!(owner.client.receive().await["revision"], number + 1);
    }
    owner.draw(json!([laser_at(TELLING_X)])).await;

    let batch_count = usize::try_from(LONG_BATCH_COUNT).expect("a small number");
    slow.hear_until(|slow| {
        slow.has_laser_at(&owner.connection_id, TELLING_X) && slow.others.len() >= batch_count
    })
    .await;
    let revisions: Vec<i64> = slow
        .others
        .iter()
        .map(|batch| batch["revision"].as_i64().expect("a revision"))
        .collect();
    let expected: Vec<i64> = (2..=LONG_BATCH_COUNT + 1).collect();
    assert_eq!(revisions, expected);
    let points = list_of(&slow.strokes[&owner.connection_id][0]["points"]);
    assert_eq!(points.len(), point_count, "each point once");
    let most = started_at.elapsed().as_millis() / PRESENCE_INTERVAL.as_millis() + 1;
    assert!(u128::from(slow.told_count) <= most, "at most {most}");
}

// AC: RT-09.3
#[tokio::test]
async fn rt_09_3_whoever_presents_later_sees_all_and_it_goes_with_the_sharer() {
    let live = LiveServer::start("drawings-late").await;
    live.grant(Some("comment")).await;
    let mut sharer = Presenter::present(&live, &live.server.member_token).await;
    let sharer_id = sharer.connection_id.clone();
    let share = json!([start_sharing(), put(pen("a")), put(pen("b"))]);
    sharer.draw(share.clone()).await;
    // Which it hears after the drawing was taken.
    sharer.assert_was_told_of_no_drawing().await;
    // Joining again shares nothing, as a new connection does.
    sharer.told_count = 0;
    sharer.set_presenting(true).await;
    sharer.draw(share.clone()).await;
    let mut late = Presenter::present(&live, &live.server.owner_token).await;
    let has_both =
        |late: &Presenter| late.stroke_ids_of(&sharer_id).as_deref() == Some(&["a", "b"]);
    let has_none = |late: &Presenter| late.strokes.is_empty();
    late.hear_until(has_both).await;

    for stops_presenting in [false, true] {
        let stopped_at = Instant::now();
        if stops_presenting {
            sharer.set_presenting(false).await;
        } else {
            sharer.draw(json!([stop_sharing()])).await;
        }
        late.hear_until(has_none).await;
        assert!(stopped_at.elapsed() < LONGEST_AFTER_STOPPING);
        sharer.set_presenting(true).await;
        sharer.draw(share.clone()).await;
        late.hear_until(has_both).await;
    }

    let closed_at = Instant::now();
    drop(sharer);
    late.hear_until(has_none).await;
    assert!(closed_at.elapsed() < LONGEST_AFTER_STOPPING);
}

// AC: RT-09.3
#[tokio::test]
async fn rt_09_3_the_drawings_of_a_lost_network_go_within_60_seconds() {
    let live = LiveServer::start("drawings-lost").await;
    live.grant(Some("view")).await;
    let mut onlooker = Presenter::present(&live, &live.server.owner_token).await;
    let mut lost = Presenter::present(&live, &live.server.member_token).await;
    lost.draw(json!([start_sharing(), put(pen("a"))])).await;
    onlooker
        .hear_until(|onlooker| !onlooker.strokes.is_empty())
        .await;
    // Its connection stays open and answers nothing.
    let _lost_connection = lost.client.into_stream();
    for seconds in [20, 40] {
        live.tend_at(seconds).await;
        while !matches!(onlooker.client.next_frame().await, Some(Message::Ping(_))) {}
        // The answer goes out with the next message. By the reply the server has heard both, so the
        // next round does not find the onlooker silent.
        let no_such_table =
            json!([{ "op": "table.update", "id": "nothing", "set": { "comment": "Old" } }]);
        onlooker
            .client
            .send(batch_message(seconds, 1, no_such_table))
            .await;
        assert_eq!(onlooker.client.receive().await["type"], "refused");
    }
    live.tend_at(60).await;
    onlooker
        .hear_until(|onlooker| onlooker.strokes.is_empty())
        .await;
}

// AC: RT-09.7
#[tokio::test]
async fn rt_09_7_too_much_is_refused_and_the_connection_stays() {
    let live = LiveServer::start("drawings-bounds").await;
    live.grant(Some("view")).await;
    let mut sharer = Presenter::present(&live, &live.server.member_token).await;
    let mut onlooker = Presenter::present(&live, &live.server.owner_token).await;
    sharer.draw(json!([start_sharing()])).await;
    let ids: Vec<String> = (0..=MOST_STROKES)
        .map(|number| number.to_string())
        .collect();
    for some_ids in ids.chunks(100) {
        let steps: Vec<Value> = some_ids.iter().map(|id| put(pen(id))).collect();
        sharer.draw(json!(steps)).await;
    }
    sharer.hear_until(|sharer| !sharer.others.is_empty()).await;
    let last_id = MOST_STROKES.to_string();
    let too_many = json!({ "type": "drawing_refused", "code": "too_many_strokes",
        "stroke_ids": [last_id] });
    assert_eq!(sharer.others, [too_many]);

    // Too long as a message, of which nothing is taken.
    let long_id_list = vec!["0"; MOST_DRAWING_MESSAGE_BYTES / 4];
    sharer
        .draw(json!([{ "kind": "remove_strokes", "ids": long_id_list }]))
        .await;
    sharer.hear_until(|sharer| sharer.others.len() == 2).await;
    let too_long = json!({ "type": "drawing_refused", "code": "message_too_long",
        "stroke_ids": [] });
    assert_eq!(sharer.others[1], too_long);

    // Too many at once, which is said once for all that follow each other.
    for _ in 0..MOST_DRAWING_MESSAGES_AT_ONCE * 3 {
        sharer.draw(json!([laser_at(1.5)])).await;
    }
    sharer.hear_until(|sharer| sharer.others.len() == 3).await;
    let too_fast = json!({ "type": "drawing_refused", "code": "too_many_messages",
        "stroke_ids": [] });
    assert_eq!(sharer.others[2], too_fast);

    // The connection is as it was, and so is what was shared.
    sharer
        .client
        .send(batch_message(1, 1, rename_diagram("Not allowed")))
        .await;
    sharer
        .hear_until(|sharer| sharer.others.iter().any(|other| other["type"] == "refused"))
        .await;
    let sharer_id = sharer.connection_id.clone();
    let shared_ids: Vec<&str> = ids[..MOST_STROKES].iter().map(String::as_str).collect();
    onlooker
        .hear_until(|onlooker| onlooker.stroke_ids_of(&sharer_id).as_ref() == Some(&shared_ids))
        .await;
}

// AC: RT-09.7
#[tokio::test]
async fn rt_09_7_sharing_ends_at_once_with_the_level() {
    let live = LiveServer::start("drawings-level").await;
    live.grant(Some("view")).await;
    let mut sharer = Presenter::present(&live, &live.server.member_token).await;
    let mut onlooker = Presenter::present(&live, &live.server.owner_token).await;
    sharer.draw(json!([start_sharing(), put(pen("a"))])).await;
    onlooker
        .hear_until(|onlooker| !onlooker.strokes.is_empty())
        .await;
    let removed_at = Instant::now();
    live.change_level(None).await;
    onlooker
        .hear_until(|onlooker| onlooker.strokes.is_empty())
        .await;
    assert!(removed_at.elapsed() < Duration::from_secs(10));
    assert_eq!(sharer.client.receive_close_code().await, 4404);
}

/// Every log line written while the tests run, from any thread.
#[derive(Clone, Default)]
struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let mut captured = self.0.lock().expect("the log buffer is not poisoned");
        captured.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

// AC: RT-09.6
#[tokio::test]
async fn rt_09_6_drawing_leaves_the_tables_the_log_and_the_diagram_as_they_were() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary that sets one. The lines of the others are in it too, so what is
    // looked for has numbers and ids of its own.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let live = LiveServer::start("drawings-stored").await;
    live.grant(Some("view")).await;
    let mut sharer = Presenter::present(&live, &live.server.owner_token).await;
    let mut onlooker = Presenter::present(&live, &live.server.member_token).await;
    live.service.write_documents().await;
    let updated_at = || {
        live.server.database.text(
            "SELECT updated_at FROM diagrams WHERE id = ?",
            &[LIBRARY_ID],
        )
    };
    let stored_before = live.stored().await;
    let updated_before = updated_at().await;
    let tables_before = format!("{:?}", live.server.database.contents().await);

    // Later, so that a write would show in the time.
    live.tend_at(5).await;
    let telling_stroke = json!({ "id": TELLING_ID, "tool": "text", "color": "red",
        "width": TELLING_WIDTH, "points": [{ "x": TELLING_X, "y": 0.5 }], "text": TELLING_TEXT });
    sharer
        .draw(json!([
            start_sharing(),
            put(telling_stroke.clone()),
            laser_at(TELLING_X)
        ]))
        .await;
    let sharer_id = sharer.connection_id.clone();
    onlooker
        .hear_until(|onlooker| onlooker.has_laser_at(&sharer_id, TELLING_X))
        .await;
    // A text is passed on as it is, whatever it holds.
    assert_eq!(
        onlooker.strokes[&sharer_id],
        std::slice::from_ref(&telling_stroke)
    );
    live.tend_at(10).await;
    live.service.write_documents().await;
    assert_eq!(live.stored().await, stored_before);
    assert_eq!(updated_at().await, updated_before);
    let tables = format!("{:?}", live.server.database.contents().await);
    assert_eq!(tables, tables_before);

    // One that cannot be read is logged, without what it holds, and its drawings go.
    let mut unreadable = telling_stroke;
    unreadable["tool"] = json!("pen");
    sharer.draw(json!([put(unreadable)])).await;
    onlooker
        .hear_until(|onlooker| onlooker.strokes.is_empty())
        .await;
    assert_eq!(sharer.client.receive_close_code().await, 1008);
    assert!(onlooker.others.is_empty(), "nothing else was told");

    let tables = format!("{:?}", live.server.database.contents().await);
    let captured = captured_logs
        .0
        .lock()
        .expect("the log buffer is not poisoned")
        .clone();
    let logs = String::from_utf8_lossy(&captured).into_owned();
    assert!(logs.contains("a live connection sent a message that cannot be read"));
    for telling in [
        TELLING_X.to_string(),
        TELLING_WIDTH.to_string(),
        "a text to look for".to_owned(),
        TELLING_ID.to_owned(),
    ] {
        assert!(!tables.contains(&telling), "{telling} is stored");
        assert!(!logs.contains(&telling), "{telling} is logged");
    }
}
