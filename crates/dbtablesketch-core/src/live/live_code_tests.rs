//! The DBML text beside a live document: on the server it follows each batch, and a second copy, which
//! reads nothing, makes the edits that came with it.

use std::collections::BTreeMap;

use serde_json::{Value, json};

use super::{BatchFailure, LiveBatch, LiveDocument, RunBatch};
use crate::dbml::{Operations, ReadText, differing_ids, whole_text, write_dbml};
use crate::editing::changes_tests::diagram;
use crate::file_format::write_document;
use crate::model::{Diagram, TableLayout};
use crate::protocol::{CoreFailure, ErrorCode, TextChange};

const LATER: &str = "2026-12-27T10:00:00.000Z";

/// Comments, blank lines and uneven spacing.
pub(super) const SHOP: &str = "\
// The shop: stays as it is

Enum order_state {
    open // new
    paid   // in full 😀
}

/* People */
Table customers [headercolor: #3498DB]   { // who buys
    id    int [pk, increment]  // the key

    // How to reach them
    email varchar(80) [not null]   // lower case
    name  text [default: 'x', note: 'Shown']  // on the bill

    Indexes {
        // for the search
        (name, email) [name: \"by_name\"]  // both
        email
    }
}


// Paid and open ones
Table orders {
    id int [pk]
    state  order_state // now
    customer_id   int    // the buyer
}

Table items {
    item_id int [pk]
}

// Links
Ref buyer: orders.customer_id > customers.id [delete: cascade] // who

TableGroup sales { // together
    customers  // first
    orders
}

// Remember
Note todo {
    'Count it' // soon
}
";

/// A diagram that keeps `text` and has what it says.
pub(super) fn diagram_with_text(text: &str) -> Diagram {
    let mut document = diagram();
    document.schema = serde_json::from_value(json!({
        "schemas": [], "enums": [], "tables": [], "relationships": [], "groups": [], "notes": [],
    }))
    .expect("a schema");
    document.layout.tables.clear();
    document.layout.groups.clear();
    document.layout.notes.clear();
    document.layout.relationships.clear();
    let mut id_count = 0;
    let read = ReadText::new(
        text.to_owned(),
        document.dialect,
        &document.schema,
        &mut || {
            id_count += 1;
            format!("read-{id_count}")
        },
    );
    assert!(!read.has_errors(), "{:?}", read.diagnostics);
    document.schema = read.schema;
    for table in &document.schema.tables {
        let place = TableLayout {
            x: 0.0,
            y: 0.0,
            width: 240.0,
            collapsed: false,
            locked: false,
        };
        document.layout.tables.insert(table.id.clone(), place);
    }
    document.dbml_text = Some(text.to_owned());
    document
}

/// The server's copy, whose text follows, and one that gets every batch from it.
struct Copies {
    server: LiveDocument,
    editor: LiveDocument,
    id_count: usize,
}

impl Copies {
    fn new(diagram: Diagram) -> Self {
        let mut copies = Self {
            server: LiveDocument::new(diagram.clone(), 7),
            editor: LiveDocument::new(diagram, 7),
            id_count: 0,
        };
        copies.open_again();
        copies
    }

    /// Opens the server's copy from its JSON alone, as a server does that starts.
    fn open_again(&mut self) {
        let document = serde_json::from_str(&self.server.to_json()).expect("the document");
        self.server = LiveDocument::new(document, self.server.revision());
        // Half a table in a text with errors gets an id, which nothing keeps.
        self.server
            .follow_code(&mut || "not kept".to_string())
            .expect("the text is read");
    }

    fn text(&self) -> &str {
        let text = &self.server.diagram().dbml_text;
        text.as_deref().expect("a text")
    }

    fn try_within(
        &mut self,
        operations: &Value,
        most_bytes: usize,
    ) -> Result<RunBatch, BatchFailure> {
        let batch = LiveBatch {
            operations,
            created_ids: &[],
            updated_at: LATER,
            code_changes: None,
        };
        let id_count = &mut self.id_count;
        let mut make_id = || {
            *id_count += 1;
            format!("made-{id_count}")
        };
        self.server.run_within(batch, &mut make_id, most_bytes)
    }

    /// Runs the batch on the server's copy and then on the other one.
    fn run(&mut self, operations: &Value) -> Result<RunBatch, BatchFailure> {
        let run = self.try_within(operations, usize::MAX)?;
        // The changes cross as JSON.
        let code_changes: Option<Vec<TextChange>> =
            serde_json::from_str(&json!(run.code_changes).to_string()).expect("the changes");
        let batch = LiveBatch {
            operations,
            created_ids: &run.created_ids,
            updated_at: &run.updated_at,
            code_changes: code_changes.as_deref(),
        };
        let repeated = self
            .editor
            .run(batch, &mut || unreachable!("the batch brings its ids"))
            .unwrap_or_else(|failure| panic!("{operations}: {failure:?}"));
        // Only the server's copy knows whether it wrote the text again.
        let expected = RunBatch {
            is_code_written_again: false,
            ..run.clone()
        };
        assert_eq!(expected, repeated, "{operations}");
        assert!(
            self.server.to_json() == self.editor.to_json(),
            "{operations}: the copies differ"
        );
        Ok(run)
    }

    fn require(&mut self, operations: &Value) -> RunBatch {
        self.run(operations)
            .unwrap_or_else(|failure| panic!("{operations}: {failure:?}"))
    }

    /// Fails when the text says something else than the diagram.
    fn assert_text_is_the_diagram(&self, context: &str) {
        let read = read_beside(self.text(), self.server.diagram());
        assert!(
            !read.has_errors(),
            "{context}: {:?}\n{}",
            read.diagnostics,
            read.text
        );
        let differing = differing_ids(&read.schema, &self.server.diagram().schema);
        assert!(
            differing.is_empty(),
            "{context}: {differing:?}\n{}",
            read.text
        );
    }

    fn table_id(&self, name: &str) -> String {
        let tables = &self.server.diagram().schema.tables;
        let table = tables.iter().find(|table| table.name == name);
        table.expect("the table").id.clone()
    }

    fn column_id(&self, table: &str, name: &str) -> String {
        let tables = &self.server.diagram().schema.tables;
        let table = tables.iter().find(|one| one.name == table);
        let mut columns = table.expect("the table").columns.iter();
        let column = columns.find(|column| column.name == name);
        column.expect("the column").id.clone()
    }

    fn rename(&self, old: &str, new: &str) -> Value {
        json!([{ "op": "table.update", "id": self.table_id(old), "set": { "name": new } }])
    }

    fn update_column(&self, table: &str, column: &str, set: &Value) -> Value {
        json!([{ "op": "column.update", "id": self.column_id(table, column), "set": set }])
    }

    fn move_table(&self, name: &str) -> Value {
        json!([{ "op": "layout.move", "moves": [{ "id": self.table_id(name), "x": 9, "y": 8 }] }])
    }
}

pub(super) fn read_beside(text: &str, diagram: &Diagram) -> ReadText {
    let mut id_count = 0;
    ReadText::new(
        text.to_owned(),
        diagram.dialect,
        &diagram.schema,
        &mut || {
            id_count += 1;
            format!("other-{id_count}")
        },
    )
}

/// Whether a text can say the diagram at all: two tables can have one name.
pub(super) fn can_be_said(diagram: &Diagram) -> bool {
    let read = read_beside(&write_dbml(&diagram.schema), diagram);
    !read.has_errors() && differing_ids(&read.schema, &diagram.schema).is_empty()
}

/// The lines of `before` that `after` does not have in the same order, but for blank ones.
fn changed_lines<'text>(before: &'text str, after: &str) -> Vec<&'text str> {
    let (old, new): (Vec<&str>, Vec<&str>) = (before.lines().collect(), after.lines().collect());
    // How many lines the ends of both have in common, from each place on.
    let mut common = vec![vec![0_usize; new.len() + 1]; old.len() + 1];
    for (old_place, old_line) in old.iter().enumerate().rev() {
        for (new_place, new_line) in new.iter().enumerate().rev() {
            common[old_place][new_place] = if old_line == new_line {
                common[old_place + 1][new_place + 1] + 1
            } else {
                common[old_place + 1][new_place].max(common[old_place][new_place + 1])
            };
        }
    }
    let (mut old_place, mut new_place) = (0, 0);
    let mut changed = Vec::new();
    while old_place < old.len() {
        if new_place < new.len() && old[old_place] == new[new_place] {
            (old_place, new_place) = (old_place + 1, new_place + 1);
        } else if new_place < new.len()
            && common[old_place][new_place + 1] >= common[old_place + 1][new_place]
        {
            new_place += 1;
        } else {
            changed.push(old[old_place]);
            old_place += 1;
        }
    }
    changed.retain(|line| !line.trim().is_empty());
    changed
}

