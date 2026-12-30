//! Two editors and the server, with the messages held back so that changes meet (RT-01.3 to
//! RT-01.6), and what a live document does to the requests of one editor.

use serde_json::{Value, json};

use super::simulated_network::{Editor, Server};
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::editing::changes_tests::diagram;
use crate::file_format::write_document;
use crate::model::{Column, Diagram};
use crate::session::OpenDocument;

/// Omar and Sara in one diagram.
pub(super) struct Room {
    server: Server,
    pub(super) omar: Editor,
    pub(super) sara: Editor,
}

/// What came of the batches that were on their way.
#[derive(Default)]
pub(super) struct Outcome {
    /// The server's messages, in order.
    pub(super) messages: Vec<Value>,
    pub(super) omars_gone: Vec<Value>,
    pub(super) saras_gone: Vec<Value>,
}

impl Room {
    pub(super) fn new() -> Self {
        let server = Server::new(diagram());
        Self {
            omar: Editor::new("omar", 1, &server),
            sara: Editor::new("sara", 2, &server),
            server,
        }
    }

    /// Lets the server take all of Omar's batches, then all of Sara's, and hands the answers out
    /// only then. So what both sent was made at the same moment, and Sara's came last.
    pub(super) fn settle(&mut self) -> Outcome {
        let mut outcome = Outcome::default();
        let mut answers = Vec::new();
        for text in std::mem::take(&mut self.omar.sent) {
            answers.push((true, self.server.accept("omar", &text)));
        }
        for text in std::mem::take(&mut self.sara.sent) {
            answers.push((false, self.server.accept("sara", &text)));
        }
        for (is_omars, answer) in answers {
            let text = answer.text();
            let is_for_all = matches!(answer, super::simulated_network::Answer::Everybody(_));
            if is_for_all || is_omars {
                outcome.omars_gone.extend(self.omar.receive(text));
            }
            if is_for_all || !is_omars {
                outcome.saras_gone.extend(self.sara.receive(text));
            }
            let message = serde_json::from_str(text).expect("a message");
            outcome.messages.push(message);
        }
        self.require_equal();
        outcome
    }

    /// A batch that the server makes for one of them, as an applied proposal is. Nobody has it yet.
    pub(super) fn make_on_server(
        &mut self,
        user_id: &str,
        batch_id: &str,
        operations: &Value,
    ) -> String {
        let batch = json!({ "type": "batch", "batch_id": batch_id, "created_ids": [],
            "base_revision": self.server.document.revision(), "operations": operations });
        let answer = self.server.accept(user_id, &batch.to_string());
        answer.text().to_string()
    }

    fn require_equal(&mut self) {
        let expected = self.server.document.to_json();
        assert_eq!(self.omar.document_json(), expected);
        assert_eq!(self.sara.document_json(), expected);
        assert!(self.omar.is_saved() && self.sara.is_saved());
    }

    pub(super) fn diagram(&self) -> &Diagram {
        self.server.document.diagram()
    }

    fn column(&self, id: &str) -> &Column {
        let tables = self.diagram().schema.tables.iter();
        let mut columns = tables.flat_map(|table| &table.columns);
        columns.find(|column| column.id == id).expect("the column")
    }
}

fn update(kind: &str, id: &str, set: Value) -> Value {
    json!([{ "op": format!("{kind}.update"), "id": id, "set": set }])
}

fn column_type(name: &str) -> Value {
    json!({ "type": { "name": name, "params": [], "array_dims": 0 } })
}

fn add_column(id: &str) -> Value {
    json!([{ "op": "column.add", "table_id": "users", "index": 2,
        "column": { "id": id, "name": id } }])
}

// AC: RT-01.3
#[test]
fn different_fields_of_one_column_both_stay() {
    let mut room = Room::new();
    room.omar
        .step(update("column", "posts-user", json!({ "name": "author" })));
    room.sara
        .step(update("column", "posts-user", column_type("text")));
    let outcome = room.settle();
    let column = room.column("posts-user");
    assert_eq!(column.name, "author");
    assert_eq!(json!(column.column_type)["name"], "text");
    assert_eq!(outcome.messages[1]["replaced"], json!([]));
}

