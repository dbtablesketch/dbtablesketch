//! Two editors with the code open and a server that reads it, with the messages held back so that
//! what both did meets (RT-06).

use serde_json::{Value, json};

use super::live_code_tests::{SHOP, diagram_with_text, read_beside};
use super::simulated_network::{Answer, Dice, Editor, Server};
use crate::dbml::differing_ids;
use crate::editing::changes_tests::diagram;
use crate::file_format::write_document;
use crate::model::{Diagram, Table};

/// Omar and Sara, both with the code open.
struct Room {
    server: Server,
    omar: Editor,
    sara: Editor,
}

/// The own batches that were gone.
#[derive(Debug, Default)]
struct Gone {
    omars: Vec<Value>,
    saras: Vec<Value>,
}

impl Room {
    fn new(diagram: Diagram) -> Self {
        let mut room = Self::with_closed_code(diagram);
        room.omar.open_code();
        room.sara.open_code();
        room
    }

    fn with_closed_code(diagram: Diagram) -> Self {
        let server = Server::new(diagram);
        Self {
            omar: Editor::new("omar", 1, &server),
            sara: Editor::new("sara", 2, &server),
            server,
        }
    }

    fn shop() -> Self {
        Self::new(diagram_with_text(SHOP))
    }

    /// Lets the server take what is on its way, Omar's first, and hands the answers out only then;
    /// again until nobody sends anything.
    fn exchange(&mut self) -> Gone {
        let mut gone = Gone::default();
        for _ in 0..20 {
            let mut answers = Vec::new();
            for text in std::mem::take(&mut self.omar.sent) {
                answers.push((true, self.server.accept("omar", &text)));
            }
            for text in std::mem::take(&mut self.sara.sent) {
                answers.push((false, self.server.accept("sara", &text)));
            }
            if answers.is_empty() {
                return gone;
            }
            for (is_omars, answer) in answers {
                let is_for_all = matches!(answer, Answer::Everybody(_));
                if is_for_all || is_omars {
                    gone.omars.extend(self.omar.receive(answer.text()));
                    self.omar.finish();
                }
                if is_for_all || !is_omars {
                    gone.saras.extend(self.sara.receive(answer.text()));
                    self.sara.finish();
                }
            }
        }
        panic!("they never stop sending");
    }

    /// Exchanges everything; then nothing is gone and all copies are equal.
    fn settle(&mut self) {
        let gone = self.exchange();
        assert!(gone.omars.is_empty() && gone.saras.is_empty(), "{gone:?}");
        self.require_equal("settled");
    }

    fn require_equal(&mut self, context: &str) {
        self.require_right_text(context);
        let expected = self.server.document.to_json();
        let text = self.text();
        for editor in [&mut self.omar, &mut self.sara] {
            assert_eq!(editor.document_json(), expected, "{context}");
            assert!(editor.is_saved(), "{context}");
            if editor.code.is_some() {
                assert_eq!(editor.code(), text, "{context}");
            }
        }
    }

    /// The server's text says what its diagram has.
    fn require_right_text(&self, context: &str) {
        let diagram = self.server.document.diagram();
        let Some(text) = &diagram.dbml_text else {
            return;
        };
        let read = read_beside(text, diagram);
        assert!(
            !read.has_errors(),
            "{context}: {:?}\n{text}",
            read.diagnostics
        );
        let differing = differing_ids(&read.schema, &diagram.schema);
        assert!(differing.is_empty(), "{context}: {differing:?}\n{text}");
    }

    /// The server's text, as an editor shows it.
    fn text(&self) -> String {
        let diagram = self.server.document.diagram();
        let kept = diagram.dbml_text.clone();
        kept.unwrap_or_else(|| crate::code_mode::shown_text(diagram))
    }

    fn table(&self, name: &str) -> &Table {
        let mut tables = self.server.document.diagram().schema.tables.iter();
        tables.find(|table| table.name == name).expect("the table")
    }

    fn rename(&self, old: &str, new: &str) -> Value {
        json!([{ "op": "table.update", "id": self.table(old).id, "set": { "name": new } }])
    }
}

const ITEMS_LINE: &str = "    item_id int [pk]\n";
const ORDERS_LINE: &str = "    customer_id   int    // the buyer\n";

fn events<'editor>(editor: &'editor Editor, name: &str) -> Vec<&'editor Value> {
    let events = editor.events.iter().filter(|event| event["event"] == name);
    events.map(|event| &event["payload"]).collect()
}