/// Runs one command on the shop: of its text only the lines with `changed` go or change.
fn expect_changed(command: &str, make: impl Fn(&Copies) -> Value, changed: &[&str]) {
    let mut copies = Copies::new(diagram_with_text(SHOP));
    let operations = make(&copies);
    let run = copies.require(&operations);
    assert!(
        run.code_changes.is_some_and(|changes| !changes.is_empty()),
        "{command} is in the text"
    );
    let text = copies.text();
    let lines = changed_lines(SHOP, text);
    let is_expected = lines.len() == changed.len()
        && lines
            .iter()
            .zip(changed)
            .all(|(line, part)| line.contains(part));
    assert!(is_expected, "{command} changed {lines:?}\n{text}");
    copies.assert_text_is_the_diagram(command);
}

// AC: RT-06.6
#[test]
fn a_changed_table_or_column_changes_its_lines_in_every_copy() {
    expect_changed(
        "rename a table",
        |copies| copies.rename("customers", "clients"),
        &["Table customers", "Ref buyer", "customers  // first"],
    );
    let color = json!({ "color": "#ff0000" });
    expect_changed(
        "color a table",
        |copies| json!([{ "op": "table.update", "id": copies.table_id("customers"), "set": color }]),
        &["Table customers"],
    );
    let of_column: [(&str, &str, Value, &[&str]); 8] = [
        (
            "rename a column",
            "email",
            json!({ "name": "mail" }),
            &["email varchar", "(name, email)", "        email"],
        ),
        (
            "change a type",
            "name",
            json!({ "type": { "name": "varchar", "params": [], "array_dims": 0 } }),
            &["name  text"],
        ),
        (
            "toggle pk",
            "id",
            json!({ "primary_key": false }),
            &["id    int"],
        ),
        (
            "toggle null",
            "email",
            json!({ "nullable": true }),
            &["email varchar"],
        ),
        (
            "toggle unique",
            "email",
            json!({ "unique": true }),
            &["email varchar"],
        ),
        (
            "toggle increment",
            "id",
            json!({ "auto_increment": false }),
            &["id    int"],
        ),
        (
            "change a default",
            "name",
            json!({ "default": { "kind": "string", "value": "y" } }),
            &["name  text"],
        ),
        (
            "change a note",
            "name",
            json!({ "comment": "Hidden" }),
            &["name  text"],
        ),
    ];
    for (command, column, set, changed) in of_column {
        expect_changed(
            command,
            |copies| copies.update_column("customers", column, &set),
            changed,
        );
    }
}

