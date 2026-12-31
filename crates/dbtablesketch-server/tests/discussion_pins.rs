//! Canvas threads: discussions with a place on the canvas (DS-11.3, DS-12.6, DS-13.2, DS-13.3, DS-13.6),
//! over the real router, live connections and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use serde_json::{Value, json};

use common::discussion_steps::{
    discussion_count, discussions_path, has_answered, has_started, insert_threads,
    inserted_thread_id, numbered_id, owner_user_id, read_discussions, start_discussing,
    start_pinned,
};
use common::live_client::{LiveClient, LiveServer, batch_message};
use common::old_test_database;
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_NAME, SharingServer, diagram_path,
};

/// A migration from before canvas threads, `0027_proposals.sql`.
const MIGRATION_BEFORE_CANVAS_THREADS: i64 = 27;

/// At 600, 300 and 240 wide, with two columns: 86 high.
const TABLE_ID: &str = "events";
/// Around the table `shelves`, which is at 300, 300: from 280, 250.
const GROUP_ID: &str = "money";
const NOTE_ID: &str = "reminder";

fn whole_diagram() -> Value {
    json!({ "kind": "diagram" })
}

fn table_anchor() -> Value {
    json!({ "kind": "table", "id": TABLE_ID })
}

fn group_anchor() -> Value {
    json!({ "kind": "group", "id": GROUP_ID })
}

fn note_anchor() -> Value {
    json!({ "kind": "note", "id": NOTE_ID })
}

fn place(x: f64, y: f64) -> Value {
    json!({ "x": x, "y": y })
}

/// The library with a group around one table and a note. The group's stored box is an old one.
fn library_with_objects() -> Value {
    let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    let schema = &mut library["schema"];
    for table in schema["tables"].as_array_mut().expect("tables") {
        if table["id"] == "shelves" {
            table["group_id"] = json!(GROUP_ID);
        }
    }
    schema["groups"] =
        json!([{ "id": GROUP_ID, "name": "Money", "color": "#2563eb", "comment": "" }]);
    schema["notes"] = json!([{ "id": NOTE_ID, "name": null, "content": "Ask about fees",
        "color": "yellow", "font_size": "m", "group_id": null }]);
    let layout = &mut library["layout"];
    layout["groups"][GROUP_ID] =
        json!({ "x": 20, "y": 800, "width": 280, "height": 234, "collapsed": false });
    layout["notes"][NOTE_ID] = json!({ "x": 640, "y": 800, "width": 300, "height": 120 });
    library
}

/// The library without the table, the group with its table, and the note.
fn library_without_objects() -> Value {
    let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    for id in [TABLE_ID, "shelves"] {
        let tables = library["schema"]["tables"].as_array_mut().expect("tables");
        tables.retain(|table| table["id"] != id);
        let places = library["layout"]["tables"].as_object_mut();
        places.expect("the places").remove(id);
    }
    library
}

/// A server with the group and the note, whose member may comment.
async fn start_with_objects(test_name: &str, level: AccessLevel) -> SharingServer {
    let server = start_discussing(&format!("pins-{test_name}"), level).await;
    server.save(1, &library_with_objects().to_string()).await;
    server
}

/// Starts a canvas thread of the owner's, its message with the id 0x100 further.
async fn owner_pins(server: &SharingServer, number: u64, anchor: &Value, pin: &Value) -> String {
    let thread_id = numbered_id(number);
    let message_id = numbered_id(number + 0x100);
    let owner_token = &server.owner_token;
    let started = start_pinned(server, owner_token, &thread_id, &message_id, anchor, pin).await;
    assert_eq!(started.status, StatusCode::CREATED);
    thread_id
}