// AC: RT-01.3
#[test]
fn two_columns_added_at_one_place_both_stay() {
    let mut room = Room::new();
    room.omar.step(add_column("omars"));
    room.sara.step(add_column("saras"));
    let outcome = room.settle();
    assert!(outcome.saras_gone.is_empty());
    let columns = room.diagram().schema.tables[0].columns.iter();
    let ids: Vec<&str> = columns.map(|column| column.id.as_str()).collect();
    assert_eq!(ids, ["users-id", "users-mood", "saras", "omars"]);
}

/// `patch.apply` refuses such fields (AL-03.3); an editor of another version is not refused for them.
#[test]
fn a_batch_with_fields_nobody_knows_is_read_as_before() {
    let mut room = Room::new();
    room.omar
        .step(json!([{ "op": "layout.move", "speed": "slow",
        "moves": [{ "id": "users", "x": 10, "y": 6, "width": 300 }] }]));
    let outcome = room.settle();
    assert!(outcome.omars_gone.is_empty() && outcome.saras_gone.is_empty());
    assert_eq!(room.diagram().layout.tables["users"].x, 10.0);
}

// AC: RT-01.4
#[test]
fn the_same_field_keeps_the_last_value_and_names_whose_went() {
    let mut room = Room::new();
    room.omar
        .step(update("column", "posts-user", column_type("text")));
    room.sara
        .step(update("column", "posts-user", column_type("uuid")));
    let outcome = room.settle();
    let type_name = |room: &Room| json!(room.column("posts-user").column_type)["name"].clone();
    assert_eq!(type_name(&room), "uuid");
    let replaced = json!([{ "user_id": "omar", "id": "posts-user", "field": "type" }]);
    assert_eq!(outcome.messages[1]["replaced"], replaced);

    // Her step ran behind his, so undoing it gives his value back.
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    assert_eq!(type_name(&room), "text");

    room.sara
        .step(update("column", "posts-user", column_type("uuid")));
    let outcome = room.settle();
    assert_eq!(
        outcome.messages[0]["replaced"],
        json!([]),
        "she had his change"
    );

    let move_users =
        |x: u64| json!([{ "op": "layout.move", "moves": [{ "id": "users", "x": x, "y": 6 }] }]);
    room.omar.step(move_users(10));
    room.sara.step(move_users(20));
    let outcome = room.settle();
    assert_eq!(outcome.messages[1]["replaced"], json!([]), "layout");
}

// AC: RT-01.5
#[test]
fn a_change_of_a_deleted_table_is_not_applied_and_names_who_deleted_it() {
    let mut room = Room::new();
    room.omar
        .step(json!([{ "op": "table.delete", "id": "users" }]));
    room.sara
        .step(update("column", "users-id", json!({ "name": "key" })));
    assert!(room.sara.history().can_undo);
    let outcome = room.settle();
    let [gone] = &outcome.saras_gone[..] else {
        panic!("one batch is gone: {:?}", outcome.saras_gone);
    };
    assert_eq!(gone["code"], "not_found");
    assert_eq!(gone["label"], "Edit");
    assert_eq!(gone["details"]["user_id"], "omar");
    assert_eq!(gone["details"]["id"], "users-id");
    assert!(!room.sara.history().can_undo, "her step is gone too");
    assert_eq!(outcome.messages[1]["code"], "not_found");
    assert_eq!(outcome.messages[1]["details"]["user_id"], "omar");
}

