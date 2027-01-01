//! A discussion outlives its object and keeps the name it had, however the object went, and is back on
//! it however it came back (DS-05.1, DS-05.2), over the real router, live connections and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::diagrams::repository::DiagramListFields;
use dbtablesketch_server::features::discussions::anchor::{Anchor, NamedObject};
use dbtablesketch_server::features::live::repository::{AppendOutcome, NewBatch};
use serde_json::{Value, json};

use common::discussion_steps::{
    change_library, discussions_path, has_answered, numbered_id, read_discussions,
    start_discussing, start_thread,
};
use common::fixed_now;
use common::live_client::{LiveClient, LiveServer, batch_id, batch_message, code_message};
use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID, diagram_path};

const TABLE_ID: &str = "events";
const GROUP_ID: &str = "money";
const NOTE_ID: &str = "reminder";

/// The revision of the library once it has the three objects.
const FIRST_REVISION: i64 = 2;

/// Something that is discussed, with the name it has.
struct DiscussedObject {
    anchor: Value,
    name: &'static str,
    open_thread_id: String,
    resolved_thread_id: String,
}

/// The library with the table `desk.events`, a group and a note, on each of which an open and a
/// resolved thread hang with two messages each. Another table has one too, and stays.
struct DiscussedLibrary {
    live: LiveServer,
    objects: Vec<DiscussedObject>,
    kept_thread_id: String,
}

/// The library with the three objects; the group has a table in it, or none.
fn library_with_objects(member_table_id: Option<&str>) -> Value {
    let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    let schema = &mut library["schema"];
    schema["schemas"] = json!([{ "id": "desk", "name": "desk", "comment": "" }]);
    for table in schema["tables"].as_array_mut().expect("tables") {
        if table["id"] == TABLE_ID {
            table["schema_id"] = json!("desk");
        }
        if table["id"].as_str() == member_table_id {
            table["group_id"] = json!(GROUP_ID);
        }
    }
    schema["groups"] =
        json!([{ "id": GROUP_ID, "name": "Money", "color": "#2563eb", "comment": "" }]);
    schema["notes"] = json!([{ "id": NOTE_ID, "name": null,
        "content": "\n  Ask about fees \nand about loans", "color": "yellow", "font_size": "m",
        "group_id": null }]);
    let layout = &mut library["layout"];
    layout["groups"][GROUP_ID] =
        json!({ "x": 20, "y": 800, "width": 280, "height": 234, "collapsed": false });
    layout["notes"][NOTE_ID] = json!({ "x": 640, "y": 800, "width": 300, "height": 120 });
    library
}

/// The library without the three objects.
fn library_without_objects() -> Value {
    let mut library: Value = serde_json::from_str(LIBRARY_DOCUMENT).expect("the library is JSON");
    let tables = library["schema"]["tables"].as_array_mut().expect("tables");
    tables.retain(|table| table["id"] != TABLE_ID);
    let places = library["layout"]["tables"].as_object_mut();
    places.expect("the places").remove(TABLE_ID);
    library
}

fn delete_objects() -> Value {
    json!([
        { "op": "table.delete", "id": TABLE_ID },
        { "op": "group.delete", "id": GROUP_ID, "members": "keep_members" },
        { "op": "note.delete", "id": NOTE_ID },
    ])
}

fn replace_document(document: &Value) -> Value {
    json!([{ "op": "document.replace", "json": document.to_string() }])
}

/// The changes that added the three objects of the document, as an undo sends them.
fn added_objects(document: &Value) -> Vec<Value> {
    let mut changes = Vec::new();
    for (kind, list, id) in [
        ("table", "tables", TABLE_ID),
        ("group", "groups", GROUP_ID),
        ("note", "notes", NOTE_ID),
    ] {
        let objects = document["schema"][list].as_array().expect("a list");
        let position = objects.iter().position(|object| object["id"] == id);
        let position = position.expect("the object");
        changes.push(
            json!({ "kind": kind, "id": id, "parent_id": null, "position": position,
            "before": null, "after": objects[position] }),
        );
        changes.push(
            json!({ "kind": kind, "id": id, "field": "layout", "before": null,
            "after": document["layout"][list][id] }),
        );
    }
    changes
}