// AC: RT-06.6
#[test]
fn what_is_added_changes_no_line_and_what_is_deleted_only_its_own() {
    expect_changed(
        "add a column",
        |copies| {
            json!([{ "op": "column.add", "table_id": copies.table_id("orders"),
                "column": { "id": "total", "name": "total" } }])
        },
        &[],
    );
    expect_changed(
        "delete a column",
        |copies| json!([{ "op": "column.delete", "id": copies.column_id("orders", "state") }]),
        &["state  order_state"],
    );
    expect_changed(
        "add an index",
        |copies| {
            json!([{ "op": "index.add", "table_id": copies.table_id("customers"), "index": {
                "id": "by-id", "name": null, "kind": "unique", "method": null, "comment": "",
                "parts": [{ "column_id": copies.column_id("customers", "name"), "order": "asc" }],
            } }])
        },
        &[],
    );
    expect_changed(
        "delete an index",
        |copies| {
            let index = &copies.server.diagram().schema.tables[0].indexes[0];
            json!([{ "op": "index.delete", "id": index.id }])
        },
        &["// for the search", "(name, email)"],
    );
    expect_changed(
        "add a table",
        |_| {
            json!([{ "op": "table.add", "table": { "id": "tags", "name": "tags",
                "columns": [{ "id": "tags-id", "name": "id" }] } }])
        },
        &[],
    );
    expect_changed(
        "delete a table",
        |copies| json!([{ "op": "table.delete", "id": copies.table_id("items") }]),
        &["Table items", "item_id int", "}"],
    );
    let set_values = |names: &[&str]| {
        let values: Vec<Value> = (names.iter())
            .map(|name| json!({ "name": name, "comment": "" }))
            .collect();
        move |copies: &Copies| {
            let named_enum = &copies.server.diagram().schema.enums[0];
            json!([{ "op": "enum.update", "id": named_enum.id, "set": { "values": values } }])
        }
    };
    expect_changed(
        "add an enum value",
        set_values(&["open", "paid", "sent"]),
        &[],
    );
    expect_changed(
        "delete an enum value",
        set_values(&["paid"]),
        &["open // new"],
    );
    let set_members = |names: &'static [&'static str]| {
        move |copies: &Copies| {
            let group = &copies.server.diagram().schema.groups[0];
            let members: Vec<String> = names.iter().map(|name| copies.table_id(name)).collect();
            json!([{ "op": "group.set_members", "id": group.id, "member_ids": members }])
        }
    };
    expect_changed(
        "add a group member",
        set_members(&["customers", "orders", "items"]),
        &[],
    );
    expect_changed(
        "delete a group member",
        set_members(&["customers"]),
        &["    orders"],
    );
    expect_changed(
        "add a sticky note",
        |_| json!([{ "op": "note.add", "note": { "id": "second", "name": "more", "content": "Hi" } }]),
        &[],
    );
    expect_changed(
        "delete a sticky note",
        |copies| json!([{ "op": "note.delete", "id": copies.server.diagram().schema.notes[0].id }]),
        &["// Remember", "Note todo", "'Count it'", "}"],
    );
}

