//! The lock of a diagram (DM-12): what a locked one refuses, and that locking is no undo step. A live
//! document has its tests in `live/diagram_lock_tests.rs`.

use serde_json::{Value, json};

use super::own_undo_tests::SharedDiagram;
use crate::file_format::write_document;

fn lock(is_locked: bool) -> Value {
    json!([{ "op": "diagram.lock", "locked": is_locked }])
}

fn rename_users(name: &str) -> Value {
    json!([{ "op": "table.update", "id": "users", "set": { "name": name } }])
}

impl SharedDiagram {
    /// The result of a request that has to work.
    fn result(&mut self, request_type: &str, payload: Value) -> Value {
        let answer = self.send(request_type, payload).pop().expect("an answer");
        assert_eq!(answer["ok"], true, "{request_type}: {answer}");
        answer["result"].clone()
    }

    /// Sends a request that the lock refuses, which announces and changes nothing.
    fn refuse(&mut self, request_type: &str, payload: Value) {
        let before = self.file();
        let context = format!("{request_type} {payload}");
        let messages = self.send(request_type, payload);
        let [answer] = &messages[..] else {
            panic!("{context}: {messages:?}");
        };
        let error = json!({ "code": "locked", "message": "This diagram is locked." });
        assert_eq!(answer["error"], error, "{context}");
        assert_eq!(self.file(), before, "{context}");
    }

    #[cfg(feature = "live")]
    fn refuse_batch(&mut self, operations: Value) {
        let payload = json!({ "label": "Edit", "merge_key": null, "ops": operations });
        self.refuse("apply", payload);
    }

    /// The file as it would be saved, with the time of its last change.
    fn file(&mut self) -> Value {
        let payload = json!({ "format": "dbtablesketch", "mark_saved": false });
        self.result("serialize", payload)["bytes"].clone()
    }

    fn is_locked(&mut self) -> bool {
        self.diagram().settings.locked
    }
}

// AC: DM-12.2
#[cfg(feature = "live")]
#[test]
fn a_locked_diagram_refuses_every_operation_but_the_one_that_unlocks() {
    use std::collections::BTreeSet;

    use crate::live::live_document_tests::batches;
    use crate::operations::OPERATION_TYPES;

    let mut names = BTreeSet::new();
    for operations in batches() {
        // It is a batch that the open diagram takes while it is not locked.
        SharedDiagram::new().apply(operations.clone());
        for operation in operations.as_array().expect("a list") {
            names.insert(operation["op"].as_str().expect("a name").to_string());
        }
        if operations == lock(true) {
            continue;
        }
        let mut shared = SharedDiagram::new();
        shared.apply(lock(true));
        shared.refuse_batch(operations.clone());
        let mut with_unlock = lock(false).as_array().expect("a list").clone();
        with_unlock.extend(operations.as_array().expect("a list").clone());
        shared.refuse_batch(json!(with_unlock));
        with_unlock.rotate_left(1);
        shared.refuse_batch(json!(with_unlock));
    }
    // An operation without an example here is not known to be refused.
    let every_name: BTreeSet<String> = OPERATION_TYPES.map(str::to_string).into();
    assert_eq!(names, every_name);
}

// AC: DM-12.2
#[test]
fn a_locked_diagram_refuses_every_other_request_that_changes_it() {
    let mut shared = SharedDiagram::new();
    shared.apply(rename_users("people"));
    shared.apply(rename_users("persons"));
    shared.undo();
    shared.apply(lock(true));
    let add_table = json!([{ "op": "table.add", "table": { "id": "tags", "name": "tags" } }]);
    let edit = json!({ "changes": [], "editor_revision": 1, "snap_step": null });
    for (request_type, payload) in [
        ("undo", json!({})),
        ("redo", json!({})),
        (
            "layout.auto",
            json!({ "scope": "all", "label": "Reset", "snap_step": null }),
        ),
        ("patch.apply", json!({ "ops": add_table, "label": "Link" })),
        (
            "patch.apply",
            json!({ "ops": add_table, "label": "Apply", "digest": "seen" }),
        ),
        (
            "import.apply",
            json!({ "import_id": "one", "on_conflict": "keep_both" }),
        ),
        ("dbml.edit", edit),
        ("dbml.format", json!({ "editor_revision": 1 })),
    ] {
        shared.refuse(request_type, payload);
    }
}

// AC: DM-12.2
#[test]
fn what_only_reads_a_locked_diagram_goes_on() {
    let mut shared = SharedDiagram::new();
    shared.apply(lock(true));
    let before = shared.file();
    let add_table = json!([{ "op": "table.add", "table": { "id": "tags", "name": "tags" } }]);
    let review = shared.result(
        "patch.review",
        json!({ "ops": add_table, "snap_step": null }),
    );
    assert_eq!(review["added"].as_array().map(Vec::len), Some(1));
    let found = shared.result("search", json!({ "query": "users", "limit": 5 }));
    assert!(!found["matches"].as_array().expect("matches").is_empty());
    let summary = shared.result("diagram.summary", json!({}));
    assert_eq!(summary["locked"], true);
    assert_eq!(summary["read_only"], false);
    shared.result("validate", json!({}));
    assert_eq!(shared.file(), before);
}