// AC: RT-06.1
#[test]
fn code_that_reads_reaches_the_other_and_its_answer_changes_nothing_here() {
    let mut room = Room::shop();
    let added = format!("{ITEMS_LINE}    total int // é\n\n\n");
    room.sara.type_over(ITEMS_LINE, &added);
    let sent: Value = serde_json::from_str(&room.sara.sent[0]).expect("a message");
    assert_eq!(sent["own_waiting"], json!([]));
    assert_eq!(sent["created_objects"][0]["name"], "items.total");
    assert_eq!(
        events(&room.sara, "live.waiting"),
        [&json!({ "count": 1, "has_unsent_code": false })]
    );
    let answer = room.server.accept("sara", &room.sara.sent[0]);
    room.sara.sent.clear();
    room.sara.receive(answer.text());
    assert!(events(&room.sara, "dbml.edits").is_empty());
    assert_eq!(events(&room.sara, "changed")[0]["ids"], json!([]));

    room.omar.receive(answer.text());
    let edits = events(&room.omar, "dbml.edits");
    assert_eq!(edits.len(), 1);
    assert_eq!(edits[0]["changes"].as_array().map(Vec::len), Some(1));
    let id = room.table("items").id.clone();
    let changed = events(&room.omar, "changed")[0]["ids"].to_string();
    assert!(changed.contains(&id), "{changed}");
    assert_eq!(room.text(), SHOP.replace(ITEMS_LINE, &added));
    room.omar.finish();
    room.sara.finish();
    room.settle();
}

// AC: RT-06.1
#[test]
fn a_new_table_stands_where_it_was_first_drawn() {
    let mut room = Room::shop();
    let block = "\nTable tags {\n    id int [pk]\n    order_id int [ref: > orders.id]\n}\n";
    room.sara.type_over("", block);
    let drawn = room.sara.diagram();
    room.settle();
    assert_eq!(room.sara.diagram().layout, drawn.layout);
    assert_eq!(room.sara.diagram().schema, drawn.schema);
}

// AC: RT-06.2
#[test]
fn code_with_errors_stays_here_while_both_go_on() {
    let mut room = Room::shop();
    let broken = format!("{ITEMS_LINE}    other int [ref: > parts.id]\n");
    room.sara.type_over(ITEMS_LINE, &broken);
    assert!(room.sara.sent.is_empty());
    assert_eq!(
        events(&room.sara, "live.waiting"),
        [&json!({ "count": 0, "has_unsent_code": true })]
    );
    assert!(!room.sara.is_saved());
    assert_eq!(room.exchange().omars.len(), 0);
    assert_eq!(room.omar.code(), SHOP);
    // Omar changes the schema, and she changes something that is no code.
    let moves = json!([{ "id": room.table("items").id, "x": 5, "y": 6 }]);
    room.sara
        .step(json!([{ "op": "layout.move", "moves": moves }]));
    let rename = room.rename("customers", "clients");
    room.omar.step(rename);
    room.exchange();
    let theirs = SHOP
        .replace("Table customers", "Table clients")
        .replace("> customers.id", "> clients.id")
        .replace("    customers  // first", "    clients  // first");
    assert_eq!(room.text(), theirs);
    assert_eq!(room.omar.code(), theirs);
    assert_eq!(room.sara.code(), theirs.replace(ITEMS_LINE, &broken));
    // The table comes, and all of it is sent.
    room.omar
        .type_over("", "\nTable parts {\n    id int [pk]\n}\n");
    room.settle();
    assert!(room.text().contains("ref: > parts.id"));
}

// AC: RT-06.2
#[test]
fn a_draft_gets_the_typed_code_with_the_text_it_was_typed_in() {
    let mut room = Room::shop();
    let read = |room: &mut Room| {
        let answer = room.sara.send("live.read_waiting", json!({}));
        answer.expect("it reads")["unsent_code"].clone()
    };
    assert_eq!(read(&mut room), Value::Null);
    let broken = format!("{ITEMS_LINE}    é😀 int [\n");
    room.sara.type_over(ITEMS_LINE, &broken);
    let rename = room.rename("customers", "clients");
    room.omar.step(rename);
    room.exchange();
    let unsent = read(&mut room);
    // The text of everybody, and only what is here alone beside it.
    assert_eq!(unsent["text"], room.text());
    let changes: Vec<crate::protocol::TextChange> =
        serde_json::from_value(unsent["changes"].clone()).expect("changes");
    let edit = crate::code_mode::TextEdit::from_changes(&room.text(), &changes);
    let code = edit.expect("an edit").apply(&room.text());
    assert_eq!(code, room.sara.code());
    room.sara.type_over("    é😀 int [\n", "    total int\n");
    room.settle();
    assert_eq!(read(&mut room), Value::Null);
}