// AC: RT-01.5
#[test]
fn a_delete_takes_a_change_along_and_its_undo_brings_both_back() {
    let mut room = Room::new();
    room.omar
        .step(update("table", "users", json!({ "comment": "People" })));
    room.sara
        .step(json!([{ "op": "table.delete", "id": "users" }]));
    let outcome = room.settle();
    let replaced = json!([{ "user_id": "omar", "id": "users", "field": "comment" }]);
    assert_eq!(outcome.messages[1]["replaced"], replaced);
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    let tables = &room.diagram().schema.tables;
    assert_eq!(tables[0].comment, "People");
    assert_eq!(room.diagram().schema.relationships.len(), 1);
}

/// Lets Omar and Sara make changes that cannot both be, and gives what Sara is told.
fn second_of(omars: Value, saras: Value) -> Value {
    let mut room = Room::new();
    let before = room.diagram().clone();
    room.omar.step(omars.clone());
    room.sara.step(saras);
    let outcome = room.settle();
    assert_eq!(outcome.saras_gone.len(), 1);
    assert!(outcome.omars_gone.is_empty());
    assert!(!room.sara.history().can_undo);

    let mut alone = Server::new(before);
    let mut omar = Editor::new("omar", 1, &alone);
    omar.step(omars);
    alone.accept("omar", &omar.sent[0]);
    let mut expected = alone.document.diagram().clone();
    expected.meta = room.diagram().meta.clone();
    assert_eq!(*room.diagram(), expected, "only the first change is there");
    let gone = outcome.saras_gone[0].clone();
    assert_eq!(gone["code"], outcome.messages[1]["code"]);
    assert_eq!(gone["message"], outcome.messages[1]["message"]);
    gone
}

// AC: RT-01.6
#[test]
fn of_two_changes_that_break_a_rule_together_the_first_stays() {
    let key = |id: &str| update("column", id, json!({ "primary_key": true }));
    let gone = second_of(key("posts-id"), key("posts-user"));
    assert_eq!(gone["code"], "conflict");
    assert_eq!(gone["details"]["user_id"], "omar");

    let plain = &update("column", "users-mood", column_type("text"))[0];
    let set_default =
        json!({ "op": "column.update", "id": "users-mood", "set": { "default": null } });
    let deleted_enum = json!([set_default, plain, { "op": "enum.delete", "id": "mood" }]);
    let mood = json!({ "type": { "enum_id": "mood", "array_dims": 0 } });
    let gone = second_of(deleted_enum, update("column", "posts-user", mood));
    assert_eq!(gone["code"], "not_found");
    assert_eq!(gone["details"]["user_id"], "omar");

    let deleted_column = json!([{ "op": "column.delete", "id": "users-mood" }]);
    let relationship = json!([{ "op": "relationship.add", "relationship": {
        "id": "second", "kind": "many_to_one",
        "from": { "table_id": "posts", "column_ids": ["posts-id"] },
        "to": { "table_id": "users", "column_ids": ["users-mood"] } } }]);
    second_of(deleted_column, relationship);
}

// AC: RT-01.6
#[test]
fn two_tables_with_one_name_both_stay_and_are_issues_for_both() {
    let mut room = Room::new();
    let table = |id: &str| {
        json!([{ "op": "table.add", "table": { "id": id, "name": "tags",
            "columns": [{ "id": format!("{id}-id"), "name": "id" }] } }])
    };
    room.omar.step(table("omars"));
    room.sara.step(table("saras"));
    room.settle();
    for editor in [&mut room.omar, &mut room.sara] {
        let issues = editor.send("validate", json!({})).expect("the issues");
        let text = issues.to_string();
        assert!(text.contains("duplicate_table_name"), "{text}");
    }
}

