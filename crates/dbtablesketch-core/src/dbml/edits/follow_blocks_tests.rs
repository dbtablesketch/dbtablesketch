//! Which changes a text follows without being read as a whole. `Sheet::follow` compares both ways
//! for every change of these tests and of those beside them.

use serde_json::{Value, json};

use super::every_operation_tests::whole_text;
use super::tests::Sheet;
use crate::model::{CodeRelationships, Dialect};

type MakeOperations = fn(&Sheet) -> Value;

fn sheet_of(text: &str) -> Sheet {
    Sheet::new(text, Dialect::Postgresql)
}

/// Runs the operations as one change and tells whether the text followed the short way.
fn takes_short_way(sheet: &mut Sheet, operations: &Value) -> bool {
    let before = sheet.schema().clone();
    let count = sheet.short_way_count;
    let operations = operations.as_array().expect("a list");
    assert!(sheet.run(operations), "{operations:?}");
    sheet.follow(&before);
    sheet.short_way_count > count
}

fn rename_table(sheet: &Sheet, table: &str, name: &str) -> Value {
    json!([{ "op": "table.update", "id": sheet.table(table), "set": { "name": name } }])
}

fn update_column(sheet: &Sheet, table: &str, column: &str, set: &Value) -> Value {
    json!([{ "op": "column.update", "id": sheet.column(table, column), "set": set }])
}

fn end(sheet: &Sheet, table: &str, column: &str) -> Value {
    json!({ "table_id": sheet.table(table), "column_ids": [sheet.column(table, column)] })
}

fn add_table(name: &str, more: &Value) -> Value {
    let mut table = json!({ "id": name, "name": name, "columns": [
        { "id": format!("{name}-id"), "name": "id" },
    ] });
    let fields = more.as_object().expect("fields").clone();
    table.as_object_mut().expect("a table").extend(fields);
    json!([{ "op": "table.add", "table": table }])
}

/// The commands of CM-04.1 and CM-04.3 that change no schema, enum or project.
const COMMANDS: &[(&str, MakeOperations)] = &[
    ("a column renamed", |sheet| {
        update_column(sheet, "customers", "id", &json!({ "name": "key" }))
    }),
    ("a column's type", |sheet| {
        update_column(sheet, "customers", "name", &json!({ "nullable": false }))
    }),
    ("a table renamed", |sheet| {
        rename_table(sheet, "orders", "sales orders")
    }),
    ("a table in a schema renamed", |sheet| {
        rename_table(sheet, "stock", "goods")
    }),
    (
        "an alias",
        |sheet| json!([{ "op": "table.update", "id": sheet.table("customers"), "set": { "alias": "people" } }]),
    ),
    ("a color and a note", |sheet| {
        json!([{ "op": "table.update", "id": sheet.table("orders"),
            "set": { "color": "#123456", "comment": "Paid" } }])
    }),
    ("a table added", |_| add_table("added", &json!({}))),
    ("a table added to a group", |sheet| {
        add_table("added", &json!({ "group_id": sheet.schema().groups[0].id }))
    }),
    (
        "a table deleted",
        |sheet| json!([{ "op": "table.delete", "id": sheet.table("orders") }]),
    ),
    ("a column added", |sheet| {
        json!([{ "op": "column.add", "table_id": sheet.table("items"), "index": 1,
            "column": { "id": "added", "name": "added" } }])
    }),
    (
        "a column deleted",
        |sheet| json!([{ "op": "column.delete", "id": sheet.column("customers", "email") }]),
    ),
    (
        "a column moved",
        |sheet| json!([{ "op": "column.move", "id": sheet.column("customers", "id"), "index": 2 }]),
    ),
    (
        "an index deleted",
        |sheet| json!([{ "op": "index.delete", "id": sheet.index("customers", 0) }]),
    ),
    ("a check added", |sheet| {
        json!([{ "op": "check.add", "parent_id": sheet.table("items"),
            "check": { "id": "added", "name": "is_true", "expression": "1 > 0" } }])
    }),
    ("a relationship added", |sheet| {
        json!([{ "op": "relationship.add", "relationship": { "id": "added", "kind": "many_to_one",
            "from": end(sheet, "orders", "total"), "to": end(sheet, "customers", "level") } }])
    }),
    ("a relationship's action", |sheet| {
        json!([{ "op": "relationship.update", "id": sheet.schema().relationships[0].id,
            "set": { "on_delete": "cascade" } }])
    }),
    ("every relationship deleted, one after the other", |sheet| {
        let relationships = sheet.schema().relationships.iter();
        let operations =
            relationships.map(|one| json!({ "op": "relationship.delete", "id": one.id }));
        operations.collect()
    }),
    ("a group added", |sheet| {
        json!([{ "op": "group.add", "group": { "id": "added", "name": "added" },
            "member_ids": [sheet.table("orders"), sheet.table("stock")] }])
    }),
    (
        "a group renamed",
        |sheet| json!([{ "op": "group.update", "id": sheet.schema().groups[0].id, "set": { "name": "x" } }]),
    ),
    (
        "a group deleted",
        |sheet| json!([{ "op": "group.delete", "id": sheet.schema().groups[0].id, "members": "keep_members" }]),
    ),
    (
        "a note added",
        |_| json!([{ "op": "note.add", "note": { "id": "added", "name": null, "content": "New" } }]),
    ),
    (
        "a note changed",
        |sheet| json!([{ "op": "note.update", "id": sheet.schema().notes[0].id, "set": { "content": "it's" } }]),
    ),
    (
        "a note deleted",
        |sheet| json!([{ "op": "note.delete", "id": sheet.schema().notes[0].id }]),
    ),
    ("sample data", |sheet| {
        json!([{ "op": "records.set", "table_id": sheet.table("items"),
            "records": { "columns": [sheet.column("items", "id")], "rows": [[1], [2]] } }])
    }),
];