// AC: RT-02.4
#[test]
fn a_place_in_the_code_is_found_in_the_servers_text() {
    let read = |editor: &mut Editor| {
        let answer = editor.send("live.read_code_edits", json!({}));
        answer.expect("it reads")
    };
    let is_edit_of = |answer: &Value, server_text: &str, code: &str| {
        let changes: Vec<crate::protocol::TextChange> =
            serde_json::from_value(answer["changes"].clone()).expect("changes");
        let edit = crate::code_mode::TextEdit::from_changes(server_text, &changes);
        assert_eq!(edit.expect("an edit").apply(server_text), code);
    };
    let mut room = Room::shop();
    let nothing_typed = read(&mut room.sara);
    assert_eq!(nothing_typed["changes"], json!([]));

    // One batch that waits, and behind it code with an error, which no batch has.
    let before = room.text();
    room.sara
        .type_over("", "\nTable parts {\n    id int [pk]\n}\n");
    room.sara
        .type_over(ITEMS_LINE, &format!("{ITEMS_LINE}    é😀 int [\n"));
    let waiting = read(&mut room.sara);
    assert_eq!(waiting["revision"], nothing_typed["revision"]);
    assert_ne!(waiting["text_revision"], nothing_typed["text_revision"]);
    is_edit_of(&waiting, &before, room.sara.code());
    // Reading changes nothing.
    assert_eq!(read(&mut room.sara), waiting);

    // Omar's change comes in below, and the batch is confirmed.
    let rename = room.rename("customers", "clients");
    room.omar.step(rename);
    room.exchange();
    let confirmed = read(&mut room.sara);
    assert_ne!(confirmed["revision"], waiting["revision"]);
    is_edit_of(&confirmed, &room.text(), room.sara.code());
}

// AC: RT-06.5
#[test]
fn each_change_on_the_canvas_reaches_the_code_of_who_is_typing() {
    let ids = |name: &str| {
        let shop = diagram_with_text(SHOP);
        let table = shop.schema.tables.iter().find(|table| table.name == name);
        let table = table.expect("the table").clone();
        let columns = table.columns.iter().map(|column| column.id.clone());
        (table.id, columns.collect::<Vec<_>>(), table.indexes)
    };
    let shop = diagram_with_text(SHOP);
    let (customers, customer_columns, indexes) = ids("customers");
    let (orders, order_columns, _) = ids("orders");
    let relationship = shop.schema.relationships[0].id.clone();
    let (state_enum, group) = (&shop.schema.enums[0], &shop.schema.groups[0].id);
    let note = &shop.schema.notes[0].id;
    let column =
        |set: Value| json!({ "op": "column.update", "id": customer_columns[2], "set": set });
    let operations = [
        json!({ "op": "table.update", "id": customers, "set": { "name": "clients" } }),
        json!({ "op": "table.update", "id": customers, "set": { "color": "#ff0000" } }),
        json!({ "op": "table.delete", "id": orders }),
        json!({ "op": "table.add", "table": { "id": "new", "name": "new",
            "columns": [{ "id": "new-id", "name": "id" }] } }),
        column(json!({ "name": "title" })),
        column(json!({ "type": { "name": "uuid", "params": [], "array_dims": 0 } })),
        column(json!({ "nullable": false })),
        column(json!({ "default": null })),
        column(json!({ "comment": "Other" })),
        json!({ "op": "column.add", "table_id": customers,
            "column": { "id": "added", "name": "added" } }),
        json!({ "op": "column.delete", "id": order_columns[1] }),
        json!({ "op": "index.delete", "id": indexes[0].id }),
        json!({ "op": "relationship.update", "id": relationship, "set": { "kind": "one_to_one" } }),
        json!({ "op": "relationship.delete", "id": relationship }),
        json!({ "op": "enum.update", "id": state_enum.id, "set": { "name": "progress" } }),
        json!({ "op": "group.update", "id": group, "set": { "name": "shop" } }),
        json!({ "op": "note.update", "id": note, "set": { "content": "Count them" } }),
        json!({ "op": "note.delete", "id": note }),
    ];
    for operation in operations {
        for is_broken in [false, true] {
            let mut room = Room::shop();
            let typed = if is_broken {
                "    typed int [\n"
            } else {
                "    typed int // é\n"
            };
            let line = format!("{ITEMS_LINE}{typed}");
            room.sara.type_over(ITEMS_LINE, &line);
            room.omar.step(json!([operation]));
            let gone = room.exchange();
            assert!(gone.saras.is_empty(), "{operation}: {gone:?}");
            if is_broken {
                assert_eq!(
                    room.sara.code(),
                    room.text().replace(ITEMS_LINE, &line),
                    "{operation}"
                );
                room.sara.type_over("typed int [", "typed int");
            }
            room.settle();
            assert!(room.text().contains("    typed int"), "{operation}");
            assert_ne!(room.text(), SHOP.replace(ITEMS_LINE, &line), "{operation}");
        }
    }
}