#[test]
fn a_step_is_sent_at_once_and_its_confirmation_changes_nothing_on_the_canvas() {
    let mut room = Room::new();
    room.omar.step(add_column("omars"));
    assert_eq!(
        room.omar.event("live.waiting"),
        Some(&json!({ "count": 1, "has_unsent_code": false }))
    );
    assert!(!room.omar.is_saved());
    let sent: Value = serde_json::from_str(&room.omar.sent[0]).expect("a message");
    assert_eq!(sent["type"], "batch");
    assert_eq!(sent["base_revision"], 7);
    assert_eq!(sent["operations"], add_column("omars"));
    room.settle();
    let changed = room.omar.event("changed").expect("an event");
    assert_eq!(changed["ids"], json!([]));
    assert_eq!(
        room.omar.event("live.waiting"),
        Some(&json!({ "count": 0, "has_unsent_code": false }))
    );
    let changed = room.sara.event("changed").expect("an event");
    assert_eq!(changed["ids"], json!(["omars", "users"]));
    assert_eq!(room.sara.event("live.waiting"), None);
    assert_eq!(room.omar.diagram().meta.app_version, "9.9.9");
}

#[test]
fn waiting_batches_that_do_the_same_as_before_are_not_drawn_again() {
    let mut room = Room::new();
    room.sara
        .step(update("table", "posts", json!({ "comment": "Mine" })));
    room.omar
        .step(update("table", "users", json!({ "comment": "His" })));
    let answer = room.server.accept("omar", &room.omar.sent[0]);
    room.sara.receive(answer.text());
    let changed = room.sara.event("changed").expect("an event");
    assert_eq!(changed["ids"], json!(["users"]));
    assert_eq!(room.sara.event("live.waiting"), None, "one still waits");
}

#[test]
fn merged_steps_that_ran_again_are_undone_as_one() {
    let mut room = Room::new();
    let mut confirmed = update("table", "users", json!({ "comment": "a" }));
    room.sara.merged_step(confirmed.clone());
    room.settle();
    for comment in ["ab", "abc"] {
        confirmed[0]["set"]["comment"] = json!(comment);
        room.sara.merged_step(confirmed.clone());
    }
    room.omar
        .step(update("table", "users", json!({ "alias": "u" })));
    room.settle();
    assert_eq!(room.diagram().schema.tables[0].comment, "abc");
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    let table = &room.diagram().schema.tables[0];
    assert_eq!(table.comment, "");
    assert_eq!(table.alias.as_deref(), Some("u"));
    assert!(!room.sara.history().can_undo);
}

#[test]
fn a_waiting_undo_and_redo_run_again_and_go_on() {
    let mut room = Room::new();
    room.sara
        .step(update("table", "users", json!({ "comment": "Mine" })));
    room.sara.send("undo", json!({})).expect("an undo");
    let sent: Value = serde_json::from_str(&room.sara.sent[1]).expect("a message");
    assert_eq!(sent["operations"][0]["op"], "changes.revert");
    room.sara.send("redo", json!({})).expect("a redo");
    room.omar.step(add_column("omars"));
    let outcome = room.settle();
    assert!(outcome.saras_gone.is_empty(), "{:?}", outcome.saras_gone);
    assert_eq!(room.diagram().schema.tables[0].comment, "Mine");
    let history = room.sara.history();
    assert!(history.can_undo && !history.can_redo);
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    assert_eq!(room.diagram().schema.tables[0].comment, "");
    let history = room.sara.history();
    assert!(!history.can_undo && history.can_redo);
}

#[test]
fn a_refused_batch_goes_and_takes_along_what_was_made_on_top_of_it() {
    let mut room = Room::new();
    let before = room.sara.document_json();
    room.sara.step(
        json!([{ "op": "table.add", "table": { "id": "tags", "name": "tags",
        "columns": [{ "id": "tags-id", "name": "id" }] } }]),
    );
    room.sara
        .step(update("table", "tags", json!({ "comment": "Mine" })));
    let refused = Server::refuse(&room.sara.sent[0]);
    let gone = room.sara.receive(refused.text());
    let codes: Vec<&Value> = gone.iter().map(|gone| &gone["code"]).collect();
    assert_eq!(codes, ["forbidden", "not_found"]);
    assert_eq!(room.sara.document_json(), before);
    assert!(!room.sara.history().can_undo);
    assert_eq!(
        room.sara.event("live.waiting"),
        Some(&json!({ "count": 0, "has_unsent_code": false }))
    );
    // The server refuses the second one too, which she knows already.
    let refused = Server::refuse(&room.sara.sent[1]);
    assert!(room.sara.receive(refused.text()).is_empty());
}

