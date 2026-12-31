//! A batch that the server makes for one tab, as an applied proposal is (PR-04.3, PR-04.4): there it is
//! an undo step of its own, and for everybody else a change like any other.

use serde_json::{Value, json};

use super::live_session_tests::Room;
use super::simulated_network::Editor;

const BATCH_ID: &str = "applied-proposal";
const LABEL: &str = "Apply proposal Add tags";

/// What the proposal does: two things that go back together or not at all.
fn proposed() -> Value {
    json!([
        { "op": "table.update", "id": "users", "set": { "comment": "People" } },
        { "op": "column.add", "table_id": "posts", "index": 1,
            "column": { "id": "added", "name": "added" } },
    ])
}

fn expect_own(editor: &mut Editor, label: Value) {
    let payload = json!({ "batch_id": BATCH_ID, "label": label });
    editor.send("live.expect_own", payload).expect("an answer");
}

/// Hands the message of the server on and gives the whole answer of the core.
fn receive(editor: &mut Editor, message: &str) -> Value {
    let message: Value = serde_json::from_str(message).expect("a message");
    let answer = editor.send("live.receive", json!({ "message": message }));
    let answer = answer.expect("it runs");
    editor.revision = answer["revision"].as_u64().expect("a revision");
    answer
}

fn comment(table_id: &str, comment: &str) -> Value {
    json!([{ "op": "table.update", "id": table_id, "set": { "comment": comment } }])
}

/// A room in which Sara applied the proposal and both have it.
fn room_with_applied() -> Room {
    let mut room = Room::new();
    expect_own(&mut room.sara, json!(LABEL));
    let message = room.make_on_server("sara", BATCH_ID, &proposed());
    receive(&mut room.sara, &message);
    receive(&mut room.omar, &message);
    room
}

// AC: PR-04.4
#[test]
fn an_expected_batch_is_one_own_step_that_is_undone_and_redone_whole() {
    let mut room = Room::new();
    let before = room.diagram().schema.clone();
    expect_own(&mut room.sara, json!(LABEL));
    assert!(!room.sara.history().can_undo, "it has not come");
    let message = room.make_on_server("sara", BATCH_ID, &proposed());

    let answer = receive(&mut room.sara, &message);
    let history = room.sara.history();
    assert_eq!(history.undo_label.as_deref(), Some(LABEL));
    assert_eq!(answer["is_own"], true);
    assert_eq!(answer["own_step"], json!(history.undo_step));
    let answer = receive(&mut room.omar, &message);
    assert!(answer.get("is_own").is_none() && answer.get("own_step").is_none());
    assert!(!room.omar.history().can_undo, "it is not his");

    let after = room.diagram().schema.clone();
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    assert_eq!(room.diagram().schema, before);
    room.sara.send("redo", json!({})).expect("a redo");
    room.settle();
    assert_eq!(room.diagram().schema, after);
}

// AC: PR-04.4
#[test]
fn an_expected_batch_that_somebody_else_changed_since_stays_whole_and_names_them() {
    let mut room = room_with_applied();
    room.omar.step(comment("users", "Persons"));
    room.settle();
    let before = room.diagram().schema.clone();
    let refusal = room.sara.send("undo", json!({}));
    let refusal = refusal.expect_err("he has changed part of it");
    assert_eq!(refusal["code"], "conflict");
    assert_eq!(refusal["details"]["user_id"], "omar");
    assert_eq!(refusal["details"]["whole"], "step");
    room.settle();
    assert_eq!(room.diagram().schema, before, "the column stays too");
}

// AC: PR-04.4
#[test]
fn a_change_of_something_else_does_not_keep_an_expected_batch() {
    let mut room = room_with_applied();
    room.omar.step(comment("posts", "Texts"));
    room.settle();
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    let tables = &room.diagram().schema.tables;
    assert_eq!(tables[0].comment, "");
    assert_eq!(tables[1].comment, "Texts");
    assert!(tables[1].columns.iter().all(|column| column.id != "added"));
}