// AC: DM-12.4
#[test]
fn locking_is_no_undo_step_and_the_history_works_again_after_unlocking() {
    let mut shared = SharedDiagram::new();
    let start = shared.diagram();
    shared.apply(rename_users("people"));
    let first = shared.diagram();
    shared.apply(rename_users("persons"));
    let second = shared.diagram();
    shared.undo();
    let status = shared.status();
    shared.apply(lock(true));
    assert!(shared.is_locked());
    assert_eq!(shared.status(), status);
    shared.apply(lock(false));
    assert_eq!(shared.status(), status);
    assert!(!shared.is_locked());

    shared.redo();
    assert_eq!(shared.diagram(), second);
    shared.undo();
    assert_eq!(shared.diagram(), first);
    shared.undo();
    assert_eq!(shared.diagram(), start);
}

// AC: DM-12.4
#[test]
fn a_step_that_came_with_the_lock_goes_back_without_it() {
    let mut shared = SharedDiagram::new();
    let mut operations = rename_users("people").as_array().expect("a list").clone();
    operations.push(json!({ "op": "settings.update", "set": { "comments_collapsed": true } }));
    operations.push(json!({ "op": "diagram.lock", "locked": true }));
    shared.apply(json!(operations));
    assert!(shared.is_locked());
    shared.apply(lock(false));
    shared.undo();
    assert_eq!(shared.table("users").name, "users");
    assert!(!shared.is_locked());
    shared.redo();
    assert_eq!(shared.table("users").name, "people");
    assert!(!shared.is_locked());
}

// AC: DM-12.4
#[test]
fn a_document_that_was_locked_is_unlocked_in_the_place_of_another() {
    let mut shared = SharedDiagram::new();
    let mut version = shared.diagram();
    version.name = "First version".to_string();
    version.settings.locked = true;
    let replace = json!([{ "op": "document.replace", "json": write_document(&version) }]);
    shared.apply(replace);
    assert_eq!(shared.diagram().name, "First version");
    assert!(!shared.is_locked());
    shared.undo();
    assert!(!shared.is_locked());
    shared.redo();
    assert_eq!(shared.diagram().name, "First version");
    assert!(!shared.is_locked());
}

// AC: DM-12.4
#[test]
fn a_revert_of_the_settings_neither_locks_nor_needs_to_know_of_the_lock() {
    let mut shared = SharedDiagram::new();
    let after = json!(shared.diagram().settings);
    let mut before = after.clone();
    before["comments_collapsed"] = json!(true);
    before["locked"] = json!(true);
    let mut older = after.clone();
    older.as_object_mut().expect("fields").remove("locked");
    let revert = json!([{ "op": "changes.revert", "mode": "fields", "changes": [{
        "kind": "diagram", "id": "diagram", "field": "settings", "before": before, "after": older,
    }] }]);
    shared.apply(revert);
    let settings = shared.diagram().settings;
    assert!(settings.comments_collapsed);
    assert!(!settings.locked);
}

// AC: DM-12.1
#[test]
fn locking_is_a_change_to_save_and_nothing_when_it_is_so_already() {
    let mut shared = SharedDiagram::new();
    let payload = |is_locked: bool| json!({ "label": "Lock diagram", "merge_key": null, "ops": lock(is_locked) });
    assert_eq!(shared.send("apply", payload(false)).len(), 1);

    let messages = shared.send("apply", payload(true));
    let events: Vec<Option<&str>> = messages.iter().map(|one| one["event"].as_str()).collect();
    assert_eq!(
        events,
        [Some("changed"), Some("history"), Some("dirty"), None]
    );
    assert_eq!(messages[0]["payload"]["ids"], json!(["diagram"]));
    assert_eq!(messages[2]["payload"]["dirty"], true);
    assert_eq!(
        shared.send("apply", payload(true)).len(),
        1,
        "it is locked already"
    );

    let wrong = json!({ "label": "Lock diagram", "merge_key": null,
        "ops": [{ "op": "diagram.lock", "locked": "yes" }] });
    let answer = shared.send("apply", wrong).pop().expect("an answer");
    assert_eq!(answer["error"]["code"], "invalid_op");
    assert!(shared.is_locked());

    let settings = json!([{ "op": "settings.update", "set": { "locked": false } }]);
    shared.apply(lock(false));
    let payload = json!({ "label": "Edit", "merge_key": null, "ops": settings });
    let answer = shared.send("apply", payload).pop().expect("an answer");
    assert_eq!(
        answer["error"]["code"], "invalid_op",
        "only diagram.lock sets it"
    );
}

// AC: DM-12.4
#[test]
fn a_lock_of_somebody_else_leaves_ones_own_steps_as_they_are() {
    let mut shared = SharedDiagram::new();
    let start = shared.diagram();
    let mut version = start.clone();
    version.name = "First version".to_string();
    // Any change of somebody else's would keep this step from going back.
    let replace = json!([{ "op": "document.replace", "json": write_document(&version) }]);
    shared.apply(replace);
    shared.omar_applies(lock(true));
    let refused = shared.other_applies("omar", rename_users("people"));
    assert_eq!(json!(refused.expect_err("it is locked").code), "locked");
    shared.refuse("undo", json!({}));
    shared.omar_applies(lock(false));
    shared.undo();
    assert_eq!(shared.diagram(), start);
}