/// Attaches a thread as the member, with this pin or without one.
async fn attach(
    server: &SharingServer,
    thread_id: &str,
    anchor: &Value,
    pin: Option<&Value>,
) -> Answer {
    let path = format!("{}/{thread_id}/anchor", discussions_path(LIBRARY_ID));
    let mut body = json!({ "anchor": anchor });
    if let Some(pin) = pin {
        body["pin"] = pin.clone();
    }
    server
        .send(
            Method::PUT,
            &path,
            Some(&body.to_string()),
            Some(&server.member_token),
        )
        .await
}

fn assert_pin_refused(answer: &Answer, code: &str, case: &str) {
    assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{case}");
    assert_eq!(answer.error_code(), "invalid_fields", "{case}");
    assert!(
        answer.json().to_string().contains(code),
        "{case}: {}",
        answer.json()
    );
}

fn ids_in(list: &Value) -> Vec<&str> {
    let threads = list.as_array().expect("a list");
    threads
        .iter()
        .map(|thread| thread["id"].as_str().expect("an id"))
        .collect()
}

// AC: DS-11.3
#[tokio::test]
async fn ds_11_3_every_answer_with_a_thread_has_its_pin() {
    let server = start_with_objects("answers", AccessLevel::Comment).await;
    let owner_token = &server.owner_token;
    let pins = [
        (0x10, table_anchor(), place(50.5, 20.5)),
        (0x20, group_anchor(), place(-3.25, 0.5)),
        (0x30, whole_diagram(), place(10_000_000.0, -80.5)),
    ];
    for (number, anchor, pin) in &pins {
        let thread_id = owner_pins(&server, *number, anchor, pin).await;
        let case = &anchor["kind"];
        let thread = read_discussions(&server, owner_token, &format!("/{thread_id}")).await;
        assert_eq!(thread["pin"], *pin, "{case}");
        assert_eq!(thread["anchor"], *anchor, "{case}");
        assert_eq!(thread["last_spot"], Value::Null, "{case}");

        // Sent again it is the same thread, wherever the second request puts the pin.
        let message_id = numbered_id(number + 0x100);
        let elsewhere = place(1.5, 1.5);
        let sent_again = start_pinned(
            &server,
            owner_token,
            &thread_id,
            &message_id,
            anchor,
            &elsewhere,
        )
        .await;
        assert_eq!(sent_again.status, StatusCode::CREATED, "{case}");
        assert_eq!(sent_again.json()["pin"], *pin, "{case}");

        let status_path = format!("{}/{thread_id}/status", discussions_path(LIBRARY_ID));
        for status in ["resolved", "open"] {
            let body = json!({ "status": status }).to_string();
            let changed = server
                .send(Method::PUT, &status_path, Some(&body), Some(owner_token))
                .await;
            assert_eq!(changed.json()["pin"], *pin, "{case} {status}");
        }
    }
    let list = read_discussions(&server, owner_token, "?kind=canvas_thread").await;
    let listed_pins: Vec<_> = list["threads"]
        .as_array()
        .expect("a list")
        .iter()
        .map(|thread| thread["pin"].clone())
        .rev()
        .collect();
    let expected_pins: Vec<_> = pins.iter().map(|(_, _, pin)| pin.clone()).collect();
    assert_eq!(listed_pins, expected_pins);

    let discussion_id = numbered_id(0x40);
    has_started(
        &server,
        owner_token,
        &discussion_id,
        &numbered_id(0x140),
        "Why?",
    )
    .await;
    let discussion = read_discussions(&server, owner_token, &format!("/{discussion_id}")).await;
    assert_eq!(discussion.get("pin"), Some(&Value::Null));
}