#[test]
fn batches_made_without_a_connection_are_sent_when_it_is_back() {
    let mut room = Room::new();
    room.sara.step(add_column("saras"));
    room.sara.sent.clear();
    room.sara.send("live.stop", json!({})).expect("it stops");
    room.sara
        .step(update("table", "users", json!({ "comment": "Mine" })));
    assert!(room.sara.sent.is_empty());
    assert_eq!(
        room.sara.event("live.waiting"),
        Some(&json!({ "count": 2, "has_unsent_code": false }))
    );
    let waiting = room.sara.send("live.read_waiting", json!({}));
    let kept = waiting.expect("it reads")["changes"].clone();
    let other = json!({ "revision": 9, "access": "edit" });
    let failure = room.sara.send("live.start", other).expect_err("not there");
    assert_eq!(failure["code"], "conflict");

    room.omar.step(add_column("omars"));
    let answer = room
        .server
        .accept("omar", &room.omar.sent.pop_front().expect("a batch"));
    room.omar.receive(answer.text());
    room.sara.start();
    assert_eq!(room.sara.sent.len(), 2);
    // A draft keeps the very batches that are sent, with their names for a notice.
    for (kept, sent) in kept.as_array().expect("a list").iter().zip(&room.sara.sent) {
        let sent: Value = serde_json::from_str(sent).expect("a message");
        assert_eq!(kept["message"], sent);
        assert!(kept["label"].is_string());
    }
    assert_eq!(kept[1]["written_text"], "Mine");
    let missed = room.server.batches_after(room.sara.revision).to_vec();
    for message in &missed {
        room.sara.receive(message);
    }
    room.settle();
    assert_eq!(room.diagram().schema.tables[0].columns.len(), 4);
}

#[test]
fn an_answer_that_came_already_is_left_out_and_a_missing_batch_is_an_error() {
    let mut room = Room::new();
    room.omar.step(add_column("omars"));
    room.omar.step(add_column("omars-second"));
    let texts = std::mem::take(&mut room.omar.sent);
    let answers: Vec<_> = texts
        .iter()
        .map(|text| room.server.accept("omar", text))
        .collect();
    let second: Value = serde_json::from_str(answers[1].text()).expect("a message");
    let failure = room
        .sara
        .send("live.receive", json!({ "message": second }))
        .expect_err("the first is missing");
    assert_eq!(failure["code"], "conflict");
    for answer in answers.iter().chain(&answers) {
        room.sara.receive(answer.text());
        room.omar.receive(answer.text());
    }
    room.require_equal();
}

#[test]
fn who_can_only_view_changes_nothing_and_still_receives() {
    let mut room = Room::new();
    let access = json!({ "revision": 7, "access": "view" });
    room.sara.send("live.start", access).expect("a new level");
    for (request_type, payload) in [
        (
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": add_column("saras") }),
        ),
        ("undo", json!({})),
        ("dbml.edit", json!({ "changes": [], "editor_revision": 0 })),
    ] {
        let failure = room.sara.send(request_type, payload).expect_err("refused");
        assert_eq!(failure["code"], "unsupported");
    }
    room.omar.step(add_column("omars"));
    room.settle();
}

#[test]
fn an_undone_restore_is_sent_whole_and_never_over_somebody_elses_change() {
    let mut room = Room::new();
    let mut version = diagram();
    version.schema.notes.clear();
    version.layout.notes.clear();
    let restore = json!([{ "op": "document.replace", "json": write_document(&version) }]);
    room.sara.step(restore.clone());
    room.settle();
    assert!(room.diagram().schema.notes.is_empty());
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    assert_eq!(room.diagram().schema.notes.len(), 1);

    room.sara.step(restore);
    room.omar.step(add_column("omars"));
    room.settle();
    room.omar.step(add_column("omars-second"));
    room.settle();
    let failure = room.sara.send("undo", json!({})).expect_err("he went on");
    assert_eq!(failure["code"], "conflict");
    assert_eq!(failure["details"]["user_id"], "omar");
    assert_eq!(failure["details"]["whole"], "diagram");
}