// AC: RT-06.3
#[test]
fn both_keep_what_they_typed_at_the_same_moment() {
    let mut room = Room::shop();
    room.omar.type_over("// The shop", "// Omar's shop");
    room.omar
        .type_over(ORDERS_LINE, &format!("{ORDERS_LINE}    his int\n"));
    room.sara
        .type_over(ORDERS_LINE, &format!("{ORDERS_LINE}    hers int // 😀\n"));
    room.sara.type_over("    hers int", "    hers bigint");
    room.settle();
    let both = format!("{ORDERS_LINE}    his int\n    hers bigint // 😀\n");
    let expected = SHOP
        .replace("// The shop", "// Omar's shop")
        .replace(ORDERS_LINE, &both);
    assert_eq!(room.text(), expected);
}

// AC: RT-06.4
#[test]
fn refused_code_stays_with_its_person_and_goes_once_it_is_mended() {
    let mut room = Room::shop();
    let table = room.table("items").id.clone();
    let typed = format!("{ORDERS_LINE}    item int [ref: > items.item_id]\n");
    room.sara.type_over(ORDERS_LINE, &typed);
    // Something else that she typed on top fits all the same.
    room.sara.type_over("// Remember", "// Remember this");
    room.omar
        .step(json!([{ "op": "table.delete", "id": table }]));
    let gone = room.exchange();
    let [gone] = &gone.saras[..] else {
        panic!("{gone:?}");
    };
    assert_eq!(gone["code"], "code_conflict");
    assert_eq!(gone["label"], "Edit code");
    assert_eq!(gone["is_code_kept"], true);
    assert_eq!(gone["details"]["user_id"], "omar");
    assert_eq!(gone["details"]["object"]["name"], "items");
    room.require_right_text("after the refusal");
    assert!(room.text().contains("// Remember this"));
    assert!(!room.text().contains("ref: > items"));
    assert!(
        room.sara
            .code()
            .contains("    item int [ref: > items.item_id]\n")
    );
    let schema = &room.server.document.diagram().schema;
    assert_eq!(&room.sara.diagram().schema, schema);
    assert!(!room.sara.is_saved() && !room.sara.history().can_undo);
    room.sara
        .type_over("    item int [ref: > items.item_id]\n", "    item int\n");
    room.settle();
    assert!(room.text().contains("    item int\n"));
}

// AC: RT-06.4
#[test]
fn a_type_that_both_replaced_waits_for_who_was_last() {
    let mut room = Room::shop();
    room.omar.type_over("varchar(80)", "citext");
    room.sara.type_over("varchar(80)", "text");
    let gone = room.exchange();
    assert_eq!(gone.saras.len(), 1, "{gone:?}");
    assert!(room.text().contains("email citext"));
    assert!(room.sara.code().contains("email text"));
    assert!(room.sara.sent.is_empty(), "nothing goes over his by itself");
    room.sara.type_over("email text", "email uuid");
    room.settle();
    assert!(room.text().contains("email uuid"));
}

// AC: RT-06.7
#[test]
fn an_undo_leaves_what_another_typed_in_the_same_table_since() {
    let mut room = Room::shop();
    room.sara
        .type_over(ORDERS_LINE, &format!("{ORDERS_LINE}    hers int // mine\n"));
    room.settle();
    room.omar
        .type_over("    id int [pk]\n", "    id int [pk]\n    his int // his\n");
    room.omar.type_over("// The shop", "// Our shop");
    room.settle();
    let after_omar = room.text();
    room.sara.send("undo", json!({})).expect("an undo");
    let sent: Value = serde_json::from_str(&room.sara.sent[0]).expect("a message");
    assert_eq!(sent["reverts"]["mode"], "fields");
    room.sara.finish();
    room.settle();
    assert_eq!(
        room.text(),
        after_omar.replace("    hers int // mine\n", "")
    );
    let names = room.table("orders").columns.iter();
    let names: Vec<&str> = names.map(|column| &*column.name).collect();
    assert_eq!(names, ["id", "his", "state", "customer_id"]);
    room.sara.send("redo", json!({})).expect("a redo");
    room.sara.finish();
    room.settle();
    assert_eq!(room.text(), after_omar);
}

// AC: RT-06.7
#[test]
fn an_undo_is_refused_when_another_typed_over_it() {
    let mut room = Room::shop();
    room.sara
        .type_over(ORDERS_LINE, &format!("{ORDERS_LINE}    hers int\n"));
    room.settle();
    room.omar.type_over("hers int", "hers text");
    room.settle();
    let before = room.text();
    let failure = room.sara.send("undo", json!({})).expect_err("typed over");
    assert_eq!(failure["code"], "conflict");
    assert_eq!(failure["details"]["user_id"], "omar");
    assert!(!room.sara.history().can_undo, "it is passed over");
    room.settle();
    assert_eq!(room.text(), before);
}

