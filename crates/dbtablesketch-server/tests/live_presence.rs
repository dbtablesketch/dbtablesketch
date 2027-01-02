//! Who is here (the server's half of RT-02.6 to RT-02.8), over real sockets: what each editor is told
//! of the others, how often, and that nothing of it stays. SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set.

mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::live::outgoing_queue::PRESENCE_INTERVAL;
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::{Value, json};
use tokio::io::AsyncReadExt;
use tokio_tungstenite::tungstenite::Message;

use common::avatar_steps::{set_photo, small_photo};
use common::live_client::{LiveClient, LiveServer, batch_message, rename_diagram};
use common::sharing_server::{LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, session_token};
use common::team_server::{MEMBER_USER_ID, grant_path, level_body};
use common::user_requests::sign_in;
use common::valid_password;

const MEMBER_NAME: &str = "Grace Hopper";
const VIEWER_NAME: &str = "Mary Shaw";
const VIEWER_EMAIL: &str = "mary@example.com";
const VIEWER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";
const GUEST_NAME: &str = "Edith Clarke";
const GUEST_EMAIL: &str = "edith@example.com";
const GUEST_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000004";
const TEAM_NAME: &str = "Cartographers";

/// How soon the others know that somebody closed the tab (RT-02.8).
const LONGEST_AFTER_CLOSING: Duration = Duration::from_secs(2);

/// A ping without content, as it is on the wire.
const PING_FRAME: [u8; 2] = [0x89, 0];

/// How many people move at the same time (RT-02.7).
const MOVING_PEOPLE: usize = 20;

/// The length of each batch that an editor does not read, and how many there are: fewer than may wait.
const LONG_TEXT_BYTES: usize = 1024 * 1024;
const LONG_BATCH_COUNT: i64 = 12;

/// How often somebody moves between two of them: more in all than messages may wait.
const MOVES_BETWEEN_BATCHES: i64 = 100;

/// Numbers and an id that nothing else has, to look for.
const TELLING_X: f64 = 48_151.625;
const TELLING_WIDTH: f64 = 62_342.375;
const TELLING_ID: &str = "a-selected-object-to-look-for";

/// The library in a team: its owner, a member who edits, one who views, and a guest who comments.
struct TeamLibrary {
    live: LiveServer,
    viewer_token: String,
    guest_token: String,
}

impl TeamLibrary {
    async fn start(test_name: &str) -> Self {
        let live = LiveServer::start(test_name).await;
        let body = json!({ "name": TEAM_NAME }).to_string();
        let team = live
            .send(
                Method::POST,
                "/api/teams",
                Some(&body),
                &live.server.owner_token,
            )
            .await;
        assert_eq!(team.status, StatusCode::CREATED);
        let team_id = team.json()["id"].as_str().expect("an id").to_owned();
        let viewer_token = add_person(&live, VIEWER_USER_ID, VIEWER_NAME, VIEWER_EMAIL).await;
        let guest_token = add_person(&live, GUEST_USER_ID, GUEST_NAME, GUEST_EMAIL).await;
        let database = &live.server.database;
        for user_id in [MEMBER_USER_ID, VIEWER_USER_ID] {
            database
                .execute(
                    "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'member')",
                    &[&team_id, user_id],
                )
                .await;
        }
        database
            .execute(
                "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
                &[&team_id, LIBRARY_ID],
            )
            .await;
        for (user_id, level) in [
            (MEMBER_USER_ID, "edit"),
            (VIEWER_USER_ID, "view"),
            (GUEST_USER_ID, "comment"),
        ] {
            database
                .execute(
                    "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
                    &[LIBRARY_ID, user_id, level],
                )
                .await;
        }
        Self {
            live,
            viewer_token,
            guest_token,
        }
    }

    /// The owner, the member, the viewer and the guest, who join in this order.
    async fn everybody_joins(&self) -> [Editor; 4] {
        let server = &self.live.server;
        [
            Editor::join(&self.live, &server.owner_token).await,
            Editor::join(&self.live, &server.member_token).await,
            Editor::join(&self.live, &self.viewer_token).await,
            Editor::join(&self.live, &self.guest_token).await,
        ]
    }
}