/// The changes that took the same objects out again.
fn deleted_objects(document: &Value) -> Vec<Value> {
    let mut changes = added_objects(document);
    changes.reverse();
    for change in &mut changes {
        change["before"] = change["after"].take();
    }
    changes
}

fn revert(changes: &[Value]) -> Value {
    json!([{ "op": "changes.revert", "mode": "fields", "changes": changes }])
}

/// Sends the operations and gives the revision after them.
async fn has_changed(editor: &mut LiveClient, base_revision: i64, operations: Value) -> i64 {
    let number = base_revision + 0x900;
    editor
        .send(batch_message(number, base_revision, operations))
        .await;
    confirmed_revision(editor).await
}

async fn confirmed_revision(editor: &mut LiveClient) -> i64 {
    let confirmed = editor.receive().await;
    assert_eq!(confirmed["type"], "batch", "{confirmed}");
    confirmed["revision"].as_i64().expect("a revision")
}

impl DiscussedLibrary {
    async fn start(test_name: &str, member_table_id: Option<&str>) -> Self {
        let server = start_discussing(&format!("deleted-{test_name}"), AccessLevel::Edit).await;
        let document = library_with_objects(member_table_id).to_string();
        server.save(1, &document).await;
        let mut objects = Vec::new();
        for (number, (kind, id, name)) in (1_u64..).zip([
            ("table", TABLE_ID, "desk.events"),
            ("group", GROUP_ID, "Money"),
            ("note", NOTE_ID, "Ask about fees"),
        ]) {
            objects.push(DiscussedObject {
                anchor: json!({ "kind": kind, "id": id }),
                name,
                open_thread_id: numbered_id(number * 0x10),
                resolved_thread_id: numbered_id(number * 0x10 + 1),
            });
        }
        let library = Self {
            live: LiveServer::over(server, |state| state).await,
            objects,
            kept_thread_id: numbered_id(0x70),
        };
        for object in &library.objects {
            library
                .discuss(&object.open_thread_id, &object.anchor)
                .await;
            library
                .discuss(&object.resolved_thread_id, &object.anchor)
                .await;
            library.resolve(&object.resolved_thread_id).await;
        }
        let kept_anchor = json!({ "kind": "table", "id": "books" });
        library.discuss(&library.kept_thread_id, &kept_anchor).await;
        library
    }

    /// Starts a thread as the owner, which the member answers.
    async fn discuss(&self, thread_id: &str, anchor: &Value) {
        let server = &self.live.server;
        let last_digits = &thread_id[thread_id.len() - 4..];
        let number = u64::from_str_radix(last_digits, 16).expect("a number");
        let first_id = numbered_id(number + 0x100);
        let started = start_thread(
            server,
            &server.owner_token,
            thread_id,
            &first_id,
            anchor,
            "Is this still needed?",
        )
        .await;
        assert_eq!(started.status, StatusCode::CREATED);
        let answer_id = numbered_id(number + 0x200);
        let member_token = &server.member_token;
        has_answered(server, member_token, thread_id, &answer_id, "I think so.").await;
    }

    async fn resolve(&self, thread_id: &str) {
        let path = format!("{}/{thread_id}/status", discussions_path(LIBRARY_ID));
        let body = json!({ "status": "resolved" }).to_string();
        let token = &self.live.server.member_token;
        let resolved = self.live.send(Method::PUT, &path, Some(&body), token).await;
        assert_eq!(resolved.status, StatusCode::OK);
    }

    async fn read(&self, path: &str) -> Value {
        let server = &self.live.server;
        read_discussions(server, &server.owner_token, path).await
    }

    async fn save(&self, base_revision: i64, document: &Value) -> Answer {
        let path = format!("{}?base_revision={base_revision}", diagram_path());
        let token = &self.live.server.owner_token;
        self.live
            .send(Method::PUT, &path, Some(&document.to_string()), token)
            .await
    }

    /// The document of a version as the owner reads it.
    async fn version_document(&self, version_id: &str) -> Value {
        let path = format!("{}/versions/{version_id}", diagram_path());
        let token = &self.live.server.owner_token;
        let answer = self.live.send(Method::GET, &path, None, token).await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()["document"].clone()
    }