// AC: DS-11.3
#[tokio::test]
async fn ds_11_3_a_pin_that_is_no_place_on_the_canvas_stores_nothing() {
    let server = start_with_objects("refused", AccessLevel::Comment).await;
    let owner_token = &server.owner_token;
    let contents_before = server.database.contents().await;
    let (thread_id, message_id) = (numbered_id(0x10), numbered_id(0x110));
    for (pin, code) in [
        (json!(7), "pin_invalid"),
        (json!({ "x": 1 }), "pin_invalid"),
        (json!({ "x": "1", "y": 2 }), "pin_invalid"),
        (json!({ "x": null, "y": 2 }), "pin_invalid"),
        (place(10_000_001.0, 2.0), "pin_invalid"),
        (place(1.0, -10_000_001.0), "pin_invalid"),
    ] {
        let refused = start_pinned(
            &server,
            owner_token,
            &thread_id,
            &message_id,
            &whole_diagram(),
            &pin,
        )
        .await;
        assert_pin_refused(&refused, code, &pin.to_string());
    }
    // No value can hold this number, so the body is written by hand.
    let body = json!({ "thread_id": thread_id, "message_id": message_id,
        "anchor": whole_diagram(), "text": "Why?", "pin": "here" })
    .to_string()
    .replace(r#""here""#, r#"{ "x": 1e999, "y": 2 }"#);
    let path = discussions_path(LIBRARY_ID);
    let refused = server
        .send(Method::POST, &path, Some(&body), Some(owner_token))
        .await;
    assert_pin_refused(&refused, "pin_invalid", "a number without an end");
    let on_note = start_pinned(
        &server,
        owner_token,
        &thread_id,
        &message_id,
        &note_anchor(),
        &place(1.5, 2.5),
    )
    .await;
    assert_pin_refused(&on_note, "pin_on_note", "a note");
    assert!(server.database.contents().await == contents_before);
}

// AC: DS-11.3
#[tokio::test]
async fn ds_11_3_discussions_from_before_the_upgrade_have_no_pin_and_stay() {
    let old_database = old_test_database("pins-upgrade", MIGRATION_BEFORE_CANVAS_THREADS).await;
    for sql in [
        "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
         VALUES ('shibbir', 'Shibbir', 'shibbir@example.com', 'hash', 'member', \
         '2026-12-01T09:30:00Z', '2026-12-01T09:30:00Z')",
        "INSERT INTO diagrams (id, owner_user_id, creator_user_id, revision, name, description, \
         dialect, table_count, created_at, updated_at, discussion_count) \
         VALUES ('shop', 'shibbir', 'shibbir', 1, 'Shop', '', 'postgresql', 0, \
         '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z', 2)",
        "INSERT INTO discussion_threads (id, diagram_id, anchor_kind, anchor_id, \
         last_anchor_name, started_by, created_at, last_message_number, newest_stored_at_count) \
         VALUES ('on-table', 'shop', 'table', 'orders', 'orders', 'shibbir', \
         '2026-12-01T12:00:00Z', 1, 1), \
         ('on-note', 'shop', 'note', 'fees', NULL, 'shibbir', '2026-12-01T12:00:00Z', 1, 2)",
        "INSERT INTO diagram_discussion_reads (diagram_id, user_id, read_before) \
         VALUES ('shop', 'shibbir', 1)",
    ] {
        old_database.execute(sql, &[]).await;
    }
    let kept_threads_sql = "SELECT id, anchor_kind, COALESCE(anchor_id, 'none'), \
        COALESCE(last_anchor_name, 'none'), CAST(newest_stored_at_count AS TEXT) \
        FROM discussion_threads ORDER BY id";
    let threads_before = old_database.text_rows(kept_threads_sql, &[]).await;
    assert_eq!(threads_before.len(), 2);

    let database = old_database.upgrade().await;

    assert_eq!(
        database.text_rows(kept_threads_sql, &[]).await,
        threads_before
    );
    let placed_count = database
        .count(
            "SELECT COUNT(*) FROM discussion_threads WHERE pin_x IS NOT NULL \
             OR pin_y IS NOT NULL OR last_spot_x IS NOT NULL OR last_spot_y IS NOT NULL",
            &[],
        )
        .await;
    assert_eq!(placed_count, 0);
    let marks = database
        .text_rows(
            "SELECT CAST(read_before AS TEXT), CAST(canvas_threads_read_before AS TEXT) \
             FROM diagram_discussion_reads",
            &[],
        )
        .await;
    assert_eq!(marks, [["1", "1"]]);
    // A pin has both numbers, and none is on a note.
    for refused_sql in [
        "UPDATE discussion_threads SET pin_x = 1 WHERE id = 'on-table'",
        "UPDATE discussion_threads SET pin_x = 1, pin_y = 2 WHERE id = 'on-note'",
        "UPDATE discussion_threads SET last_spot_x = 1, last_spot_y = 2 WHERE id = 'on-table'",
    ] {
        assert!(database.refuses(refused_sql).await, "{refused_sql}");
    }
}

// AC: DS-12.6, DS-13.6
#[tokio::test]
async fn ds_12_6_canvas_threads_and_discussions_are_counted_listed_and_read_apart() {
    let server = start_with_objects("apart", AccessLevel::Comment).await;
    let (owner_token, member_token) = (&server.owner_token, &server.member_token);
    let pin = place(50.5, 20.5);
    let first_id = owner_pins(&server, 0x10, &table_anchor(), &pin).await;
    let second_id = owner_pins(&server, 0x11, &whole_diagram(), &place(5.5, 6.5)).await;
    let discussion_id = numbered_id(0x20);
    has_started(
        &server,
        owner_token,
        &discussion_id,
        &numbered_id(0x120),
        "Why?",
    )
    .await;

    let summary = read_discussions(&server, member_token, "/summary").await;
    assert_eq!(
        summary["anchors"],
        json!([{ "anchor": whole_diagram(), "open_count": 1, "unread_count": 1 }]),
        "the badges count discussions alone"
    );
    assert_eq!(summary["unread_count"], 1);
    assert_eq!(summary["unread_canvas_thread_count"], 2);
    assert_eq!(
        summary["canvas_threads"][0],
        json!({
            "id": first_id,
            "anchor": table_anchor(),
            "last_anchor_name": null,
            "pin": pin,
            "last_spot": null,
            "status": "open",
            "started_by": {
                "id": owner_user_id(&server).await,
                "name": OWNER_NAME,
                "avatar_id": null,
            },
            "answer_count": 0,
            "is_unread": true,
        })
    );
    assert_eq!(ids_in(&summary["canvas_threads"]), [&first_id, &second_id]);

    for (query, expected_ids) in [
        ("", vec![&discussion_id]),
        ("?kind=discussion", vec![&discussion_id]),
        ("?kind=canvas_thread", vec![&second_id, &first_id]),
        (
            "?kind=canvas_thread&anchor_kind=table&anchor_id=events",
            vec![&first_id],
        ),
        ("?anchor_kind=table&anchor_id=events", vec![]),
        ("?kind=canvas_thread&status=resolved", vec![]),
    ] {
        let list = read_discussions(&server, member_token, query).await;
        assert_eq!(ids_in(&list["threads"]), expected_ids, "{query}");
    }

    let read_path = format!("{}/read", discussions_path(LIBRARY_ID));
    let mark_all_read = async |body: Value| {
        server
            .send(
                Method::PUT,
                &read_path,
                Some(&body.to_string()),
                Some(member_token),
            )
            .await
    };
    let unread_counts = async || {
        let summary = read_discussions(&server, member_token, "/summary").await;
        (
            summary["unread_count"].as_i64().expect("a number"),
            summary["unread_canvas_thread_count"]
                .as_i64()
                .expect("a number"),
        )
    };
    let seen_count = &summary["discussion_count"];
    let unknown = mark_all_read(json!({ "discussion_count": seen_count, "kind": "pin" })).await;
    assert_pin_refused(&unknown, "kind_unknown", "an unknown kind");
    let marked =
        mark_all_read(json!({ "discussion_count": seen_count, "kind": "canvas_thread" })).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_counts().await, (1, 0));
    // Without a kind it is for the discussions, as a tab from before sends it.
    has_answered(
        &server,
        owner_token,
        &first_id,
        &numbered_id(0x200),
        "Still?",
    )
    .await;
    let count = discussion_count(&server).await;
    let marked = mark_all_read(json!({ "discussion_count": count })).await;
    assert_eq!(marked.status, StatusCode::NO_CONTENT);
    assert_eq!(unread_counts().await, (0, 1));

    let outlook = server
        .send(
            Method::GET,
            &format!("{}/place", diagram_path()),
            None,
            Some(owner_token),
        )
        .await;
    assert_eq!(outlook.status, StatusCode::OK);
    assert_eq!(outlook.json()["thread_count"], 1);
    assert_eq!(outlook.json()["canvas_thread_count"], 2);
}