// AC: RT-06.6
#[test]
fn a_changed_relationship_changes_its_line_in_every_copy() {
    let id = |copies: &Copies| copies.server.diagram().schema.relationships[0].id.clone();
    for (command, set) in [
        ("change a kind", json!({ "kind": "one_to_one" })),
        ("change an optional side", json!({ "to_optional": true })),
        ("change an action", json!({ "on_update": "set_null" })),
    ] {
        expect_changed(
            command,
            |copies| json!([{ "op": "relationship.update", "id": id(copies), "set": set }]),
            &["Ref buyer"],
        );
    }
    expect_changed(
        "delete a relationship",
        |copies| json!([{ "op": "relationship.delete", "id": id(copies) }]),
        &["// Links", "Ref buyer"],
    );
    expect_changed(
        "add a relationship",
        |copies| {
            let end = |table: &str, column: &str| {
                json!({ "table_id": copies.table_id(table),
                    "column_ids": [copies.column_id(table, column)] })
            };
            json!([{ "op": "relationship.add", "relationship": { "id": "second",
                "kind": "many_to_one", "from": end("items", "item_id"), "to": end("orders", "id"),
            } }])
        },
        &[],
    );
}

#[test]
fn a_change_the_text_says_nothing_of_makes_no_edits() {
    let mut copies = Copies::new(diagram_with_text(SHOP));
    let run = copies.require(&copies.move_table("orders"));
    assert_eq!(run.code_changes, Some(Vec::new()));
    assert_eq!(copies.text(), SHOP);
}