    /// Forgets every last name, so that the next check tells whether they are written again.
    async fn forget_last_names(&self) {
        self.live
            .server
            .database
            .execute("UPDATE discussion_threads SET last_anchor_name = NULL", &[])
            .await;
    }

    /// Whether the document has these objects of the three.
    async fn assert_objects_are_there(&self, is_there: bool) {
        let (_, document) = self.live.stored().await;
        for (list, id) in [
            ("tables", TABLE_ID),
            ("groups", GROUP_ID),
            ("notes", NOTE_ID),
        ] {
            let objects = document["schema"][list].as_array().expect("a list");
            let is_found = objects.iter().any(|object| object["id"] == id);
            assert_eq!(is_found, is_there, "{id}");
        }
    }

    /// Checks that both threads of the object are as they were, with this last name.
    async fn assert_threads(&self, object: &DiscussedObject, last_name: Option<&str>) {
        for (thread_id, status) in [
            (&object.open_thread_id, "open"),
            (&object.resolved_thread_id, "resolved"),
        ] {
            let case = format!("{} {status}", object.anchor);
            let thread = self.read(&format!("/{thread_id}")).await;
            assert_eq!(thread["anchor"], object.anchor, "{case}");
            assert_eq!(thread["status"], status, "{case}");
            assert_eq!(thread["last_anchor_name"], json!(last_name), "{case}");
            assert_eq!(thread["messages"].as_array().map(Vec::len), Some(2));
            let list_path = format!(
                "?status={status}&anchor_kind={}&anchor_id={}",
                object.anchor["kind"].as_str().expect("a kind"),
                object.anchor["id"].as_str().expect("an id"),
            );
            let list = self.read(&list_path).await;
            assert_eq!(list["threads"].as_array().map(Vec::len), Some(1), "{case}");
            assert_eq!(list["threads"][0]["id"], json!(thread_id), "{case}");
            let listed_name = &list["threads"][0]["last_anchor_name"];
            assert_eq!(*listed_name, json!(last_name), "{case}");
        }
    }

    /// Checks that every thread of the three has the name of its object, and the other thread none.
    async fn assert_last_names_are_kept(&self) {
        for object in &self.objects {
            self.assert_threads(object, Some(object.name)).await;
        }
        let kept_thread = self.read(&format!("/{}", self.kept_thread_id)).await;
        assert_eq!(kept_thread["last_anchor_name"], Value::Null);
    }
}

// AC: DS-05.1
#[tokio::test]
async fn ds_05_1_objects_deleted_by_operations_leave_their_names_and_threads() {
    let library = DiscussedLibrary::start("operations", None).await;
    for object in &library.objects {
        library.assert_threads(object, None).await;
    }
    let mut owner = library.live.owner_joins(FIRST_REVISION).await;

    // The name is the one from before the change, whatever the change does first.
    let mut operations = vec![json!(
        { "op": "table.update", "id": TABLE_ID, "set": { "name": "meetings" } }
    )];
    operations.extend(delete_objects().as_array().expect("a list").clone());
    let revision = has_changed(&mut owner, FIRST_REVISION, json!(operations)).await;
    assert_eq!(revision, FIRST_REVISION + 1);
    library.assert_objects_are_there(false).await;
    library.assert_last_names_are_kept().await;

    // One can still answer and resolve, and the name stays.
    let server = &library.live.server;
    let thread_id = &library.objects[0].open_thread_id;
    let answer_id = numbered_id(0x500);
    has_answered(server, &server.member_token, thread_id, &answer_id, "Gone.").await;
    library.resolve(thread_id).await;
    let thread = library.read(&format!("/{thread_id}")).await;
    assert_eq!(thread["status"], "resolved");
    assert_eq!(thread["last_anchor_name"], "desk.events");
}

/// The edit that takes the block which begins with this line out of the text.
fn without_block(text: &str, first_words: &str) -> Value {
    let units = |text: &str| text.encode_utf16().count();
    // The comment with the syntax has blocks too, behind its slashes.
    let line_break = text.find(&format!("\n{first_words}"));
    let start = line_break.expect("the block") + 1;
    let length = text[start..].find("\n}").expect("the end of the block") + 2;
    let from = units(&text[..start]);
    let to = from + units(&text[start..start + length]);
    json!({ "from": from, "to": to, "insert": "" })
}