// AC: DS-13.6
#[tokio::test]
async fn ds_13_6_the_summary_has_all_of_500_pins() {
    let server = start_discussing("pins-many", AccessLevel::View).await;
    let owner_user_id = owner_user_id(&server).await;
    insert_threads(&server.database, LIBRARY_ID, &owner_user_id, 500, 3).await;
    server
        .database
        .execute(
            "UPDATE discussion_threads SET pin_x = newest_stored_at_count, pin_y = 0.5",
            &[],
        )
        .await;
    let summary = read_discussions(&server, &server.member_token, "/summary").await;
    assert_eq!(summary["anchors"], json!([]));
    assert_eq!(summary["unread_canvas_thread_count"], 500);
    let threads = &summary["canvas_threads"];
    let expected_ids: Vec<_> = (1..=500).map(inserted_thread_id).collect();
    assert_eq!(ids_in(threads), expected_ids);
    assert_eq!(threads[0]["pin"], place(1001.0, 0.5));
    assert_eq!(threads[499]["answer_count"], 2);
}

// AC: DS-13.3
#[tokio::test]
async fn ds_13_3_a_pin_is_moved_connected_and_freed_and_nothing_else_changes() {
    let server = start_with_objects("moved", AccessLevel::Comment).await;
    let owner_token = &server.owner_token;
    let thread_id = owner_pins(&server, 0x10, &whole_diagram(), &place(5.5, 6.5)).await;
    has_answered(
        &server,
        &server.member_token,
        &thread_id,
        &numbered_id(0x200),
        "Here.",
    )
    .await;
    let thread_path = format!("/{thread_id}");
    let list_path = "?kind=canvas_thread";
    let mut expected_thread = read_discussions(&server, owner_token, &thread_path).await;
    let mut expected_list = read_discussions(&server, owner_token, list_path).await;
    let mut expected_count = discussion_count(&server).await;
    for (case, anchor, pin) in [
        ("moved", whole_diagram(), place(70.5, -6.5)),
        ("connected to a table", table_anchor(), place(10.5, 11.5)),
        ("moved on it", table_anchor(), place(12.5, 11.5)),
        ("connected to a group", group_anchor(), place(12.5, 11.5)),
        ("freed", whole_diagram(), place(292.5, 261.5)),
    ] {
        let attached = attach(&server, &thread_id, &anchor, Some(&pin)).await;
        assert_eq!(attached.status, StatusCode::OK, "{case}");
        expected_count += 1;
        assert_eq!(discussion_count(&server).await, expected_count, "{case}");
        expected_thread["anchor"] = anchor.clone();
        expected_thread["pin"] = pin.clone();
        let thread = read_discussions(&server, owner_token, &thread_path).await;
        assert_eq!(thread, expected_thread, "{case}");
        expected_list["threads"][0]["anchor"] = anchor.clone();
        expected_list["threads"][0]["pin"] = pin.clone();
        expected_list["discussion_count"] = json!(expected_count);
        let list = read_discussions(&server, owner_token, list_path).await;
        assert_eq!(list, expected_list, "{case}: the marks and the order");

        let again = attach(&server, &thread_id, &anchor, Some(&pin)).await;
        assert_eq!(again.json(), attached.json(), "{case}");
        assert_eq!(discussion_count(&server).await, expected_count, "{case}");
    }
}