// AC: RT-06.6
#[test]
fn a_batch_that_changes_one_object_does_not_read_the_whole_text() {
    let mut copies = Copies::new(diagram_with_text(SHOP));
    let batches: [fn(&Copies) -> Value; 3] = [
        |copies| copies.update_column("customers", "id", &json!({ "name": "key" })),
        |copies| copies.rename("orders", "sales_orders"),
        |_| {
            json!([{ "op": "table.add", "table": { "id": "added", "name": "added",
                "columns": [{ "id": "added-id", "name": "id" }] } }])
        },
    ];
    for (count, make_operations) in batches.iter().enumerate() {
        let operations = make_operations(&copies);
        copies.require(&operations);
        assert_eq!(copies.server.short_way_count(), count + 1, "{operations}");
        copies.assert_text_is_the_diagram("the short way");
    }
}

// AC: RT-06.6
#[test]
fn the_text_says_the_diagram_after_every_operation() {
    let mut ran: BTreeMap<String, usize> = BTreeMap::new();
    for seed in 0..20 {
        let mut copies = Copies::new(diagram_with_text(&whole_text()));
        let mut operations = Operations::new(seed);
        for number in 0..40 {
            let operation = operations.any(copies.server.diagram(), number);
            // Another document brings a text of its own.
            let is_other = |operation: &Value| -> bool { operation["op"] == "document.replace" };
            let Some(operation) = operation.filter(|operation| !is_other(operation)) else {
                continue;
            };
            let before = copies.server.to_json();
            let context = format!("seed {seed}, {number}: {operation}");
            if copies.run(&json!([operation])).is_err() {
                assert_eq!(copies.server.to_json(), before, "{context}");
                continue;
            }
            if can_be_said(copies.server.diagram()) {
                copies.assert_text_is_the_diagram(&context);
            }
            let name = operation["op"].as_str().expect("a name").to_owned();
            *ran.entry(name).or_default() += 1;
            if number % 10 == 9 {
                // A server that starts knows the document only, and that is enough.
                copies.open_again();
            }
        }
    }
    assert!(ran.values().sum::<usize>() > 400, "{ran:?}");
    assert!(ran.len() > 35, "{ran:?}");
}

// AC: RT-06.6
#[test]
fn a_diagram_without_a_text_keeps_none() {
    let mut copies = Copies::new(diagram());
    let rename = json!([{ "op": "table.update", "id": "users", "set": { "name": "people" } }]);
    let run = copies.require(&rename);
    assert_eq!(run.code_changes, None);
    assert_eq!(copies.server.diagram().dbml_text, None);

    // Another document can bring one, which follows from then on.
    let text =
        json!([{ "op": "document.replace", "json": write_document(&diagram_with_text(SHOP)) }]);
    assert_eq!(copies.require(&text).code_changes, Some(Vec::new()));
    assert_eq!(copies.text(), SHOP);
    copies.require(&copies.rename("orders", "sales_orders"));
    copies.assert_text_is_the_diagram("renamed after the replace");
    assert!(copies.text().contains("// The shop"));
    let without = json!([{ "op": "document.replace", "json": write_document(&diagram()) }]);
    assert_eq!(copies.require(&without).code_changes, None);
    assert_eq!(copies.require(&rename).code_changes, None);
}

// The first look of CM-03.7.
#[test]
fn a_text_that_says_something_else_is_written_again_with_the_first_batch() {
    let mut behind = diagram_with_text(SHOP);
    behind.schema.tables[0].name = "clients".to_owned();
    let mut copies = Copies::new(behind.clone());
    assert_eq!(copies.text(), SHOP, "opening changes nothing");
    let run = copies.require(&copies.move_table("orders"));
    assert!(run.code_changes.is_some_and(|changes| !changes.is_empty()));
    let written = write_dbml(&copies.server.diagram().schema);
    assert_eq!(copies.text(), written);
    copies.assert_text_is_the_diagram("written again");
    copies.require(&copies.rename("clients", "buyers"));
    copies.assert_text_is_the_diagram("followed after that");

    // Another document whose text is behind is brought in line by its own batch.
    let mut copies = Copies::new(diagram_with_text(SHOP));
    let replace = json!([{ "op": "document.replace", "json": write_document(&behind) }]);
    copies.require(&replace);
    copies.assert_text_is_the_diagram("another document");
}