// AC: CM-04.1, CM-04.3, RT-06.6
#[test]
fn a_changed_object_is_followed_without_reading_the_whole_text() {
    for code_relationships in [CodeRelationships::Separate, CodeRelationships::InColumn] {
        for (command, make_operations) in COMMANDS {
            let mut sheet = sheet_of(&whole_text());
            sheet.diagram.settings.code_relationships = code_relationships;
            let operations = make_operations(&sheet);
            assert!(
                takes_short_way(&mut sheet, &operations),
                "{command}, {code_relationships:?}"
            );
            // What is kept of the text is right for the next change too.
            let operations = rename_table(&sheet, "items", "parts");
            assert!(takes_short_way(&mut sheet, &operations), "after {command}");
        }
    }
}

// AC: RT-06.6
#[test]
fn what_is_not_sure_is_followed_by_reading_the_whole_text() {
    let changes: [(&str, MakeOperations); 4] = [
        (
            "an enum",
            |sheet| json!([{ "op": "enum.update", "id": sheet.schema().enums[0].id, "set": { "name": "x" } }]),
        ),
        (
            "a schema",
            |sheet| json!([{ "op": "schema.update", "id": sheet.schema().schemas[0].id, "set": { "name": "x" } }]),
        ),
        ("a second table of one name", |_| {
            add_table("orders", &json!({}))
        }),
        (
            "a second group of one name",
            |_| json!([{ "op": "group.add", "group": { "id": "added", "name": "sales" }, "member_ids": [] }]),
        ),
    ];
    for (change, make_operations) in changes {
        let mut sheet = sheet_of(&whole_text());
        let operations = make_operations(&sheet);
        assert!(!takes_short_way(&mut sheet, &operations), "{change}");
    }
    // Records at the top depend on a table that stands elsewhere.
    let text = "Table a {\n  id int\n}\n\nRecords a(id) {\n  1\n}\n";
    let mut sheet = sheet_of(text);
    let operations = rename_table(&sheet, "a", "b");
    assert!(!takes_short_way(&mut sheet, &operations));
}

// AC: RT-06.6
#[test]
fn a_name_without_its_schema_gets_it_once_another_table_has_the_name() {
    let text = "Table shop.items {\n  id int\n}\n\nTable orders {\n  item_id int\n}\n\n\
        Table far {\n  id int\n}\n\nRef: orders.item_id > items.id // which\n";
    let mut sheet = sheet_of(text);
    assert!(takes_short_way(&mut sheet, &add_table("items", &json!({}))));
    assert!(
        sheet.text.contains("> shop.items.id // which"),
        "{}",
        sheet.text
    );
}

// AC: RT-06.6
#[test]
fn a_table_that_fifty_relationships_name_is_renamed_in_all_of_them() {
    let mut text = String::from("Table hub {\n  id int [pk]\n}\n");
    for number in 0..50 {
        let table = format!(
            "\n// Number {number}\nTable part_{number} {{\n  id int [pk]\n  hub_id int\n  more_id int [ref: > hub.id]\n}}\n"
        );
        text.push_str(&table);
    }
    for number in 0..50 {
        text.push_str(&format!(
            "\nRef: part_{number}.hub_id > hub.id // 😀 {number}"
        ));
    }
    let mut sheet = sheet_of(&text);
    let operations = rename_table(&sheet, "hub", "center");
    assert!(takes_short_way(&mut sheet, &operations));
    assert_eq!(sheet.text.matches("center.id").count(), 100);
    assert!(!sheet.text.contains("hub.id"));
}

// AC: RT-06.6
#[test]
fn comments_blank_lines_and_the_ends_of_a_text_are_read_as_in_the_whole() {
    let texts = [
        "Table a {\n  id int\n}\nTable b {\n  id int\n}\nTable c {\n  id int\n}",
        "// top\n\n// a\nTable a {\n  id int\n} // a\n// b\nTable b {\n  id int\n}\n// c\nTable c {\n  id int\n}\n// end",
        "// top\n\n\n\nTable a {\n  id int\n}\n\n// alone\n\nTable b {\n  id int\n}\n\n// alone too\n\nTable c {\n  id int [size: 1]\n} /* x */\n\n\n",
        "\u{feff}Table a {\n\tid int [colour: 1] // 😀\n}\r\n\r\nTable b {\r\n  id int [colour: 2]\r\n}\r\nTable c {\n  id int [colour: 3]\n}",
        "Table a {\n  id int\n}\n\nNote n {\n  'x'\n}\n\nDiagramView all {\n  tables { * }\n}\n\nTable b {\n  id int\n}\nTable c {\n  id int\n}\n",
    ];
    let mut short_way_count = 0;
    for text in texts {
        for name in ["a", "b", "c"] {
            for kind in 0..5 {
                let mut sheet = sheet_of(text);
                let operations = match kind {
                    0 => rename_table(&sheet, name, "other"),
                    1 => update_column(&sheet, name, "id", &json!({ "name": "key" })),
                    2 => json!([{ "op": "table.delete", "id": sheet.table(name) }]),
                    3 => add_table(&format!("{name}{name}"), &json!({})),
                    _ => json!([{ "op": "relationship.add", "relationship": {
                        "id": "added", "kind": "one_to_one",
                        "from": end(&sheet, name, "id"), "to": end(&sheet, "b", "id"),
                    } }]),
                };
                if kind == 4 && name == "b" {
                    continue;
                }
                short_way_count += usize::from(takes_short_way(&mut sheet, &operations));
            }
        }
    }
    assert!(short_way_count >= 50, "only {short_way_count} times");
}
