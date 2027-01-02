//! Changes of the whole diagram that meet somebody else's change (RT-01.7): an import, a dialect
//! change and Reset all positions, each sent before and after what the other one did.

use serde_json::{Value, json};

use super::live_session_tests::{Outcome, Room};
use super::simulated_network::Editor;
use crate::model::{Diagram, Dialect};

/// What the server had in the end, and what came of both changes.
struct Meeting {
    room: Room,
    outcome: Outcome,
}

impl Meeting {
    fn diagram(&self) -> &Diagram {
        self.room.diagram()
    }

    fn has_column(&self, id: &str) -> bool {
        let mut tables = self.diagram().schema.tables.iter();
        tables.any(|table| table.columns.iter().any(|column| column.id == id))
    }

    fn has_table(&self, name: &str) -> bool {
        let mut tables = self.diagram().schema.tables.iter();
        tables.any(|table| table.name == name)
    }

    /// Both changes ran, and each of the two told the other in one batch.
    fn require_both(&self) {
        assert!(self.outcome.omars_gone.is_empty());
        assert!(self.outcome.saras_gone.is_empty());
        self.require_types(["batch", "batch"]);
    }

    /// Sara's change came too late: nothing of it is there, and she is told why and by whom.
    fn require_refused(&self) {
        self.require_types(["batch", "refused"]);
        assert!(self.outcome.omars_gone.is_empty());
        let [gone] = self.outcome.saras_gone.as_slice() else {
            panic!("one change is gone: {:?}", self.outcome.saras_gone);
        };
        assert_eq!(gone["code"], "not_found");
        assert_eq!(gone["details"]["user_id"], "omar");
        assert!(gone["message"].as_str().is_some_and(|why| !why.is_empty()));
    }

    fn require_types(&self, expected: [&str; 2]) {
        let messages = self.outcome.messages.iter();
        let types: Vec<&Value> = messages.map(|message| &message["type"]).collect();
        assert_eq!(types, expected, "{:?}", self.outcome.messages);
    }
}

/// Makes both changes at the same moment in a new diagram. The server takes the first one first, and
/// every copy ends equal.
fn meet(first: impl FnOnce(&mut Editor), second: impl FnOnce(&mut Editor)) -> Meeting {
    let mut room = Room::new();
    first(&mut room.omar);
    second(&mut room.sara);
    let outcome = room.settle();
    Meeting { room, outcome }
}

fn add_column(editor: &mut Editor) {
    editor.step(
        json!([{ "op": "column.add", "table_id": "posts", "index": 1,
        "column": { "id": "added", "name": "added" } }]),
    );
}

fn delete_users(editor: &mut Editor) {
    editor.step(json!([{ "op": "table.delete", "id": "users" }]));
}

fn change_dialect(editor: &mut Editor) {
    editor.step(json!([{ "op": "dialect.change", "dialect": "mysql" }]));
}

fn reset_positions(editor: &mut Editor) {
    let payload = json!({ "label": "Reset all positions", "scope": "all", "snap_step": null });
    editor.send("layout.auto", payload).expect("a layout");
}

/// Where a test puts the posts, far from where the layout does.
const POSTS_PLACE: (f64, f64) = (7_000.0, 9_000.0);

fn move_posts(editor: &mut Editor) {
    let (x, y) = POSTS_PLACE;
    editor.step(json!([{ "op": "layout.move", "moves": [{ "id": "posts", "x": x, "y": y }] }]));
}