// AC: DS-13.3
#[tokio::test]
async fn ds_13_3_a_canvas_thread_keeps_a_pin_and_a_discussion_gets_none() {
    let server = start_with_objects("kinds", AccessLevel::Comment).await;
    let pinned_id = owner_pins(&server, 0x10, &table_anchor(), &place(5.5, 6.5)).await;
    let discussion_id = numbered_id(0x20);
    has_started(
        &server,
        &server.owner_token,
        &discussion_id,
        &numbered_id(0x120),
        "Why?",
    )
    .await;
    let contents_before = server.database.contents().await;
    let pin = place(1.5, 2.5);
    let far_away = place(1e8, 2.5);
    for (case, thread_id, anchor, pin, code) in [
        ("no pin", &pinned_id, whole_diagram(), None, "pin_required"),
        (
            "a discussion",
            &discussion_id,
            table_anchor(),
            Some(&pin),
            "pin_not_allowed",
        ),
        (
            "a note",
            &pinned_id,
            note_anchor(),
            Some(&pin),
            "pin_on_note",
        ),
        (
            "far away",
            &pinned_id,
            table_anchor(),
            Some(&far_away),
            "pin_invalid",
        ),
    ] {
        let refused = attach(&server, thread_id, &anchor, pin).await;
        assert_pin_refused(&refused, code, case);
    }
    let lacking = json!({ "kind": "table", "id": "no-such-table" });
    let refused = attach(&server, &pinned_id, &lacking, Some(&pin)).await;
    assert_eq!(refused.error_code(), "anchor_not_found");
    let unknown = attach(&server, &numbered_id(0x99), &table_anchor(), Some(&pin)).await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    assert!(server.database.contents().await == contents_before);
}

