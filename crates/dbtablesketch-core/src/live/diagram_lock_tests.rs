//! A locked diagram that several people have open (DM-12.6): the server's document refuses every batch
//! but the one that unlocks, and whoever changed something at that moment hears of it. With typed code
//! it is in `live_code_session_tests.rs`.

use serde_json::{Value, json};

use super::live_document_tests::batches;
use super::live_session_tests::Room;
use super::{BatchFailure, CodeBatch, LiveBatch, LiveDocument, TypedChange};
use crate::editing::changes_tests::diagram;
use crate::file_format::write_document;
use crate::model::Diagram;
use crate::protocol::ErrorCode;

const LATER: &str = "2027-01-01T10:00:00.000Z";

fn lock(is_locked: bool) -> Value {
    json!([{ "op": "diagram.lock", "locked": is_locked }])
}

fn rename_users(name: &str) -> Value {
    json!([{ "op": "table.update", "id": "users", "set": { "name": name } }])
}

fn batch(operations: &Value) -> LiveBatch<'_> {
    LiveBatch {
        operations,
        created_ids: &[],
        updated_at: LATER,
        code_changes: None,
    }
}

fn locked_document(mut diagram: Diagram) -> LiveDocument {
    diagram.settings.locked = true;
    LiveDocument::new(diagram, 7)
}

// AC: DM-12.2
#[test]
fn a_locked_live_document_refuses_every_batch_but_the_lock() {
    let mut make_id = || "made".to_string();
    for operations in batches() {
        let mut document = locked_document(diagram());
        let before = document.to_json();
        if operations == lock(true) {
            document
                .run(batch(&operations), &mut make_id)
                .expect("it is locked already");
            assert!(document.diagram().settings.locked);
            continue;
        }
        let failure = document.run(batch(&operations), &mut make_id);
        assert_eq!(failure.expect_err("refused").code, ErrorCode::Locked);
        let failure = document.run_within(batch(&operations), &mut make_id, 0);
        let Err(BatchFailure::Core(failure)) = failure else {
            panic!("{operations}: {failure:?}");
        };
        assert_eq!(failure.code, ErrorCode::Locked, "{operations}");
        assert_eq!(document.to_json(), before, "{operations}");
        assert_eq!(document.revision(), 7);
    }
}

// AC: DM-12.2
#[test]
fn a_locked_live_document_refuses_code() {
    let mut document = locked_document(diagram());
    let before = document.to_json();
    let code = CodeBatch {
        schema_change: &TypedChange::default(),
        code_changes: &[],
        created_ids: &[],
        updated_at: LATER,
        first_text: None,
    };
    let failure = document.run_code(code).expect_err("refused");
    assert_eq!(failure.code, ErrorCode::Locked);
    #[cfg(feature = "dbml-import")]
    {
        let typed = super::TypedBatch {
            code_changes: &[],
            own_waiting: &[],
            created_objects: &[],
            reverts: None,
            earlier: &[],
            updated_at: LATER,
        };
        let failure = document.run_typed(typed, &mut || "made".to_string(), usize::MAX);
        let Err(BatchFailure::Core(failure)) = failure else {
            panic!("{failure:?}");
        };
        assert_eq!(failure.code, ErrorCode::Locked);
    }
    assert_eq!(document.to_json(), before);
}

// A saved document brings its changes and the lock in one batch.
// AC: DM-12.2
#[test]
fn a_batch_may_lock_what_it_changed_and_a_document_that_takes_the_place_of_another() {
    let mut make_id = || "made".to_string();
    let mut document = LiveDocument::new(diagram(), 7);
    let mut operations = rename_users("people").as_array().expect("a list").clone();
    operations.push(lock(true)[0].clone());
    document
        .run(batch(&json!(operations)), &mut make_id)
        .expect("it runs");
    assert_eq!(document.diagram().schema.tables[0].name, "people");
    assert!(document.diagram().settings.locked);

    let mut with_code = diagram();
    with_code.dbml_text = Some("// mine".to_string());
    let mut restored = with_code.clone();
    restored.dbml_text = Some("// restored".to_string());
    restored.settings.locked = true;
    let replace = json!({ "op": "document.replace", "json": write_document(&restored) });
    let mut document = LiveDocument::new(with_code, 7);
    let operations = json!([replace, lock(true)[0]]);
    document
        .run(batch(&operations), &mut make_id)
        .expect("another document and its lock");
    let text = document.diagram().dbml_text.as_deref();
    assert_eq!(text, Some("// restored"));
    assert!(document.diagram().settings.locked);
}

// AC: DM-12.6
#[test]
fn a_change_made_at_the_moment_of_the_lock_is_not_applied_and_its_person_hears_of_it() {
    let mut room = Room::new();
    room.omar.step(lock(true));
    room.sara.step(rename_users("people"));
    let outcome = room.settle();
    assert!(room.diagram().settings.locked);
    assert_eq!(room.diagram().schema.tables[0].name, "users");
    let refused = &outcome.messages[1];
    assert_eq!(refused["code"], "locked");
    assert_eq!(refused["details"]["user_id"], "omar");
    let [gone] = &outcome.saras_gone[..] else {
        panic!("{:?}", outcome.saras_gone);
    };
    assert_eq!(gone["code"], "locked");
    // An id in a message is told as the object's name, and this diagram's id is the word "diagram".
    assert_eq!(gone["message"], "This Blog is locked.");
    assert_eq!(gone["label"], "Edit");
    assert_eq!(gone["written_text"], "people");
    assert_eq!(gone["details"]["user_id"], "omar");
    assert!(outcome.omars_gone.is_empty());
    assert!(!room.sara.history().can_undo);

    let failure = room.sara.try_step(&rename_users("people"));
    assert_eq!(failure.expect_err("refused")["code"], "locked");
    assert!(room.sara.sent.is_empty());
}

// AC: DM-12.6
#[test]
fn a_change_that_came_before_the_lock_stays() {
    let mut room = Room::new();
    room.omar.step(rename_users("people"));
    room.sara.step(lock(true));
    let outcome = room.settle();
    assert!(outcome.omars_gone.is_empty() && outcome.saras_gone.is_empty());
    assert!(room.diagram().settings.locked);
    assert_eq!(room.diagram().schema.tables[0].name, "people");
}

// AC: DM-12.4
#[test]
fn everybodys_own_steps_go_back_again_once_the_diagram_is_unlocked() {
    let mut room = Room::new();
    room.sara.step(rename_users("people"));
    room.settle();
    room.sara.step(lock(true));
    room.settle();
    let history = room.sara.history();
    assert_eq!(history.undo_label.as_deref(), Some("Edit"));
    assert!(!room.omar.history().can_undo);
    let failure = room.sara.send("undo", json!({}));
    assert_eq!(failure.expect_err("refused")["code"], "locked");
    // Nothing is sent for what is so already.
    room.sara.step(lock(true));
    assert!(room.sara.sent.is_empty());

    room.omar.step(lock(false));
    room.settle();
    assert_eq!(room.sara.history(), history);
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    assert_eq!(room.diagram().schema.tables[0].name, "users");
    assert!(!room.diagram().settings.locked);
}
