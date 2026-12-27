//! Typed DBML code over the live connection (RT-06): two people type at the same moment, everybody who
//! reads the diagram has the text, and what does not fit is refused to its sender alone. SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set.

mod common;

use axum::extract::FromRef;
use dbtablesketch_core::protocol::TextChange;
use dbtablesketch_server::features::live::live_diagram::BatchAnswer;
use dbtablesketch_server::features::live::sent_batch::{SentBatch, SentChange, SentCode};
use dbtablesketch_server::features::live::service::LiveService;
use serde_json::{Value, json};

use common::live_client::{
    LiveClient, LiveServer, batch_id, batch_message, join_message, rename_diagram,
};
use common::sharing_server::LIBRARY_ID;
use common::team_server::MEMBER_USER_ID;

const FIRST_COMMENT: &str = "// Müller's library 📚\n";

fn units(text: &str) -> usize {
    text.encode_utf16().count()
}

/// The edit that puts `new` in the place of the only `old` in the text.
fn replacing(text: &str, old: &str, new: &str) -> Value {
    assert_eq!(text.matches(old).count(), 1, "{old:?} in {text}");
    let place = text.find(old).expect("the old text");
    let from = units(&text[..place]);
    json!({ "from": from, "to": from + units(old), "insert": new })
}

fn code_message(number: i64, base_revision: i64, changes: Value) -> Value {
    json!({ "type": "batch", "batch_id": batch_id(number), "base_revision": base_revision,
        "code_changes": changes, "own_waiting": [], "created_objects": [] })
}

/// The text as `GET` answers it to the owner.
async fn text_of(live: &LiveServer) -> String {
    let answer = live.server.owner_diagram().await;
    let text = answer["document"]["dbml_text"].as_str();
    text.expect("the diagram has a text").to_owned()
}