#[test]
fn an_undo_says_which_relationships_stay_away() {
    let mut room = Room::new();
    room.sara
        .step(json!([{ "op": "relationship.delete", "id": "author" }]));
    room.sara
        .step(update("table", "users", json!({ "comment": "Mine" })));
    room.settle();
    room.omar
        .step(json!([{ "op": "table.delete", "id": "users" }]));
    room.settle();
    // Nothing is left of the step on the table.
    room.sara.send("undo", json!({})).expect_err("passed over");
    let answer = room.sara.send("undo", json!({}));
    let failure = answer.expect_err("the only relationship cannot come back");
    assert_eq!(failure["details"]["user_id"], "omar");

    let mut room = Room::new();
    room.sara
        .step(json!([{ "op": "objects.delete", "ids": ["posts", "note"] }]));
    room.settle();
    room.omar
        .step(json!([{ "op": "table.delete", "id": "users" }]));
    room.settle();
    let answer = room
        .sara
        .send("undo", json!({}))
        .expect("the rest comes back");
    assert_eq!(
        answer["not_restored"],
        json!([{ "id": "author", "name": null }])
    );
    room.settle();
}

#[cfg(feature = "import")]
#[test]
fn an_import_reaches_everybody_as_the_operations_that_ran() {
    let mut room = Room::new();
    room.omar.step(add_column("omars"));
    room.sara.import(
        "CREATE TYPE size AS ENUM ('s', 'm'); \
         CREATE TABLE users (id bigint PRIMARY KEY, size size NOT NULL DEFAULT 's'); \
         CREATE TABLE carts (id bigint PRIMARY KEY, user_id bigint REFERENCES users (id), \
         price numeric(10, 2) DEFAULT 1.5 CHECK (price > 0)); \
         CREATE INDEX by_user ON carts (user_id);",
        "keep_both",
    );
    let outcome = room.settle();
    assert!(outcome.saras_gone.is_empty(), "{:?}", outcome.saras_gone);
    assert_eq!(room.diagram().schema.tables.len(), 4);
    room.sara.send("undo", json!({})).expect("an undo");
    room.settle();
    assert_eq!(room.diagram().schema.tables.len(), 2);
}

#[test]
fn a_document_that_is_not_live_sends_nothing() {
    let mut core = Core::new("1.2.3");
    let mut environment = FixedEnvironment::new();
    core.state_for_tests().replace_document(Some(OpenDocument {
        diagram: diagram(),
        is_read_only: false,
    }));
    core.state_for_tests().take_events();
    let mut send = |request_type: &str, payload: Value| {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        core.handle_message(&request, &mut environment)
    };
    let step = json!({ "label": "Edit", "merge_key": null, "ops": add_column("mine") });
    let messages = send("apply", step);
    let events = messages
        .iter()
        .filter_map(|message| message["event"].as_str());
    assert!(!events.into_iter().any(|event| event.starts_with("live")));
    let refused = json!({ "message": { "type": "refused", "batch_id": "b", "code": "conflict",
        "message": "" } });
    let messages = send("live.receive", refused);
    assert_eq!(messages[0]["error"]["code"], "invalid_request");
    assert_eq!(send("live.stop", json!({}))[0]["ok"], true);
    let wrong = send("live.start", json!({ "revision": 1, "access": "owner" }));
    assert_eq!(wrong[0]["error"]["code"], "invalid_request");
    let open = core.state_for_tests().open.as_ref().expect("a diagram");
    assert_eq!(open.diagram.meta.app_version, "1.2.3");
}
