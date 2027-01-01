//! Two relationships on the same columns, each with its own line in the text (#1530).

use serde_json::{Value, json};

use super::tests::Sheet;
use super::{ReadText, differing_ids};
use crate::model::{Dialect, Relationship};

/// A text with `user` and `id`, which are what the `ref` settings of those columns are, before
/// `links`.
fn blog(user: &str, id: &str, links: &str) -> String {
    format!(
        "Table users {{\n  id int [pk{id}] // the key\n}}\n\nTable posts {{\n  id int [pk]\n  \
         user_id int [not null{user}] // who\n}}\n\n// Links\n\n{links}"
    )
}

/// The diagram of `text`, whose first link is the relationship `first`. `second` links the same
/// columns, with these other fields.
fn sheet_of_two(text: &str, second: &Value, is_second_first: bool) -> Sheet {
    let mut sheet = Sheet::new(text, Dialect::Postgresql);
    let relationships = &mut sheet.diagram.schema.relationships;
    assert_eq!(relationships.len(), 1, "{text}");
    relationships[0].id = "first".to_owned();
    let mut fields = serde_json::to_value(&relationships[0]).expect("JSON");
    let all = fields.as_object_mut().expect("an object");
    all.insert("id".to_owned(), json!("second"));
    all.extend(second.as_object().expect("the fields").clone());
    let second: Relationship = serde_json::from_value(fields).expect("a relationship");
    relationships.insert(usize::from(!is_second_first), second);
    sheet
}

/// Deletes either of the two, in both orders they can have in the diagram, and expects the text
/// that `without_first` and `without_second` are.
fn expect_own_line_gone(text: &str, second: &Value, without_first: &str, without_second: &str) {
    for is_second_first in [false, true] {
        for (id, expected) in [("first", without_first), ("second", without_second)] {
            let mut sheet = sheet_of_two(text, second, is_second_first);
            let operation = json!({ "op": "relationship.delete", "id": id });
            sheet.expect(operation, &[(text, expected)]);
            // The other one has its line still, and takes it along when it goes.
            let other = if id == "first" { "second" } else { "first" };
            let before = sheet.schema().clone();
            assert!(sheet.run(&[json!({ "op": "relationship.delete", "id": other })]));
            sheet.follow(&before);
            assert!(!sheet.text.contains("users.id"), "{}", sheet.text);
            assert!(!sheet.text.contains("posts.user_id"), "{}", sheet.text);
        }
    }
}

// AC: CM-04.1
#[test]
fn of_two_ref_lines_the_deleted_one_goes() {
    let first = "Ref: posts.user_id > users.id // the first\n";
    for (line, second) in [
        (
            "Ref author: posts.user_id > users.id // the second\n",
            json!({ "name": "author" }),
        ),
        (
            "Ref: users.id < posts.user_id [delete: cascade] // the second\n",
            json!({ "on_delete": "cascade" }),
        ),
        (
            "Ref: posts.user_id - users.id // the second\n",
            json!({ "kind": "one_to_one" }),
        ),
    ] {
        let text = blog("", "", &format!("{first}{line}"));
        expect_own_line_gone(&text, &second, &blog("", "", line), &blog("", "", first));
    }
}

// AC: CM-04.1
#[test]
fn of_two_lines_in_a_block_the_deleted_one_goes() {
    let first = "  posts.user_id > users.id // the first\n";
    let second = "  posts.user_id > users.id [color: #ff0000] // the second\n";
    let block = |lines: &str| blog("", "", &format!("Ref {{\n{lines}}}\n"));
    expect_own_line_gone(
        &block(&format!("{first}{second}")),
        &json!({ "color": "#ff0000" }),
        &block(second),
        &block(first),
    );
}

// AC: CM-04.1
#[test]
fn of_a_ref_setting_and_a_ref_line_the_deleted_one_goes() {
    let setting = ", ref: > users.id";
    let line = "Ref: posts.user_id > users.id [update: cascade] // the second\n";
    expect_own_line_gone(
        &blog(setting, "", line),
        &json!({ "on_update": "cascade" }),
        &blog("", "", line),
        &blog(setting, "", ""),
    );
}

// AC: CM-04.1
#[test]
fn of_two_ref_settings_the_deleted_one_goes() {
    // The settings of `users` come first in the text.
    let (on_id, on_user) = (", ref: < posts.user_id", ", ref: - users.id");
    expect_own_line_gone(
        &blog(on_user, on_id, ""),
        &json!({ "kind": "one_to_one" }),
        &blog(on_user, "", ""),
        &blog("", on_id, ""),
    );
}

// AC: CM-04.1
#[test]
fn two_that_say_the_same_have_a_line_each() {
    let line = "Ref: posts.user_id > users.id\n";
    let text = blog("", "", &format!("{line}{line}"));
    for id in ["first", "second"] {
        let mut sheet = sheet_of_two(&text, &json!({}), false);
        let operation = json!({ "op": "relationship.delete", "id": id });
        sheet.expect(operation, &[(&text, &blog("", "", line))]);
    }
    // One in a column and one in a `Ref`, where it shows which of them went.
    let setting = ", ref: > users.id";
    let text = blog(setting, "", line);
    for (id, expected) in [
        ("first", blog("", "", line)),
        ("second", blog(setting, "", "")),
    ] {
        let mut sheet = sheet_of_two(&text, &json!({}), false);
        let operation = json!({ "op": "relationship.delete", "id": id });
        sheet.expect(operation, &[(&text, &expected)]);
    }
}

// AC: CM-04.1
#[test]
fn a_second_one_gets_its_line_and_loses_it_alone() {
    let first = "Ref: posts.user_id > users.id // the first\n";
    let text = blog("", "", first);
    let mut sheet = Sheet::new(&text, Dialect::Postgresql);
    let mut second = serde_json::to_value(&sheet.schema().relationships[0]).expect("JSON");
    second["id"] = json!("second");
    second["name"] = json!("author");
    let with_second = blog(
        "",
        "",
        &format!("{first}Ref author: posts.user_id > users.id\n"),
    );
    sheet.expect(
        json!({ "op": "relationship.add", "relationship": second }),
        &[(&text, &with_second)],
    );
    sheet.expect(
        json!({ "op": "relationship.delete", "id": "second" }),
        &[(&with_second, &text)],
    );
}

// AC: CM-04.1
#[test]
fn a_link_that_a_person_wrote_twice_is_one_relationship() {
    let lines = "Ref: posts.user_id > users.id\nRef again: users.id < posts.user_id\n";
    let text = blog("", "", lines);
    let mut sheet = Sheet::new(&text, Dialect::Postgresql);
    let id = sheet.schema().relationships[0].id.clone();
    assert_eq!(sheet.schema().relationships.len(), 1);
    // Both lines say it, so both go.
    let operation = json!({ "op": "relationship.delete", "id": id });
    sheet.expect(operation, &[(lines, "")]);
}

// AC: CM-04.1
#[test]
fn a_line_too_many_is_no_third_relationship() {
    let first = "Ref: posts.user_id > users.id\n";
    let extra = "Ref extra: posts.user_id > users.id\n";
    let second = "Ref author: posts.user_id > users.id\n";
    let text = blog("", "", &format!("{first}{extra}{second}"));
    let sheet = sheet_of_two(&text, &json!({ "name": "author" }), false);
    let read = ReadText::new(text, Dialect::Postgresql, sheet.schema(), &mut || {
        panic!("nothing is new")
    });
    assert!(differing_ids(&read.schema, sheet.schema()).is_empty());
    assert_eq!(read.schema.relationships, sheet.schema().relationships);
}