// AC: RT-01.7
#[cfg(feature = "import")]
#[test]
fn an_import_and_somebody_elses_change_both_stay_or_the_later_one_is_refused() {
    // Its foreign key goes to a table that is in the diagram.
    let import = |editor: &mut Editor| {
        editor.import(
            "CREATE TABLE carts (id bigint PRIMARY KEY, \
             user_id bigint REFERENCES users (id));",
            "keep_both",
        );
    };
    for meeting in [meet(import, add_column), meet(add_column, import)] {
        meeting.require_both();
        assert!(meeting.has_table("carts") && meeting.has_column("added"));
        assert_eq!(meeting.diagram().schema.relationships.len(), 2);
    }

    let meeting = meet(import, delete_users);
    meeting.require_both();
    assert!(meeting.has_table("carts") && !meeting.has_table("users"));
    let meeting = meet(delete_users, import);
    meeting.require_refused();
    assert!(!meeting.has_table("carts") && !meeting.has_table("users"));
}

// AC: RT-01.7
#[test]
fn a_dialect_change_and_somebody_elses_change_both_stay() {
    for meeting in [
        meet(change_dialect, add_column),
        meet(add_column, change_dialect),
    ] {
        meeting.require_both();
        assert_eq!(meeting.diagram().dialect, Dialect::Mysql);
        assert!(meeting.has_column("added"));
    }
    for meeting in [
        meet(change_dialect, delete_users),
        meet(delete_users, change_dialect),
    ] {
        meeting.require_both();
        assert_eq!(meeting.diagram().dialect, Dialect::Mysql);
        assert!(!meeting.has_table("users"));
    }
}

// AC: RT-01.7
#[test]
fn reset_positions_and_somebody_elses_change_both_stay_or_the_later_one_is_refused() {
    let place_of_posts = |meeting: &Meeting| {
        let place = &meeting.diagram().layout.tables["posts"];
        (place.x, place.y)
    };
    let meeting = meet(reset_positions, move_posts);
    meeting.require_both();
    assert_eq!(place_of_posts(&meeting), POSTS_PLACE);
    let meeting = meet(move_posts, reset_positions);
    meeting.require_both();
    assert_ne!(place_of_posts(&meeting), POSTS_PLACE);

    let meeting = meet(reset_positions, delete_users);
    meeting.require_both();
    assert!(!meeting.has_table("users"));
    let meeting = meet(delete_users, reset_positions);
    meeting.require_refused();
    assert!(!meeting.has_table("users"));
}

/// The objects and places of an editor's diagram, with each id an import made named by its number.
#[cfg(feature = "import")]
fn objects_after_import(editor: &mut Editor, created_ids: &[String]) -> Value {
    let mut text = editor.document_json();
    for (number, id) in created_ids.iter().enumerate() {
        text = text.replace(id.as_str(), &format!("created {number}"));
    }
    let document: Value = serde_json::from_str(&text).expect("the document is JSON");
    json!({ "schema": document["schema"], "layout": document["layout"] })
}

// AC: RT-01.7
#[cfg(feature = "import")]
#[test]
fn an_import_sent_as_text_gives_the_objects_of_the_typed_paste() {
    let sql = "CREATE TYPE size AS ENUM ('s', 'm'); \
         CREATE TABLE users (id bigint PRIMARY KEY, size size NOT NULL DEFAULT 's', \
         born date, score numeric(10, 2) DEFAULT 1.5 CHECK (score > 0)); \
         CREATE TABLE carts (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, \
         user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE, \
         note varchar(40) DEFAULT 'it''s', UNIQUE (user_id, note)); \
         CREATE INDEX by_user ON carts (user_id DESC); \
         COMMENT ON TABLE carts IS 'What they buy';";
    for on_conflict in ["keep_both", "override"] {
        let mut room = Room::new();
        // Without a connection the import takes the parsed objects as they are.
        let mut alone = Editor::alone("nobody", 3, room.diagram().clone());
        let typed_ids = alone.import(sql, on_conflict);
        let sent_ids = room.sara.import(sql, on_conflict);
        assert!(!typed_ids.is_empty());
        assert_eq!(sent_ids.len(), typed_ids.len(), "{on_conflict}");
        room.settle();
        assert_eq!(
            objects_after_import(&mut room.omar, &sent_ids),
            objects_after_import(&mut alone, &typed_ids),
            "{on_conflict}"
        );
    }
}