// AC: RT-06.7
#[test]
fn an_undo_that_leaves_an_error_is_refused_with_the_reason() {
    let mut room = Room::shop();
    room.sara
        .type_over("// Links", "Table tags {\n    id int [pk]\n}\n\n// Links");
    room.settle();
    // His column needs her table.
    let line = format!("{ORDERS_LINE}    tag_id int [ref: > tags.id]\n");
    room.omar.type_over(ORDERS_LINE, &line);
    room.settle();
    let before = room.text();
    room.sara.send("undo", json!({})).expect("it is sent");
    room.sara.finish();
    let gone = room.exchange();
    let [gone] = &gone.saras[..] else {
        panic!("{gone:?}");
    };
    assert_eq!(gone["code"], "code_conflict");
    assert_eq!(gone["is_code_kept"], Value::Null);
    let message = gone["details"]["diagnostics"][0]["message"].to_string();
    assert!(message.contains("tags"), "{message}");
    room.require_equal("after the refusal");
    assert_eq!(room.text(), before);
    assert!(!room.sara.history().can_undo);
}

// AC: RT-06.7
#[test]
fn a_deleted_table_comes_back_with_its_id_place_and_sample_data() {
    let mut room = Room::shop();
    let id = room.table("items").id.clone();
    let column_id = room.table("items").columns[0].id.clone();
    let moves = json!([{ "id": id, "x": 1234, "y": 567 }]);
    room.omar.step(json!([
        { "op": "layout.move", "moves": moves },
        { "op": "records.set", "table_id": id,
          "records": { "columns": [column_id], "rows": [[1], [2]] } },
    ]));
    room.settle();
    let (text, before) = (room.text(), room.server.document.diagram().clone());
    // The sample data has come into the block.
    let start = text.find("Table items {").expect("the block");
    let end = start + text[start..].find("\n}\n").expect("its end") + 3;
    room.sara.type_over(&text[start..end], "");
    room.settle();
    assert_eq!(room.server.document.diagram().schema.tables.len(), 2);
    room.sara.send("undo", json!({})).expect("an undo");
    room.sara.finish();
    room.settle();
    let after = room.server.document.diagram();
    assert_eq!(room.text(), text);
    assert_eq!(after.schema, before.schema);
    assert_eq!(after.layout, before.layout);
    room.sara.send("redo", json!({})).expect("a redo");
    room.sara.finish();
    room.settle();
    assert_eq!(room.server.document.diagram().schema.tables.len(), 2);
}

// AC: RT-06.7
#[test]
fn steps_of_code_and_canvas_go_back_one_by_one_beside_others() {
    let mut room = Room::shop();
    room.sara
        .type_over(ITEMS_LINE, &format!("{ITEMS_LINE}    first int\n"));
    room.sara.type_over("    first int", "    first bigint");
    room.settle();
    let rename = room.rename("customers", "clients");
    room.sara.step(rename);
    room.sara.finish();
    room.settle();
    room.sara.type_over(
        "// Paid and open ones",
        "Table extra {\n    id int\n}\n\n// Paid and open ones",
    );
    room.sara.type_over("// Remember", "// Remember it all");
    room.omar
        .type_over("// Links", "Table his {\n    id int\n}\n// Links");
    room.settle();
    for request in ["undo", "redo", "undo"] {
        let count = 4;
        for number in 0..count {
            room.sara
                .send(request, json!({}))
                .unwrap_or_else(|failure| panic!("{request} {number}: {failure}"));
            room.sara.finish();
            // Some of them wait together.
            if number % 2 == 1 {
                room.settle();
            }
        }
        let text = room.text();
        assert!(text.contains("Table his {"));
        let is_undone = request == "undo";
        assert_eq!(text.contains("first bigint"), !is_undone, "{text}");
        assert_eq!(text.contains("Table extra"), !is_undone, "{text}");
        assert_eq!(text.contains("Table customers"), is_undone, "{text}");
    }
    assert!(!room.sara.history().can_undo);
}

#[test]
fn closed_code_follows_without_a_reader() {
    let mut room = Room::with_closed_code(diagram_with_text(SHOP));
    room.omar.open_code();
    room.omar
        .type_over(ITEMS_LINE, &format!("{ITEMS_LINE}    more int\n"));
    let rename = room.rename("customers", "clients");
    room.sara.step(rename);
    assert!(!room.sara.wants_reading());
    for text in std::mem::take(&mut room.omar.sent) {
        let answer = room.server.accept("omar", &text);
        room.omar.receive(answer.text());
        room.sara.receive(answer.text());
        assert!(!room.sara.wants_reading());
    }
    for text in std::mem::take(&mut room.sara.sent) {
        let answer = room.server.accept("sara", &text);
        room.omar.receive(answer.text());
        room.sara.receive(answer.text());
        assert!(!room.sara.wants_reading());
    }
    room.settle();
}

