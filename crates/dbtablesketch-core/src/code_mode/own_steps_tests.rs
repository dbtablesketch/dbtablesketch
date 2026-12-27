//! Undo and redo of typed code after somebody else changed the diagram: the rules of `RT-05` hold
//! for what the code set, took away and ordered, as for any other step.

use serde_json::{Value, json};

use super::tests::{Editor, SHOP, table_id};
use crate::model::{Diagram, Id};

/// A batch of Omar's, with the edits it makes in the text.
fn omar_applies(editor: &mut Editor, operations: Value) {
    let operations = operations.as_array().expect("a list of operations");
    let mut messages = editor
        .core
        .apply_batch_of("omar", operations, &[], &mut editor.environment)
        .expect("Omar's batch runs");
    messages.extend(editor.finish());
    editor.take_edits(&messages);
}

fn column_id(diagram: &Diagram, table_name: &str, column_name: &str) -> Id {
    let table_id = table_id(diagram, table_name);
    let mut tables = diagram.schema.tables.iter();
    let table = tables.find(|table| table.id == table_id);
    let mut columns = table.expect("the table").columns.iter();
    let column = columns.find(|column| column.name == column_name);
    column.expect("the column").id.clone()
}

/// The names of the tables with those of their columns.
fn names(editor: &mut Editor) -> Vec<(String, Vec<String>)> {
    let tables = editor.diagram().schema.tables.into_iter();
    tables
        .map(|table| {
            let columns = table.columns.into_iter().map(|column| column.name);
            (table.name, columns.collect())
        })
        .collect()
}

fn named(tables: &[(&str, &[&str])]) -> Vec<(String, Vec<String>)> {
    let tables = tables.iter();
    tables
        .map(|(name, columns)| {
            let columns = columns.iter().map(|column| column.to_string());
            (name.to_string(), columns.collect())
        })
        .collect()
}

// AC: RT-05.2
#[test]
fn typed_code_goes_back_beside_what_somebody_added() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        editor.replace("  name text", "  title text");
        let customers = table_id(&editor.diagram(), "customers");
        omar_applies(
            &mut editor,
            json!([{ "op": "column.add", "table_id": customers, "index": 0,
                "column": { "id": "omars", "name": "email" } }]),
        );
        let orders: (&str, &[&str]) = ("orders", &["id", "customer_id"]);
        editor.step("undo");
        let undone = named(&[("customers", &["email", "id", "name"]), orders]);
        assert_eq!(names(&mut editor), undone);
        editor.assert_text_is_the_diagram("undone");
        editor.step("redo");
        let redone = named(&[("customers", &["email", "id", "title"]), orders]);
        assert_eq!(names(&mut editor), redone);
        editor.assert_text_is_the_diagram("redone");
    }
}

// AC: RT-05.3
#[test]
fn typed_code_leaves_the_column_that_somebody_changed_since() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        editor.replace(
            "  customer_id int\n}",
            "  customer_id int\n  total int\n}\n\nTable items {\n  id int [pk]\n}",
        );
        let total = column_id(&editor.diagram(), "orders", "total");
        omar_applies(
            &mut editor,
            json!([{ "op": "column.update", "id": total, "set": { "comment": "Sum" } }]),
        );
        let customers: (&str, &[&str]) = ("customers", &["id", "name"]);
        let orders: (&str, &[&str]) = ("orders", &["id", "customer_id", "total"]);
        editor.step("undo");
        assert_eq!(names(&mut editor), named(&[customers, orders]));
        editor.assert_text_is_the_diagram("undone");
        editor.step("redo");
        let items: (&str, &[&str]) = ("items", &["id"]);
        assert_eq!(names(&mut editor), named(&[customers, orders, items]));
        let diagram = editor.diagram();
        assert_eq!(column_id(&diagram, "orders", "total"), total);
        editor.assert_text_is_the_diagram("redone");
    }
}

// AC: RT-05.4
#[test]
fn a_table_taken_out_of_the_code_comes_back_beside_somebody_elses() {
    let mut editor = Editor::with_text(true, SHOP);
    let orders = "\nTable orders {\n  id int [pk]\n  customer_id int\n}\n\nRef: orders.customer_id > customers.id\n";
    let before = editor.diagram().schema;
    editor.replace(orders, "");
    assert_eq!(editor.diagram().schema.tables.len(), 1);
    omar_applies(
        &mut editor,
        json!([{ "op": "table.add", "table": { "id": "omars", "name": "items",
            "columns": [{ "id": "omars-id", "name": "id" }] } }]),
    );
    editor.step("undo");
    let after = editor.diagram().schema;
    for table in &before.tables {
        assert!(after.tables.contains(table), "{} is back", table.name);
    }
    assert_eq!(after.tables.len(), 3);
    assert_eq!(after.relationships, before.relationships);
    editor.assert_text_is_the_diagram("undone");
}