/// Stores a user with the tests' password and signs them in.
async fn add_person(live: &LiveServer, user_id: &str, name: &str, email: &str) -> String {
    let password_hash = live
        .server
        .password_hasher
        .hash(&valid_password())
        .expect("the fake hasher hashes");
    live.server
        .database
        .execute(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES (?, ?, ?, ?, 'member', '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
            &[user_id, name, email, &password_hash],
        )
        .await;
    let answer = sign_in(&live.server, email, &valid_password()).await;
    assert_eq!(answer.status, StatusCode::OK);
    session_token(&answer)
}

/// An editor that keeps what it is told of who is here.
struct Editor {
    client: LiveClient,
    connection_id: String,
    /// Who is here, in the order of joining, itself too.
    people: Vec<Value>,
    presence_count: u32,
    /// Every message it was told.
    heard: Vec<Value>,
}

impl Editor {
    async fn join(live: &LiveServer, session_token: &str) -> Self {
        let (client, joined) = live.join(session_token, 1).await;
        let people = joined["people"].as_array().expect("a list").clone();
        let connection_id = text_of(&joined["connection_id"]);
        let own_entry = people.last().expect("the person is there");
        assert_eq!(own_entry["connection_id"], joined["connection_id"]);
        Self {
            client,
            connection_id,
            people,
            presence_count: 0,
            heard: vec![joined],
        }
    }

    /// Takes in the next message, whatever it is.
    async fn hear(&mut self) {
        let message = self.client.receive_any().await;
        if message["type"] == "presence" {
            self.presence_count += 1;
            for left in message["left"].as_array().expect("a list") {
                let place = self.place_of(left).expect("who left was here");
                self.people.remove(place);
            }
            for person in message["people"].as_array().expect("a list") {
                let connection_id = &person["connection_id"];
                assert_ne!(*connection_id, self.connection_id, "its own is no news");
                match self.place_of(connection_id) {
                    Some(place) => self.people[place] = person.clone(),
                    None => self.people.push(person.clone()),
                }
            }
        }
        self.heard.push(message);
    }

    async fn hear_until(&mut self, is_reached: impl Fn(&[Value]) -> bool) {
        while !is_reached(&self.people) {
            self.hear().await;
        }
    }

    fn place_of(&self, connection_id: &Value) -> Option<usize> {
        self.people
            .iter()
            .position(|person| person["connection_id"] == *connection_id)
    }

    async fn move_to(&mut self, x: f64) {
        self.client.send(position_message(x)).await;
    }

    /// Checks that no two messages about the others were closer than they may be.
    fn assert_pace(&self, started_at: Instant) {
        let most = started_at.elapsed().as_millis() / PRESENCE_INTERVAL.as_millis() + 1;
        let count = u128::from(self.presence_count);
        assert!(count <= most, "{count} messages, at most {most}");
    }
}

fn text_of(value: &Value) -> String {
    value.as_str().expect("a text").to_owned()
}

/// Whom everybody in these tests follows. The server passes it on without looking for the person.
const FOLLOWED_ID: &str = "0193b8a0-0000-7000-8000-0000000000d9";

fn position_message(x: f64) -> Value {
    json!({ "type": "presence", "cursor": { "x": x, "y": 0.5 }, "selection": ["authors"],
        "code_selection": { "from": 3, "to": 9 }, "code_revision": 1,
        "view": { "x": 0.5, "y": 0.5, "width": 1280.5, "height": 720.5 },
        "place": "code", "is_presenting": true, "following": FOLLOWED_ID })
}

fn is_at(people: &[Value], connection_id: &str, x: f64) -> bool {
    people
        .iter()
        .any(|person| person["connection_id"] == connection_id && person["cursor"]["x"] == x)
}

fn names(people: &[Value]) -> Vec<String> {
    people
        .iter()
        .map(|person| text_of(&person["name"]))
        .collect()
}

// AC: RT-02.6
#[tokio::test]
async fn rt_02_6_everybody_is_told_names_photos_and_levels_and_never_an_email_or_a_team() {
    let library = TeamLibrary::start("presence-people").await;
    let photo_id = set_photo(
        &library.live.server,
        small_photo(1),
        &library.live.server.member_token,
    )
    .await;
    let mut editors = library.everybody_joins().await;
    for editor in &mut editors {
        editor.hear_until(|people| people.len() == 4).await;
        // In one order for all, whoever only watches among them.
        let told: Vec<Value> = editor
            .people
            .iter()
            .map(|person| {
                json!([
                    person["name"],
                    person["avatar_id"],
                    person["access"],
                    person["is_guest"]
                ])
            })
            .collect();
        let expected = json!([
            [OWNER_NAME, null, "admin", false],
            [MEMBER_NAME, photo_id, "edit", false],
            [VIEWER_NAME, null, "view", false],
            [GUEST_NAME, null, "comment", true],
        ]);
        assert_eq!(json!(told), expected);
    }

    let connection_ids = editors
        .each_ref()
        .map(|editor| editor.connection_id.clone());
    for (place, x) in [1.5, 2.5, 3.5, 4.5].into_iter().enumerate() {
        editors[place].move_to(x).await;
        for editor in &mut editors {
            if editor.connection_id == connection_ids[place] {
                continue;
            }
            editor
                .hear_until(|people| is_at(people, &connection_ids[place], x))
                .await;
            let mut position = editor.people[place].clone();
            let entry = position.as_object_mut().expect("an object");
            for field in [
                "connection_id",
                "user_id",
                "name",
                "avatar_id",
                "access",
                "is_guest",
            ] {
                assert!(entry.remove(field).is_some(), "{field}");
            }
            entry.insert("type".to_owned(), json!("presence"));
            assert_eq!(position, position_message(x), "exactly what was sent");
        }
    }

    let [owner, member, viewer, mut guest] = editors;
    let mut all_heard = vec![owner.heard, member.heard, viewer.heard];
    drop((owner.client, member.client, viewer.client));
    guest.hear_until(|people| people.len() == 1).await;
    assert_eq!(names(&guest.people), [GUEST_NAME]);
    all_heard.push(guest.heard);
    for heard in all_heard {
        let heard = json!(heard).to_string();
        let never_told = [
            OWNER_EMAIL,
            MEMBER_EMAIL,
            VIEWER_EMAIL,
            GUEST_EMAIL,
            TEAM_NAME,
        ];
        for (place, text) in never_told.into_iter().enumerate() {
            assert!(!heard.contains(text), "text {place} of the list was told");
        }
    }
}

// AC: RT-02.6
#[tokio::test]
async fn rt_02_6_a_new_level_is_told_and_who_lost_theirs_is_gone_at_once() {
    let library = TeamLibrary::start("presence-levels").await;
    let live = &library.live;
    let mut owner = Editor::join(live, &live.server.owner_token).await;
    // It reads nothing from here on, so it does not answer the close either.
    let member = Editor::join(live, &live.server.member_token).await;
    owner.hear_until(|people| people.len() == 2).await;
    let path = grant_path(&format!("users/{MEMBER_USER_ID}"));
    let owner_token = live.server.owner_token.as_str();
    let body = level_body("view");
    let changed = live
        .send(Method::PUT, &path, Some(&body), owner_token)
        .await;
    assert!(changed.status.is_success(), "{}", changed.status);
    owner
        .hear_until(|people| people[1]["access"] == "view")
        .await;

    let removed_at = Instant::now();
    let removed = live.send(Method::DELETE, &path, None, owner_token).await;
    assert!(removed.status.is_success(), "{}", removed.status);
    owner.hear_until(|people| people.len() == 1).await;
    assert!(removed_at.elapsed() < Duration::from_secs(10));
    drop(member);
}

// AC: RT-02.7
#[tokio::test]
async fn rt_02_7_a_slow_reader_gets_every_batch_and_the_newest_place() {
    let live = LiveServer::start("presence-slow").await;
    live.grant(Some("view")).await;
    let started_at = Instant::now();
    let mut slow = Editor::join(&live, &live.server.member_token).await;
    let mut owner = Editor::join(&live, &live.server.owner_token).await;
    let long_text = "a".repeat(LONG_TEXT_BYTES);
    for number in 1..=LONG_BATCH_COUNT {
        for step in 0..MOVES_BETWEEN_BATCHES {
            owner.move_to(step as f64).await;
        }
        let describe = json!([{ "op": "diagram.update", "set": { "description": long_text } }]);
        owner
            .client
            .send(batch_message(number, number, describe))
            .await;
        // Confirmed while the slow one has not read a single message.
        assert_eq!(owner.client.receive().await["revision"], number + 1);
    }
    owner.move_to(TELLING_X).await;
    let last_number = LONG_BATCH_COUNT + 1;
    owner
        .client
        .send(batch_message(
            last_number,
            last_number,
            rename_diagram("The last"),
        ))
        .await;
    assert_eq!(owner.client.receive().await["revision"], last_number + 1);

    slow.hear_until(|people| is_at(people, &owner.connection_id, TELLING_X))
        .await;
    let batches = |heard: &[Value]| -> Vec<i64> {
        heard
            .iter()
            .filter(|message| message["type"] == "batch")
            .map(|batch| batch["revision"].as_i64().expect("a revision"))
            .collect()
    };
    while batches(&slow.heard).len() < usize::try_from(last_number).expect("a small number") {
        slow.hear().await;
    }
    let expected: Vec<i64> = (2..=last_number + 1).collect();
    assert_eq!(batches(&slow.heard), expected);
    slow.assert_pace(started_at);
}

// AC: RT-02.7
#[tokio::test]
async fn rt_02_7_twenty_people_who_all_move_cost_each_at_most_20_messages_a_second() {
    let live = LiveServer::start("presence-twenty").await;
    live.grant(Some("view")).await;
    let tokens = [&live.server.owner_token, &live.server.member_token];
    let mut editors = Vec::new();
    for number in 0..MOVING_PEOPLE {
        editors.push(Editor::join(&live, tokens[number % tokens.len()]).await);
    }
    for editor in &mut editors {
        editor
            .hear_until(|people| people.len() == MOVING_PEOPLE)
            .await;
        editor.presence_count = 0;
    }

    let started_at = Instant::now();
    let last_step = 25;
    for step in 1..=last_step {
        for editor in &mut editors {
            editor.move_to(f64::from(step)).await;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    for editor in &mut editors {
        let own_id = editor.connection_id.clone();
        editor
            .hear_until(|people| {
                people.iter().all(|person| {
                    person["connection_id"] == own_id
                        || person["cursor"]["x"] == f64::from(last_step)
                })
            })
            .await;
        editor.assert_pace(started_at);
    }
}

// AC: RT-02.8
#[tokio::test]
async fn rt_02_8_a_closed_tab_is_gone_within_2_seconds_and_a_lost_network_within_60() {
    let live = LiveServer::start("presence-gone").await;
    live.grant(Some("view")).await;
    let mut owner = Editor::join(&live, &live.server.owner_token).await;
    let closed = Editor::join(&live, &live.server.member_token).await;
    owner.hear_until(|people| people.len() == 2).await;
    let closed_at = Instant::now();
    drop(closed);
    owner.hear_until(|people| people.len() == 1).await;
    assert!(closed_at.elapsed() < LONGEST_AFTER_CLOSING);

    // Its connection stays open and answers nothing.
    let lost = Editor::join(&live, &live.server.member_token).await;
    owner.hear_until(|people| people.len() == 2).await;
    let mut lost_connection = lost.client.into_stream();
    for seconds in [20, 40] {
        live.tend_at(seconds).await;
        let mut frame = [0; 2];
        lost_connection
            .read_exact(&mut frame)
            .await
            .expect("the connection is open");
        assert_eq!(frame, PING_FRAME, "after {seconds} seconds");
        let frame = owner.client.next_frame().await;
        assert!(matches!(frame, Some(Message::Ping(_))), "{frame:?}");
        // The answer goes out with the next message. By the reply, which only the owner gets, the
        // server has heard both, so the next round does not find the owner silent.
        let no_such_table =
            json!([{ "op": "table.update", "id": "nothing", "set": { "comment": "Old" } }]);
        let batch = batch_message(seconds, 1, no_such_table);
        owner.client.send(batch).await;
        let reply = owner.client.receive().await;
        assert_eq!(reply["type"], "refused", "{reply}");
    }
    live.tend_at(60).await;
    owner.hear_until(|people| people.len() == 1).await;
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

// AC: RT-02.6
#[tokio::test]
async fn rt_02_6_no_table_and_no_log_line_has_a_position() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary that sets one. The lines of the others are in it too, which have
    // nothing of what is looked for here.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let live = LiveServer::start("presence-stored").await;
    live.grant(Some("view")).await;
    let mut owner = Editor::join(&live, &live.server.owner_token).await;
    let mut member = Editor::join(&live, &live.server.member_token).await;
    let telling_position = json!({ "type": "presence",
        "cursor": { "x": TELLING_X, "y": 1.5 }, "selection": [TELLING_ID],
        "code_selection": null, "code_revision": null,
        "view": { "x": 0.5, "y": 0.5, "width": TELLING_WIDTH, "height": 1.5 },
        "place": "canvas", "is_presenting": false, "following": null });
    owner.client.send(telling_position.clone()).await;
    member
        .hear_until(|people| is_at(people, &owner.connection_id, TELLING_X))
        .await;
    // A change beside it, whose batch and document are stored.
    owner
        .client
        .send(batch_message(1, 1, rename_diagram("Beside a position")))
        .await;
    assert_eq!(owner.client.receive().await["revision"], 2);
    live.tend_at(20).await;
    // One that cannot be read is logged, without what it holds.
    let mut unreadable = telling_position;
    unreadable["code_revision"] = json!(1);
    owner.client.send(unreadable).await;
    assert_eq!(owner.client.receive_close_code().await, 1008);
    member.hear_until(|people| people.len() == 1).await;
    live.service.write_documents().await;
    let answer = live
        .send(
            Method::GET,
            "/api/diagrams",
            None,
            &live.server.member_token,
        )
        .await;
    assert_eq!(answer.status, StatusCode::OK);

    let tables = format!("{:?}", live.server.database.contents().await);
    assert!(tables.contains("Beside a position"));
    let captured = captured_logs
        .0
        .lock()
        .expect("the log buffer is not poisoned")
        .clone();
    let logs = String::from_utf8_lossy(&captured).into_owned();
    assert!(logs.contains(REQUEST_LOG_TARGET), "requests are captured");
    assert!(logs.contains("a live connection sent a message that cannot be read"));
    for telling in [
        TELLING_X.to_string(),
        TELLING_WIDTH.to_string(),
        TELLING_ID.to_owned(),
    ] {
        assert!(!tables.contains(&telling), "{telling} is stored");
        assert!(!logs.contains(&telling), "{telling} is logged");
    }
}