// D4 of the live-code plan.
#[test]
fn a_text_with_errors_stays_while_the_diagram_changes() {
    let broken = SHOP.replace(
        "Ref buyer: orders.customer_id",
        "Ref buyer: nothing.customer_id",
    );
    for text in [broken, format!("{SHOP}\nTable half {{\n  id int [pk\n")] {
        let mut document = diagram_with_text(SHOP);
        document.dbml_text = Some(text.clone());
        let mut copies = Copies::new(document);
        let run = copies.require(&copies.rename("orders", "sales_orders"));
        assert_eq!(run.code_changes, Some(Vec::new()));
        assert_eq!(copies.text(), text);
        copies.open_again();
        copies.require(&copies.move_table("items"));
        assert_eq!(copies.text(), text);
    }
}

#[test]
fn two_tables_of_one_name_keep_the_comments_also_after_the_server_starts_again() {
    let mut copies = Copies::new(diagram_with_text(SHOP));
    copies.require(&copies.rename("items", "orders"));
    assert!(!can_be_said(copies.server.diagram()));
    copies.open_again();
    let second = copies.server.diagram().schema.tables[2].id.clone();
    copies.require(&json!([{ "op": "table.update", "id": second, "set": { "name": "items" } }]));
    copies.assert_text_is_the_diagram("two names again");
    assert_eq!(copies.text(), SHOP);
}

// AC: RT-06.6
#[test]
fn two_schemas_of_one_name_do_not_mix_their_tables() {
    let text = "Table shop.items { // first\n  id int\n}\n";
    let mut copies = Copies::new(diagram_with_text(text));
    let schema = copies.server.diagram().schema.schemas[0].clone();
    let delete = json!([{ "op": "schema.delete", "id": schema.id }]);
    copies.require(&delete);
    copies.require(&json!([
        { "op": "schema.add", "schema": { "id": "other", "name": "shop" } },
        { "op": "table.add", "table": { "id": "copy", "name": "items", "schema_id": "other",
            "columns": [{ "id": "copy-id", "name": "id" }] } },
    ]));
    // An undo brings the first one back beside it.
    let table = copies.table_id("items");
    copies.require(
        &json!([{ "op": "changes.revert", "mode": "fields", "changes": [
        { "kind": "schema", "id": schema.id, "parent_id": null, "position": 0,
          "before": schema, "after": null },
        { "kind": "table", "id": table, "field": "schema_id", "before": schema.id, "after": null },
    ] }]),
    );
    assert!(!can_be_said(copies.server.diagram()));
    copies.require(&delete);
    assert!(can_be_said(copies.server.diagram()));
    copies.assert_text_is_the_diagram("one of them is gone");
    assert!(copies.text().contains("Table items { // first"));
    assert!(copies.text().contains("Table shop.items"));
}

#[test]
fn a_document_beside_other_operations_is_refused_also_when_only_the_one_before_has_a_text() {
    let mut copies = Copies::new(diagram_with_text(SHOP));
    let mut other = copies.server.diagram().clone();
    other.dbml_text = None;
    let before = copies.server.to_json();
    let move_table = copies.move_table("items");
    let operations = json!([
        { "op": "document.replace", "json": write_document(&other) },
        move_table[0],
    ]);
    let failure = copies.run(&operations).expect_err("it needs a batch alone");
    let BatchFailure::Core(failure) = failure else {
        panic!("{failure:?}");
    };
    assert_eq!(failure.code, ErrorCode::Unsupported);
    assert_eq!(copies.server.to_json(), before);
    // The text goes on following.
    let rename = copies.rename("items", "parts");
    copies.require(&rename);
    copies.assert_text_is_the_diagram("after the refusal");
}