// AC: PR-04.4
#[test]
fn a_batch_that_is_not_expected_any_more_or_has_another_id_is_somebody_elses() {
    let mut room = Room::new();
    expect_own(&mut room.sara, json!(LABEL));
    let other = room.make_on_server("sara", "another-tab", &comment("users", "People"));
    let answer = receive(&mut room.sara, &other);
    assert!(answer.get("own_step").is_none());
    assert!(!room.sara.history().can_undo);

    expect_own(&mut room.sara, Value::Null);
    let late = room.make_on_server("sara", BATCH_ID, &comment("posts", "Texts"));
    let answer = receive(&mut room.sara, &late);
    assert!(answer.get("own_step").is_none());
    assert!(!room.sara.history().can_undo);
}

// AC: PR-04.4
#[test]
fn an_expected_batch_comes_also_after_a_lost_connection_and_once() {
    let mut room = Room::new();
    expect_own(&mut room.sara, json!("Before the second try"));
    room.sara.send("live.stop", json!({})).expect("it stops");
    // The person tried again with the same id.
    expect_own(&mut room.sara, json!(LABEL));
    let message = room.make_on_server("sara", BATCH_ID, &proposed());
    room.sara.start();
    receive(&mut room.sara, &message);
    let again = receive(&mut room.sara, &message);
    assert!(again.get("own_step").is_none());
    assert_eq!(room.sara.history().undo_label.as_deref(), Some(LABEL));
    room.sara.send("undo", json!({})).expect("an undo");
    assert!(!room.sara.history().can_undo, "it was one step");
}

// AC: PR-04.4
#[test]
fn a_step_that_waits_stays_behind_the_expected_batch() {
    let mut room = Room::new();
    expect_own(&mut room.sara, json!(LABEL));
    room.sara.step(comment("posts", "Hers"));
    let message = room.make_on_server("sara", BATCH_ID, &proposed());
    receive(&mut room.sara, &message);
    receive(&mut room.omar, &message);
    assert_eq!(room.sara.history().undo_label.as_deref(), Some("Edit"));
    room.settle();
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    assert_eq!(room.sara.history().undo_label.as_deref(), Some(LABEL));
}

// AC: PR-04.3
#[test]
fn what_somebody_else_had_waiting_runs_behind_the_applied_batch_or_is_refused() {
    let mut room = Room::new();
    expect_own(&mut room.sara, json!(LABEL));
    room.omar.step(comment("posts", "His"));
    room.omar.step(comment("users", "Gone"));
    let deletion = json!([{ "op": "table.delete", "id": "users" }]);
    let message = room.make_on_server("sara", BATCH_ID, &deletion);
    receive(&mut room.sara, &message);
    let gone = room.omar.receive(&message);
    let [gone] = gone.as_slice() else {
        panic!("one change is gone: {gone:?}");
    };
    assert_eq!(gone["code"], "not_found");
    assert_eq!(gone["details"]["user_id"], "sara");
    room.settle();
    let tables = &room.diagram().schema.tables;
    assert_eq!(tables.len(), 1);
    assert_eq!(tables[0].comment, "His");
}

#[test]
fn a_batch_is_expected_only_in_a_live_document_and_with_an_id_and_a_label() {
    let mut room = Room::new();
    for payload in [
        json!({ "batch_id": BATCH_ID }),
        json!({ "label": LABEL }),
        json!({ "batch_id": BATCH_ID, "label": 7 }),
    ] {
        let failure = room.sara.send("live.expect_own", payload);
        assert_eq!(failure.expect_err("no")["code"], "invalid_request");
    }
    let mut alone = Editor::alone("nobody", 3, room.diagram().clone());
    let payload = json!({ "batch_id": BATCH_ID, "label": LABEL });
    let failure = alone.send("live.expect_own", payload);
    assert_eq!(failure.expect_err("no")["code"], "invalid_request");
}