#[test]
fn what_was_typed_and_drawn_without_a_connection_is_sent_later() {
    let mut room = Room::shop();
    let rename = room.rename("customers", "clients");
    room.sara.step(rename);
    room.sara.sent.clear();
    room.sara.send("live.stop", json!({})).expect("it stops");
    room.sara.finish();
    assert!(
        room.sara.code().contains("Table clients"),
        "it follows here"
    );
    room.sara
        .type_over(ITEMS_LINE, &format!("{ITEMS_LINE}    more int\n"));
    let table = room.table("orders").id.clone();
    room.sara
        .step(json!([{ "op": "table.update", "id": table, "set": { "name": "sales_orders" } }]));
    room.sara.finish();
    assert!(room.sara.code().contains("Table sales_orders"));
    assert!(room.sara.sent.is_empty());

    room.omar
        .type_over(ORDERS_LINE, &format!("{ORDERS_LINE}    his int\n"));
    room.omar.type_over("// The shop", "// Omar's");
    for text in std::mem::take(&mut room.omar.sent) {
        let answer = room.server.accept("omar", &text);
        room.omar.receive(answer.text());
        room.omar.finish();
    }
    room.sara.start();
    assert_eq!(room.sara.sent.len(), 3);
    for message in room.server.batches_after(room.sara.revision).to_vec() {
        assert!(room.sara.receive(&message).is_empty());
        room.sara.finish();
    }
    room.settle();
    for part in [
        "Table clients",
        "    more int",
        "Table sales_orders",
        "    his int",
    ] {
        assert!(room.text().contains(part), "{part}");
    }
}

#[test]
fn the_first_code_of_a_diagram_is_sent_again_without_a_word() {
    let mut room = Room::new(diagram());
    room.sara.type_over("", "\nTable hers {\n  id int\n}\n");
    room.omar
        .step(json!([{ "op": "table.update", "id": "posts", "set": { "name": "texts" } }]));
    room.settle();
    let text = room.text();
    assert!(
        text.contains("Table hers") && text.contains("texts"),
        "{text}"
    );
    assert!(room.server.document.diagram().dbml_text.is_some());

    // Both type the first code.
    let mut room = Room::new(diagram());
    room.omar.type_over("", "\nTable his {\n  id int\n}\n");
    room.sara.type_over("// Table teachers", "// Hers");
    room.settle();
    let text = room.text();
    assert!(text.contains("Table his") && text.contains("// Hers"));
}

#[test]
fn what_comes_before_an_own_document_without_a_text_still_has_its_text() {
    let mut version = diagram_with_text(SHOP);
    version.dbml_text = None;
    let replace = json!([{ "op": "document.replace", "json": write_document(&version) }]);
    let mut room = Room::shop();
    let rename = room.rename("customers", "clients");
    room.sara.step(rename);
    room.sara.step(replace.clone());
    room.sara.finish();
    room.omar.type_over("// The shop", "// Omar's shop");
    // His comes first, then hers one by one.
    room.settle();
    assert_eq!(room.server.document.diagram().dbml_text, None);

    // The text is there again when the server refuses the document.
    let mut room = Room::shop();
    room.sara.step(replace);
    room.sara.finish();
    let sent = room.sara.sent.pop_front().expect("the document");
    let gone = room.sara.receive(Server::refuse(&sent).text());
    assert_eq!(gone.len(), 1, "{gone:?}");
    room.sara.finish();
    room.settle();
    assert_eq!(room.text(), SHOP);
}

// AC: RT-06.3
#[test]
fn code_that_met_another_which_was_undone_ends_equal() {
    // The group and the note have no place yet, so the code of either gives them one.
    let mut room = Room::shop();
    room.omar.type_over("", "\nTable his {\n    id int\n}\n");
    room.omar.send("undo", json!({})).expect("an undo");
    room.omar.finish();
    room.sara.type_over("", "\nTable hers {\n    id int\n}\n");
    assert_eq!(room.omar.sent.len(), 2);
    room.settle();
    assert!(room.text().contains("Table hers"));
    assert!(!room.text().contains("Table his"));
}

#[test]
fn code_whose_place_is_never_told_is_not_sent_for_ever() {
    let mut room = Room::shop();
    room.sara
        .type_over(ITEMS_LINE, &format!("{ITEMS_LINE}    more int\n"));
    // A batch came in since she sent it, so another place can help.
    room.omar.type_over("// The shop", "// Omar's shop");
    let his = room.omar.sent.pop_front().expect("his code");
    let his = room.server.accept("omar", &his);
    room.omar.receive(his.text());
    room.sara.receive(his.text());
    let first = room.sara.sent.pop_front().expect("her code");
    let refusal = Server::refuse_place(&first);
    assert!(room.sara.receive(refusal.text()).is_empty());
    room.sara.finish();
    let second = room.sara.sent.pop_front().expect("it is sent again");
    let as_json = |text: &str| -> Value { serde_json::from_str(text).expect("a message") };
    let (first, second_try) = (as_json(&first), as_json(&second));
    assert_eq!(first["batch_id"], second_try["batch_id"]);
    assert_ne!(first["base_revision"], second_try["base_revision"]);
    // Nothing did since, so it stays with her as any refused code.
    let gone = room.sara.receive(Server::refuse_place(&second).text());
    room.sara.finish();
    assert!(room.sara.sent.is_empty());
    assert_eq!(gone.len(), 1, "{gone:?}");
    assert_eq!(gone[0]["code"], "code_conflict");
    assert_eq!(gone[0]["is_code_kept"], true);
    assert_eq!(gone[0]["details"]["can_be_sent_again"], Value::Null);
    assert!(room.sara.code().contains("    more int\n"));
    assert!(!room.text().contains("    more int\n"));
    // It goes with what she types next.
    room.sara.type_over("    more int\n", "    more bigint\n");
    room.settle();
    assert!(room.text().contains("    more bigint\n"));
}