#[test]
fn a_batch_that_fails_leaves_the_document_and_its_text_as_they_were() {
    let mut copies = Copies::new(diagram_with_text(SHOP));
    let before = copies.server.to_json();
    let mut failing = copies.rename("orders", "sales_orders");
    let missing = json!({ "op": "table.delete", "id": "nobody" });
    failing.as_array_mut().expect("a list").push(missing);
    assert!(copies.run(&failing).is_err());
    assert_eq!(copies.server.to_json(), before);

    // The text counts: a new name stands in it once more for each place.
    let long_name = "n".repeat(1_000);
    let rename = copies.rename("customers", &long_name);
    for (room, is_enough) in [(2_000, false), (5_000, true)] {
        let run = copies.try_within(&rename, before.len() + room);
        assert_eq!(run.is_ok(), is_enough, "{run:?}");
        if !is_enough {
            assert_eq!(run, Err(BatchFailure::DocumentTooLarge));
            assert_eq!(copies.server.to_json(), before);
        }
    }
    copies.assert_text_is_the_diagram("a long name");
    assert!(copies.text().contains("// The shop"));
}

/// Runs the batch on a document that has no reader.
fn run_without_reader(
    document: &mut LiveDocument,
    operations: &Value,
    code_changes: Option<&[TextChange]>,
) -> Result<RunBatch, CoreFailure> {
    let batch = LiveBatch {
        operations,
        created_ids: &[],
        updated_at: LATER,
        code_changes,
    };
    document.run(batch, &mut || unreachable!("no operation makes ids"))
}

#[test]
fn without_a_reader_a_batch_needs_changes_that_fit_the_text() {
    let copies = Copies::new(diagram_with_text(SHOP));
    let rename = copies.rename("orders", "sales_orders");
    let mut document = LiveDocument::new(diagram_with_text(SHOP), 7);
    let before = document.to_json();
    let length = u32::try_from(SHOP.encode_utf16().count()).expect("a short text");
    let past_the_end = [TextChange {
        from: length,
        to: length + 1,
        insert: String::new(),
    }];
    for (code_changes, code) in [
        (None, ErrorCode::Unsupported),
        (Some(&past_the_end[..]), ErrorCode::InvalidOp),
    ] {
        let failure = run_without_reader(&mut document, &rename, code_changes)
            .expect_err("the text would be left behind");
        assert_eq!(failure.code, code);
        assert_eq!(document.to_json(), before);
        assert_eq!(document.revision(), 7);
    }

    let mut without_text = LiveDocument::new(diagram(), 7);
    let rename = json!([{ "op": "table.update", "id": "users", "set": { "name": "people" } }]);
    let before = without_text.to_json();
    let failure = run_without_reader(&mut without_text, &rename, Some(&past_the_end))
        .expect_err("there is no text");
    assert_eq!(failure.code, ErrorCode::InvalidOp);
    assert_eq!(without_text.to_json(), before);
}

#[test]
fn a_reader_takes_in_a_batch_that_ran_elsewhere() {
    // Two servers on one database: this one gets the batch of the other with its edits.
    let mut copies = Copies::new(diagram_with_text(SHOP));
    let mut elsewhere = Copies::new(diagram_with_text(SHOP));
    let rename = copies.rename("orders", "sales_orders");
    let run = elsewhere.require(&rename);
    run_without_reader(&mut copies.server, &rename, run.code_changes.as_deref())
        .expect("the batch runs here too");
    run_without_reader(&mut copies.editor, &rename, run.code_changes.as_deref()).expect("and here");
    copies.require(&copies.rename("items", "parts"));
    copies.assert_text_is_the_diagram("after both");
    assert!(copies.text().contains("Table sales_orders {"));
}

#[test]
fn a_live_document_with_a_reader_goes_to_another_thread() {
    fn require_send<Value: Send>(value: Value) -> Value {
        value
    }
    let copies = Copies::new(diagram_with_text(SHOP));
    assert_eq!(require_send(copies.server).revision(), 7);
}
