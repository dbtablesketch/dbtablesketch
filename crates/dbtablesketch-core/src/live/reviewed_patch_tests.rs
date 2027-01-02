//! A reviewed patch applied in a diagram that somebody else changes too (`patch.apply` with `digest`,
//! D30): it is one batch of this person's, and it goes back whole or not at all (RT-05.5).

use serde_json::{Value, json};

use super::live_session_tests::Room;
use super::simulated_network::Editor;

/// Renames posts and adds a table that points at it.
fn patch() -> Value {
    json!([
        { "op": "table.update", "id": "posts", "set": { "name": "articles" } },
        { "op": "table.add", "table": { "id": "tags", "name": "tags",
            "columns": [{ "id": "tags-id", "name": "id" }] } },
        { "op": "relationship.add", "relationship": { "id": "tags-posts", "kind": "many_to_one",
            "from": { "table_id": "tags", "column_ids": ["tags-id"] },
            "to": { "table_id": "posts", "column_ids": ["posts-id"] } } },
    ])
}

fn review(editor: &mut Editor) -> Value {
    let payload = json!({ "ops": patch(), "gives_ids": true });
    editor.send("patch.review", payload).expect("a review")
}

fn apply(editor: &mut Editor, review: &Value) -> Result<Value, Value> {
    let payload = json!({ "label": "Apply changes from an answer", "ops": review["ops"],
        "digest": review["digest"] });
    editor.send("patch.apply", payload)
}

fn rename(id: &str, name: &str) -> Value {
    json!([{ "op": "table.update", "id": id, "set": { "name": name } }])
}

fn table_names(room: &Room) -> Vec<&str> {
    let tables = room.diagram().schema.tables.iter();
    tables.map(|table| table.name.as_str()).collect()
}

#[test]
fn a_reviewed_patch_and_a_rename_elsewhere_both_stay() {
    let mut room = Room::new();
    let seen = review(&mut room.sara);
    room.omar.step(rename("users", "people"));
    apply(&mut room.sara, &seen).expect("the patch runs");
    assert_eq!(room.sara.sent.len(), 1, "it is one batch");
    let sent: Value = serde_json::from_str(&room.sara.sent[0]).expect("a message");
    assert_eq!(
        sent["operations"], seen["ops"],
        "with the ids that were seen"
    );

    let outcome = room.settle();
    assert!(outcome.omars_gone.is_empty() && outcome.saras_gone.is_empty());
    assert_eq!(table_names(&room), ["people", "articles", "tags"]);

    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    assert_eq!(table_names(&room), ["people", "posts"]);
    room.sara.send("redo", json!({})).expect("a redo");
    room.settle();
    assert_eq!(table_names(&room), ["people", "articles", "tags"]);
}

#[test]
fn a_patch_whose_listed_changes_are_others_by_now_is_not_sent() {
    let mut room = Room::new();
    let seen = review(&mut room.sara);
    room.omar.step(rename("posts", "texts"));
    room.settle();
    let failure = apply(&mut room.sara, &seen).expect_err("it is another change now");
    assert_eq!(failure["code"], "conflict");
    assert!(room.sara.sent.is_empty());
    assert!(!room.sara.history().can_undo);
    assert_eq!(table_names(&room), ["users", "texts"]);

    let seen_anew = review(&mut room.sara);
    apply(&mut room.sara, &seen_anew).expect("what the new review shows");
    room.settle();
    assert_eq!(table_names(&room), ["users", "articles", "tags"]);
}

// AC: AI-07.4
#[test]
fn an_applied_patch_is_the_same_step_after_others_came_before_it_and_through_undo_and_redo() {
    let mut room = Room::new();
    let seen = review(&mut room.sara);
    // The server has Omar's change first, so Sara's core runs hers again.
    room.omar.step(rename("users", "people"));
    apply(&mut room.sara, &seen).expect("the patch runs");
    let step = room.sara.history().undo_step;
    assert!(step.is_some());
    room.settle();
    assert_eq!(room.sara.history().undo_step, step);
    room.sara.send("undo", json!({})).expect("an undo");
    assert_eq!(room.sara.history().redo_step, step);
    room.settle();
    room.sara.send("redo", json!({})).expect("a redo");
    room.settle();
    assert_eq!(room.sara.history().undo_step, step);

    // Undo that somebody else's change refuses takes it out of the history.
    room.omar.step(rename("posts", "texts"));
    room.settle();
    room.sara.send("undo", json!({})).expect_err("it stays");
    let history = room.sara.history();
    assert_eq!((history.undo_step, history.redo_step), (None, None));
}

// AC: RT-05.5
#[test]
fn a_reviewed_patch_stays_whole_once_somebody_changed_part_of_it() {
    let mut room = Room::new();
    let seen = review(&mut room.sara);
    apply(&mut room.sara, &seen).expect("the patch runs");
    room.settle();
    room.omar.step(rename("posts", "texts"));
    room.settle();
    let failure = room.sara.send("undo", json!({})).expect_err("it stays");
    assert_eq!(failure["code"], "conflict");
    assert_eq!(failure["details"]["whole"], "step");
    assert_eq!(failure["details"]["user_id"], "omar");
    assert!(room.sara.sent.is_empty());
    assert_eq!(table_names(&room), ["users", "texts", "tags"]);
}

#[test]
fn who_can_only_view_applies_no_reviewed_patch() {
    let mut room = Room::new();
    let seen = review(&mut room.sara);
    let access = json!({ "revision": 7, "access": "view" });
    room.sara.send("live.start", access).expect("a new level");
    // Refused for the level, whatever the digest is.
    for digest in [seen["digest"].clone(), json!("another")] {
        let mut other = seen.clone();
        other["digest"] = digest;
        let failure = apply(&mut room.sara, &other).expect_err("refused");
        assert_eq!(failure["code"], "unsupported");
    }
    assert!(room.sara.sent.is_empty());
}