#[test]
fn code_is_sent_again_once_a_batch_before_it_is_gone() {
    let mut room = Room::shop();
    room.sara
        .type_over(ITEMS_LINE, &format!("{ITEMS_LINE}    more int\n"));
    room.sara.type_over("// Remember", "// Remember this");
    let first = room.sara.sent.pop_front().expect("the first");
    let second = room.sara.sent.pop_front().expect("the second");
    // The server refuses the first, so it does not have the text that the second was typed in.
    let gone = room.sara.receive(Server::refuse(&first).text());
    assert_eq!(gone.len(), 1, "{gone:?}");
    let refusal = room.server.accept("sara", &second);
    let refused: Value = serde_json::from_str(refusal.text()).expect("a message");
    assert_eq!(refused["details"]["can_be_sent_again"], true);
    assert!(room.sara.receive(refusal.text()).is_empty());
    assert_eq!(room.sara.sent.len(), 1);
    assert!(room.exchange().saras.is_empty());
    assert!(room.text().contains("// Remember this"));
    assert!(!room.text().contains("    more int\n"));
    assert!(room.sara.code().contains("    more int\n"));
}

#[test]
fn code_typed_and_taken_away_again_leaves_a_diagram_without_a_text() {
    let mut room = Room::new(diagram());
    room.sara.type_over("", "Table broken {");
    room.sara.type_over("Table broken {", "");
    assert!(room.sara.sent.is_empty());
    assert!(room.sara.is_saved());
    room.omar
        .step(json!([{ "op": "table.update", "id": "posts", "set": { "name": "texts" } }]));
    room.settle();
    assert_eq!(room.server.document.diagram().dbml_text, None);
}

#[test]
fn a_text_that_is_behind_is_written_again_before_code_is_sent() {
    let mut document = diagram_with_text(SHOP);
    document.schema.tables[0].name = "clients".to_owned();
    let mut room = Room::new(document);
    assert_eq!(room.sara.code(), SHOP, "nobody writes it alone");
    let asked = room.omar.sent.pop_front().expect("a change of nothing");
    let answer = room.server.accept("omar", &asked);
    for editor in [&mut room.omar, &mut room.sara] {
        assert!(editor.receive(answer.text()).is_empty());
        assert_eq!(events(editor, "dbml.rewritten").len(), 1);
        editor.finish();
        assert!(!editor.history().can_undo);
    }
    room.settle();
    assert!(room.text().contains("Table clients"));
    room.sara.type_over(
        "  item_id int [pk, not null]\n",
        "  item_id int [pk, not null]\n  more int\n",
    );
    room.settle();
    assert_eq!(room.table("items").columns.len(), 2);
}

#[test]
fn a_restored_version_with_a_text_takes_the_place_of_all_code() {
    let mut version = diagram_with_text(SHOP);
    version.name = "Before".to_owned();
    let mut room = Room::shop();
    room.omar.type_over("// The shop", "// Later");
    room.settle();
    let later = room.text();
    room.sara
        .type_over(ITEMS_LINE, &format!("{ITEMS_LINE}    broken int [\n"));
    room.sara
        .step(json!([{ "op": "document.replace", "json": write_document(&version) }]));
    room.sara.finish();
    room.settle();
    assert_eq!(room.text(), SHOP);
    room.sara.send("undo", json!({})).expect("an undo");
    room.sara.finish();
    room.settle();
    assert_eq!(room.text(), later);
}

/// Types in a random line that is not in a block's head or end.
fn type_somewhere(dice: &mut Dice, editor: &mut Editor, number: usize) {
    let text = editor.code().to_owned();
    let lines: Vec<&str> = text.split_inclusive('\n').collect();
    let is_column = |line: &&&str| line.contains(" int") && text.matches(**line).count() == 1;
    let columns: Vec<&&str> = lines.iter().filter(is_column).collect();
    if columns.is_empty() || dice.is_one_in(4) {
        editor.type_over(
            "",
            &format!("\n// é {number}\nTable new_{number} {{\n  id int\n}}\n"),
        );
        return;
    }
    let line = columns[dice.below(columns.len())];
    let typed = match dice.below(4) {
        0 => format!("{line}    added_{number} int // 😀\n"),
        1 => format!("{line}\n    // remark {number}\n"),
        2 => String::new(),
        _ => line.replace(" int", " bigint"),
    };
    editor.type_over(line, &typed);
}