// AC: DS-05.1
#[tokio::test]
async fn ds_05_1_a_table_and_a_group_deleted_in_the_code_leave_their_names() {
    let library = DiscussedLibrary::start("code", Some("shelves")).await;
    let mut owner = library.live.owner_joins(FIRST_REVISION).await;
    let comment = json!([{ "from": 0, "to": 0, "insert": "// The library\n" }]);
    owner.send(code_message(1, FIRST_REVISION, comment)).await;
    let revision = confirmed_revision(&mut owner).await;
    let (_, document) = library.live.stored().await;
    let text = document["dbml_text"].as_str().expect("the text");

    let mut edits = vec![
        without_block(text, "Table desk.events"),
        without_block(text, "TableGroup Money"),
    ];
    edits.sort_by_key(|edit| edit["from"].as_u64());
    owner.send(code_message(2, revision, json!(edits))).await;
    confirmed_revision(&mut owner).await;

    // The text says nothing of notes, so none can go with it.
    let [table, group, note] = &library.objects[..] else {
        panic!("three objects");
    };
    library.assert_threads(table, Some(table.name)).await;
    library.assert_threads(group, Some(group.name)).await;
    library.assert_threads(note, None).await;
}

// AC: DS-05.1
#[tokio::test]
async fn ds_05_1_a_saved_document_without_the_objects_leaves_their_names() {
    for is_somebody_connected in [false, true] {
        let test_name = format!("saved-{is_somebody_connected}");
        let library = DiscussedLibrary::start(&test_name, None).await;
        let _owner = if is_somebody_connected {
            Some(library.live.owner_joins(FIRST_REVISION).await)
        } else {
            None
        };
        let saved = library
            .save(FIRST_REVISION, &library_without_objects())
            .await;
        assert_eq!(saved.status, StatusCode::OK, "{is_somebody_connected}");
        library.assert_objects_are_there(false).await;
        library.assert_last_names_are_kept().await;

        // Saving once more takes nothing out, and changes no name.
        let saved = library
            .save(FIRST_REVISION + 1, &library_without_objects())
            .await;
        assert_eq!(saved.status, StatusCode::OK, "{is_somebody_connected}");
        library.assert_last_names_are_kept().await;
    }
}

// AC: DS-05.1
#[tokio::test]
async fn ds_05_1_a_save_finds_a_name_that_is_not_in_the_stored_document_yet() {
    let library = DiscussedLibrary::start("unwritten", None).await;
    let rename = json!([{ "op": "table.update", "id": TABLE_ID, "set": { "name": "meetings" } }]);
    change_library(&library.live.server, &library.live.owner_user_id, rename).await;
    let saved = library
        .save(FIRST_REVISION + 1, &library_without_objects())
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    let table = &library.objects[0];
    library.assert_threads(table, Some("desk.meetings")).await;
}