/// The owner's canvas threads on a table and a group, and the owner's connection.
struct PinnedLibrary {
    live: LiveServer,
    owner: LiveClient,
    revision: i64,
}

/// The pins on the two, each with the spot the canvas showed it at.
fn pins_with_spots() -> [(u64, Value, Value, Value); 3] {
    [
        (0x10, table_anchor(), place(50.5, 20.5), place(650.5, 320.5)),
        // The table is smaller than this place, so the pin was at its nearest edge.
        (
            0x11,
            table_anchor(),
            place(400.5, -9.5),
            place(840.0, 300.0),
        ),
        (0x12, group_anchor(), place(10.5, 20.5), place(290.5, 270.5)),
    ]
}

impl PinnedLibrary {
    async fn start(test_name: &str) -> Self {
        let server = start_with_objects(test_name, AccessLevel::Comment).await;
        for (number, anchor, pin, _) in pins_with_spots() {
            owner_pins(&server, number, &anchor, &pin).await;
        }
        let live = LiveServer::over(server, |state| state).await;
        let owner = live.owner_joins(2).await;
        Self {
            live,
            owner,
            revision: 2,
        }
    }

    async fn change(&mut self, operations: Value) {
        let number = self.revision + 0x900;
        let message = batch_message(number, self.revision, operations);
        self.owner.send(message).await;
        let confirmed = self.owner.receive().await;
        assert_eq!(confirmed["type"], "batch", "{confirmed}");
        self.revision = confirmed["revision"].as_i64().expect("a revision");
    }

    async fn save(&mut self, document: &Value) {
        let path = format!("{}?base_revision={}", diagram_path(), self.revision);
        let token = &self.live.server.owner_token;
        let saved = self
            .live
            .send(Method::PUT, &path, Some(&document.to_string()), token)
            .await;
        assert_eq!(saved.status, StatusCode::OK);
        self.revision += 1;
    }