// AC: RT-06.3
#[test]
fn any_row_of_typing_drawing_and_undoing_ends_equal() {
    let mut sent_count = 0;
    for seed in 0..120 {
        let mut dice = Dice::new(seed);
        let mut room = Room::shop();
        for round in 0..4 {
            for (place, editor) in [&mut room.omar, &mut room.sara].into_iter().enumerate() {
                for step in 0..1 + dice.below(2) {
                    let number = round * 100 + place * 10 + step;
                    match dice.below(6) {
                        0 => {
                            let _ = editor.send("undo", json!({}));
                        }
                        1 => {
                            let _ = editor.send("redo", json!({}));
                        }
                        2 => {
                            let tables = editor.diagram().schema.tables;
                            let table = &tables[dice.below(tables.len())];
                            editor.step(json!([{ "op": "table.update", "id": table.id,
                                "set": { "name": format!("renamed_{number}") } }]));
                        }
                        _ => type_somewhere(&mut dice, editor, number),
                    }
                    editor.finish();
                    sent_count += editor.sent.len();
                }
            }
            room.exchange();
            room.require_right_text(&format!("seed {seed}, round {round}"));
        }
        // Whoever still has code of their own has the server's diagram under it.
        let schema = &room.server.document.diagram().schema;
        for editor in [&mut room.omar, &mut room.sara] {
            assert_eq!(&editor.diagram().schema, schema, "seed {seed}");
            if editor.is_saved() {
                let expected = room.server.document.to_json();
                assert_eq!(editor.document_json(), expected, "seed {seed}");
            }
        }
    }
    assert!(sent_count > 500, "{sent_count}");
}

#[test]
fn a_reading_on_its_way_counts_for_nothing_once_a_batch_came_in() {
    let mut room = Room::shop();
    room.omar.type_over("// The shop", "// Omar's shop");
    room.sara
        .type_over(ITEMS_LINE, &format!("{ITEMS_LINE}    broken int [\n"));
    let answer = room.server.accept("omar", &room.omar.sent[0]);
    room.omar.sent.clear();
    room.omar.receive(answer.text());
    // Hers is under way, as in a worker, when his comes.
    room.sara.start_typing("broken int [", "broken int");
    assert!(room.sara.wants_reading());
    room.sara.receive(answer.text());
    room.sara.finish();
    room.settle();
    assert!(room.text().contains("    broken int\n"));
    assert!(room.text().contains("// Omar's shop"));
}

fn lock(is_locked: bool) -> Value {
    json!([{ "op": "diagram.lock", "locked": is_locked }])
}

// AC: DM-12.6
#[test]
fn code_sent_at_the_moment_of_the_lock_is_not_applied_and_its_person_hears_of_it() {
    let mut room = Room::shop();
    let text = room.text();
    room.omar.step(lock(true));
    room.sara
        .type_over(ORDERS_LINE, &format!("{ORDERS_LINE}    hers int\n"));
    let gone = room.exchange();
    let [gone] = &gone.saras[..] else {
        panic!("{gone:?}");
    };
    assert_eq!(gone["code"], "locked");
    assert_eq!(gone["label"], "Edit code");
    let written_text = gone["written_text"].as_str().expect("what she typed");
    assert!(written_text.ends_with("hers int"), "{written_text}");
    assert_eq!(gone["details"]["user_id"], "omar");
    room.require_equal("after the lock");
    assert_eq!(room.text(), text);
    assert!(!room.sara.history().can_undo);
}

// AC: DM-12.6
#[test]
fn code_that_was_not_sent_yet_waits_until_the_diagram_is_unlocked() {
    let mut room = Room::shop();
    let typed = format!("{ORDERS_LINE}    hers int\n");
    room.sara.start_typing(ORDERS_LINE, &typed);
    room.omar.step(lock(true));
    let gone = room.exchange();
    assert!(gone.saras.is_empty(), "{gone:?}");
    assert!(room.sara.code().contains("    hers int\n"));
    assert!(room.sara.has_unsent_code());
    assert!(!room.text().contains("hers int"));
    let locked = room.server.document.diagram().clone();
    assert!(locked.settings.locked);
    assert_eq!(room.sara.diagram().schema, locked.schema);

    room.omar.step(lock(false));
    room.settle();
    assert!(room.text().contains("    hers int\n"));
    assert_eq!(room.table("orders").columns.len(), 4);
}