// AC: DS-05.2
#[tokio::test]
async fn ds_05_2_the_threads_are_back_however_the_objects_return() {
    let library = DiscussedLibrary::start("back", None).await;
    let server = &library.live.server;
    let mut owner = library.live.owner_joins(FIRST_REVISION).await;
    let (_, document) = library.live.stored().await;
    let version_with = server.tag_version("With", "", FIRST_REVISION).await;
    let summary = library.read("/summary").await;
    assert_eq!(summary["anchors"].as_array().map(Vec::len), Some(4));

    let revision = has_changed(&mut owner, FIRST_REVISION, delete_objects()).await;
    let version_without = server.tag_version("Without", "", revision).await;
    library.assert_last_names_are_kept().await;
    assert_eq!(library.read("/summary").await, summary, "deleted");

    // Undo of the deletion. The name stays, and nobody reads it while the object is there.
    let undo = revert(&deleted_objects(&document));
    let revision = has_changed(&mut owner, revision, undo).await;
    library.assert_objects_are_there(true).await;
    library.assert_last_names_are_kept().await;
    assert_eq!(library.read("/summary").await, summary, "undone");

    // Undo of what added them, and the redo.
    library.forget_last_names().await;
    let undo = revert(&added_objects(&document));
    let revision = has_changed(&mut owner, revision, undo).await;
    library.assert_objects_are_there(false).await;
    library.assert_last_names_are_kept().await;
    let redo = revert(&deleted_objects(&document));
    let revision = has_changed(&mut owner, revision, redo).await;
    library.assert_objects_are_there(true).await;
    assert_eq!(library.read("/summary").await, summary, "redone");

    // A restored version without them, and one with them.
    library.forget_last_names().await;
    let without = library.version_document(&version_without).await;
    let revision = has_changed(&mut owner, revision, replace_document(&without)).await;
    library.assert_objects_are_there(false).await;
    library.assert_last_names_are_kept().await;
    let with = library.version_document(&version_with).await;
    let revision = has_changed(&mut owner, revision, replace_document(&with)).await;
    library.assert_objects_are_there(true).await;
    assert_eq!(library.read("/summary").await, summary, "restored");

    // A save without them, and one with them.
    library.forget_last_names().await;
    let saved = library.save(revision, &without).await;
    assert_eq!(saved.status, StatusCode::OK);
    library.assert_last_names_are_kept().await;
    let saved = library.save(revision + 1, &with).await;
    assert_eq!(saved.status, StatusCode::OK);
    library.assert_objects_are_there(true).await;
    library.assert_last_names_are_kept().await;
    assert_eq!(library.read("/summary").await, summary, "saved");
}

// AC: DS-05.1
#[tokio::test]
async fn ds_05_1_a_change_that_is_not_stored_writes_no_name() {
    let library = DiscussedLibrary::start("refused", None).await;
    let database = &library.live.server.database;
    let mut owner = library.live.owner_joins(FIRST_REVISION).await;
    let contents_before = database.contents().await;

    let mut operations = delete_objects();
    let failing = json!({ "op": "table.delete", "id": "no-such-table" });
    operations.as_array_mut().expect("a list").push(failing);
    owner
        .send(batch_message(1, FIRST_REVISION, operations))
        .await;
    assert_eq!(owner.receive().await["type"], "refused");
    let late = library.save(1, &library_without_objects()).await;
    assert_eq!(late.status, StatusCode::CONFLICT);
    assert!(database.contents().await == contents_before, "refused");

    // A batch that is stored already, run again by a server that forgot it, and one that comes late.
    let revision = has_changed(&mut owner, FIRST_REVISION, delete_objects()).await;
    let batches = library.live.server.state().batches;
    let stored_id = batch_id(FIRST_REVISION + 0x900);
    let stored = batches
        .find_batch(LIBRARY_ID, &stored_id)
        .await
        .expect("the batch is read")
        .expect("the batch is there");
    let contents_before = database.contents().await;
    let run_again = NewBatch {
        diagram_id: LIBRARY_ID.to_owned(),
        revision: revision + 1,
        batch_id: stored_id,
        content: stored.content,
        written: stored.written,
        list_fields: DiagramListFields {
            name: "Library".to_owned(),
            description: String::new(),
            dialect: "postgresql".to_owned(),
            table_count: 6,
            is_locked: false,
        },
        removed_objects: vec![NamedObject {
            anchor: Anchor::Table {
                id: TABLE_ID.to_owned(),
            },
            name: "written anew".to_owned(),
            drawn_box: None,
        }],
        created_at: fixed_now(),
        applied_proposal: None,
    };
    let late = NewBatch {
        revision,
        batch_id: batch_id(0x999),
        ..run_again.clone()
    };
    let level_check = LevelCheck::new(&library.live.owner_user_id, AccessLevel::Edit);
    let outcome = batches.append_batch(level_check, run_again).await;
    assert!(matches!(outcome, Ok(AppendOutcome::AlreadyStored(_))));
    let outcome = batches.append_batch(level_check, late).await;
    assert!(matches!(
        outcome,
        Ok(AppendOutcome::RevisionConflict { .. })
    ));
    assert!(database.contents().await == contents_before, "run again");
}