    /// Checks the pins and the spots in the summary and in each thread. The place on the object stays
    /// in every case, for the way back.
    async fn assert_pins(&self, are_spots_kept: bool, case: &str) {
        let server = &self.live.server;
        let summary = read_discussions(server, &server.owner_token, "/summary").await;
        for (index, (number, anchor, pin, spot)) in pins_with_spots().into_iter().enumerate() {
            let expected_spot = if are_spots_kept { spot } else { Value::Null };
            let path = format!("/{}", numbered_id(number));
            let thread = read_discussions(server, &server.owner_token, &path).await;
            for answer in [&thread, &summary["canvas_threads"][index]] {
                assert_eq!(answer["anchor"], anchor, "{case}");
                assert_eq!(answer["pin"], pin, "{case}");
                assert_eq!(answer["last_spot"], expected_spot, "{case}");
            }
        }
    }

    async fn forget_spots(&self) {
        let database = &self.live.server.database;
        database
            .execute(
                "UPDATE discussion_threads SET last_spot_x = NULL, last_spot_y = NULL",
                &[],
            )
            .await;
    }
}

fn replace_document(document: &Value) -> Value {
    json!([{ "op": "document.replace", "json": document.to_string() }])
}

// AC: DS-13.2
#[tokio::test]
async fn ds_13_2_a_deleted_table_and_group_leave_the_spots_of_their_pins() {
    let mut library = PinnedLibrary::start("deleted").await;
    library.assert_pins(false, "at first").await;
    let count_before = discussion_count(&library.live.server).await;

    // The spots are those from before the change, whatever it does first, also when the group's only
    // table goes with it.
    library
        .change(json!([
            { "op": "layout.move", "moves": [{ "id": TABLE_ID, "x": 5000, "y": 5000 }] },
            { "op": "table.delete", "id": "shelves" },
            { "op": "table.delete", "id": TABLE_ID },
            { "op": "group.delete", "id": GROUP_ID, "members": "keep_members" },
            { "op": "note.delete", "id": NOTE_ID },
        ]))
        .await;
    library.assert_pins(true, "a batch").await;

    // Back by a restored version, gone and back by another one, then by saves.
    let (with, without) = (library_with_objects(), library_without_objects());
    library.change(replace_document(&with)).await;
    library.assert_pins(true, "restored").await;
    library.forget_spots().await;
    library.change(replace_document(&without)).await;
    library.assert_pins(true, "a restored version").await;
    library.save(&with).await;
    library.forget_spots().await;
    library.save(&without).await;
    library.assert_pins(true, "a save").await;
    assert_eq!(discussion_count(&library.live.server).await, count_before);
}

// AC: DS-13.2
#[tokio::test]
async fn ds_13_2_a_pin_put_elsewhere_while_its_object_was_gone_stays_there() {
    let mut library = PinnedLibrary::start("put-elsewhere").await;
    library
        .change(replace_document(&library_without_objects()))
        .await;
    let books = json!({ "kind": "table", "id": "books" });
    let places = [
        (0x10, whole_diagram(), place(700.5, 330.5)),
        (0x12, books, place(3.5, 4.5)),
    ];
    for (number, anchor, pin) in &places {
        let thread_id = numbered_id(*number);
        let attached = attach(&library.live.server, &thread_id, anchor, Some(pin)).await;
        assert_eq!(attached.status, StatusCode::OK);
        assert_eq!(attached.json()["last_spot"], Value::Null);
    }
    library
        .change(replace_document(&library_with_objects()))
        .await;
    let server = &library.live.server;
    for (number, anchor, pin) in &places {
        let path = format!("/{}", numbered_id(*number));
        let thread = read_discussions(server, &server.owner_token, &path).await;
        assert_eq!(thread["anchor"], *anchor);
        assert_eq!(thread["pin"], *pin);
        assert_eq!(thread["last_spot"], Value::Null);
    }
}