/// Two people who have joined the library, whose code starts with a comment at revision 2.
async fn start_with_code(test_name: &str) -> (LiveServer, LiveClient, LiveClient) {
    let live = LiveServer::start(&format!("code-{test_name}")).await;
    live.grant(Some("edit")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let changes = json!([{ "from": 0, "to": 0, "insert": FIRST_COMMENT }]);
    owner.send(code_message(1, 1, changes)).await;
    let first = owner.receive().await;
    assert_eq!(first["revision"], 2, "{first}");
    assert_eq!(member.receive().await, first);
    (live, owner, member)
}

// AC: RT-06.3
#[tokio::test]
async fn rt_06_3_two_people_type_over_the_connection_and_every_reader_has_both() {
    let (live, mut owner, mut member) = start_with_code("two-people").await;
    let text = text_of(&live).await;
    assert!(text.starts_with(FIRST_COMMENT), "{text}");

    // Both had the same text, and one types in a block that the other's lines move.
    let new_table = format!("{FIRST_COMMENT}Table tags {{\n  id int\n}}\n");
    let by_owner = json!([replacing(&text, FIRST_COMMENT, &new_table)]);
    let by_member = json!([replacing(&text, "Table books", "// Mine\nTable books")]);
    let mut message = code_message(2, 2, by_owner);
    message["created_objects"] = json!([
        { "id": "tags", "kind": "table", "name": "tags" },
        { "id": "tags.id", "kind": "column", "name": "tags.id" },
    ]);
    owner.send(message).await;
    let first = owner.receive().await;
    assert_eq!(member.receive().await, first);
    member.send(code_message(3, 2, by_member)).await;
    let second = member.receive().await;
    assert_eq!(owner.receive().await, second);

    let created_ids = first["created_ids"].as_array().expect("ids");
    assert_eq!(created_ids.len(), 2, "{first}");
    assert!(created_ids.contains(&json!("tags")) && created_ids.contains(&json!("tags.id")));
    assert_eq!(
        first["schema_change"]["schema"]["set"]["tables"][0]["id"],
        "tags"
    );
    assert!(first.get("operations").is_none(), "{first}");
    assert_eq!(second["user_id"], MEMBER_USER_ID);
    assert_eq!(second["revision"], 4);

    let expected = text.replacen(FIRST_COMMENT, &new_table, 1).replacen(
        "Table books",
        "// Mine\nTable books",
        1,
    );
    assert_eq!(text_of(&live).await, expected);
    let share_id = live.server.make_public().await;
    let shared = live.server.read_shared(&share_id).await.json();
    assert_eq!(shared["document"]["dbml_text"], json!(expected));
    let tables = shared["document"]["schema"]["tables"].as_array();
    let has_tags = |tables: &Vec<Value>| tables.iter().any(|table| table["id"] == "tags");
    assert!(tables.is_some_and(has_tags));
}

// AC: RT-06.6
#[tokio::test]
async fn rt_06_6_a_server_that_was_killed_has_the_code_and_takes_more() {
    let (live, mut owner, mut member) = start_with_code("killed").await;
    let rename = json!([{ "op": "table.update", "id": "books", "set": { "name": "volumes" } }]);
    member.send(batch_message(2, 2, rename)).await;
    let renamed = owner.receive().await;
    assert_eq!(renamed["revision"], 3, "{renamed}");
    let changes = renamed["code_changes"].as_array().expect("edits");
    assert!(!changes.is_empty(), "the text follows");
    assert_eq!(renamed["is_code_written_again"], false);

    // Nothing wrote the document, so the next server finds the batches alone.
    let document_revision = "SELECT revision FROM diagram_documents";
    assert_eq!(live.server.database.count(document_revision, &[]).await, 1);
    let text = text_of(&live).await;
    assert!(text.starts_with(FIRST_COMMENT) && text.contains("Table volumes"));
    let service = LiveService::from_ref(&live.server.state());
    let sent = SentBatch {
        batch_id: batch_id(3),
        connection_id: None,
        base_revision: 3,
        change: SentChange::Code(SentCode {
            code_changes: vec![TextChange {
                from: 0,
                to: 0,
                insert: "// After the restart\n".to_owned(),
            }],
            ..SentCode::default()
        }),
    };
    let answer = service
        .accept(&live.owner_user_id, LIBRARY_ID, sent)
        .await
        .expect("the batch is judged");
    assert!(matches!(answer, BatchAnswer::Confirmed(_)), "{answer:?}");
    let expected = format!("// After the restart\n{text}");
    assert_eq!(text_of(&live).await, expected);
}

// AC: RT-06.4
#[tokio::test]
async fn rt_06_4_code_that_no_longer_fits_is_refused_to_its_sender_alone() {
    let (live, mut owner, mut member) = start_with_code("refused").await;
    let text = text_of(&live).await;
    let delete = json!([{ "op": "table.delete", "id": "events" }]);
    owner.send(batch_message(2, 2, delete)).await;
    assert_eq!(owner.receive().await["revision"], 3);
    assert_eq!(member.receive().await["revision"], 3);
    let before = live.stored().await;

    let link = format!("{FIRST_COMMENT}Ref: events.id > books.id\n");
    let changes = json!([replacing(&text, FIRST_COMMENT, &link)]);
    member.send(code_message(3, 2, changes)).await;
    let refused = member.receive().await;
    assert_eq!(refused["type"], "refused", "{refused}");
    assert_eq!(refused["batch_id"], batch_id(3));
    assert_eq!(refused["code"], "code_conflict");
    let details = &refused["details"];
    assert_eq!(details["user_id"], json!(live.owner_user_id));
    assert_eq!(
        details["object"],
        json!({ "id": "events", "kind": "table", "name": "events", "change": "deleted" })
    );
    let diagnostics = details["diagnostics"].as_array();
    assert!(diagnostics.is_some_and(|errors| !errors.is_empty()));
    assert_eq!(live.stored().await, before);
    owner.assert_was_told_nothing(3).await;
}

// AC: RT-06.7
#[tokio::test]
async fn rt_06_7_an_undo_of_typed_code_brings_the_same_object_back() {
    let (live, mut owner, _member) = start_with_code("undo").await;
    let text = text_of(&live).await;
    let line = text
        .lines()
        .find(|line| line.trim_start().starts_with("email "))
        .expect("the column's line");
    let line = format!("{line}\n");
    let (_, document) = live.stored().await;
    let tables = document["schema"]["tables"].as_array().expect("tables");
    let members = tables
        .iter()
        .find(|table| table["name"] == "members")
        .expect("the table");
    let columns = members["columns"].as_array().expect("columns");
    let position = columns.iter().position(|column| column["name"] == "email");
    let position = position.expect("the column");
    let column = &columns[position];

    let deleted = replacing(&text, &line, "");
    owner.send(code_message(2, 2, json!([deleted]))).await;
    assert_eq!(owner.receive().await["revision"], 3);
    let undo = |number: i64, reverts: Value| {
        let back = json!([{ "from": deleted["from"], "to": deleted["from"], "insert": line }]);
        let mut message = code_message(number, 3, back);
        message["reverts"] = reverts;
        message
    };

    for reverts in [json!([]), json!({ "mode": "fields", "changes": "all" })] {
        owner.send(undo(3, reverts)).await;
        let refused = owner.receive().await;
        assert_eq!(refused["type"], "refused", "{refused}");
        assert_eq!(refused["code"], "invalid_op", "{refused}");
    }
    let change = json!({ "kind": "column", "id": column["id"], "parent_id": members["id"],
        "position": position, "before": column, "after": null });
    let reverts = json!({ "mode": "fields", "changes": [change] });
    owner.send(undo(4, reverts)).await;
    let undone = owner.receive().await;
    assert_eq!(undone["revision"], 4, "{undone}");
    let (_, after) = live.stored().await;
    assert_eq!(after["schema"], document["schema"]);
    assert_eq!(after["dbml_text"], json!(text));
}

// AC: RT-04.7
#[tokio::test]
async fn rt_04_7_typed_code_sent_again_is_answered_as_the_first_time() {
    let (live, mut owner, mut member) = start_with_code("sent-again").await;
    let changes = json!([{ "from": 0, "to": 0, "insert": "// Once\n" }]);
    let message = code_message(2, 2, changes);
    owner.send(message.clone()).await;
    let first = owner.receive().await;
    assert_eq!(member.receive().await, first);
    let before = live.server.database.contents().await;
    owner.send(message).await;
    assert_eq!(owner.receive().await, first);
    assert_eq!(live.server.database.contents().await, before);
    member.assert_was_told_nothing(3).await;
}

#[tokio::test]
async fn typed_code_needs_edit_and_room_in_the_diagram() {
    let live =
        LiveServer::start_with("code-limits", |state| state.with_max_diagram_bytes(20_000)).await;
    live.grant(Some("comment")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let typed = |length: usize| {
        let comment = format!("// {}\n", "a".repeat(length));
        json!([{ "from": 0, "to": 0, "insert": comment }])
    };
    member.send(code_message(1, 1, typed(1))).await;
    assert_eq!(member.receive().await["code"], "forbidden");

    owner.send(code_message(2, 1, typed(20_000))).await;
    assert_eq!(owner.receive().await["code"], "diagram_too_large");
    // What waits beside it and what an undo takes back count too.
    let mut message = code_message(3, 1, typed(1));
    message["own_waiting"] = json!([{ "batch_id": batch_id(9), "code_changes": typed(20_000) }]);
    owner.send(message).await;
    assert_eq!(owner.receive().await["code"], "diagram_too_large");
    let mut message = code_message(4, 1, typed(1));
    message["reverts"] = json!({ "mode": "fields", "changes": ["a".repeat(20_000)] });
    owner.send(message).await;
    assert_eq!(owner.receive().await["code"], "diagram_too_large");
    assert_eq!(live.stored().await.0, 1);
}

#[tokio::test]
async fn an_app_of_another_version_has_to_be_loaded_again_before_it_joins() {
    let live = LiveServer::start("code-version").await;
    let mut owner = live.connect(&live.server.owner_token).await;
    let mut join = join_message(1);
    join["app_version"] = json!("0.0.1");
    owner.send(join).await;
    let version = env!("CARGO_PKG_VERSION");
    assert_eq!(
        owner.receive().await,
        json!({ "type": "reload_needed", "app_version": version })
    );
    owner
        .send(batch_message(1, 1, rename_diagram("Not joined")))
        .await;
    assert_eq!(owner.receive().await, json!({ "type": "reload_needed" }));
    assert_eq!(live.stored().await.0, 1);

    owner.send(join_message(1)).await;
    assert_eq!(owner.receive().await["type"], "joined");
}
