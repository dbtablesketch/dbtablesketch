//! Two relationships on the same columns, each with its own line in the text (#1530).

use serde_json::{Value, json};

use super::tests::Sheet;
use super::text_changes::replaced;
use super::{ReadText, differing_ids, edit_relationships_alone};
use crate::model::{CodeRelationships, Dialect, Relationship};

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

const FIRST: &str = "Ref: posts.user_id > users.id // the first\n";
const SECOND: &str = "Ref author: posts.user_id > users.id [delete: cascade] // the second\n";

/// `FIRST` and `SECOND` with both of their relationships, in the two orders they can have in the
/// diagram.
fn both_orders_of_two_lines() -> [Sheet; 2] {
    let text = blog("", "", &format!("{FIRST}{SECOND}"));
    let second = json!({ "name": "author", "on_delete": "cascade" });
    [false, true].map(|is_second_first| sheet_of_two(&text, &second, is_second_first))
}

// AC: CM-04.1
#[test]
fn of_two_ref_lines_only_the_changed_one_changes() {
    let update =
        |id: &str, set: Value| json!({ "op": "relationship.update", "id": id, "set": set });
    let swap = |id: &str| json!({ "op": "relationship.swap", "id": id });
    for (operation, old, new) in [
        (
            update("first", json!({ "kind": "one_to_one" })),
            FIRST,
            "Ref: posts.user_id - users.id // the first\n",
        ),
        (
            update("second", json!({ "kind": "one_to_one" })),
            SECOND,
            "Ref author: posts.user_id - users.id [delete: cascade] // the second\n",
        ),
        (
            update("first", json!({ "name": "writer" })),
            FIRST,
            "Ref writer: posts.user_id > users.id // the first\n",
        ),
        (
            update("second", json!({ "name": "writer" })),
            SECOND,
            "Ref writer: posts.user_id > users.id [delete: cascade] // the second\n",
        ),
        (
            update("first", json!({ "color": "#ff0000" })),
            FIRST,
            "Ref: posts.user_id > users.id [color: #ff0000] // the first\n",
        ),
        (
            update("second", json!({ "color": "#ff0000" })),
            SECOND,
            "Ref author: posts.user_id > users.id [delete: cascade, color: #ff0000] // the second\n",
        ),
        (
            swap("first"),
            FIRST,
            "Ref: posts.user_id < users.id // the first\n",
        ),
        (
            swap("second"),
            SECOND,
            "Ref author: posts.user_id < users.id [delete: cascade] // the second\n",
        ),
        // Now both say the very same.
        (
            update("second", json!({ "name": null, "on_delete": null })),
            SECOND,
            "Ref: posts.user_id > users.id // the second\n",
        ),
    ] {
        for mut sheet in both_orders_of_two_lines() {
            sheet.expect(operation.clone(), &[(old, new)]);
            assert_eq!(sheet.schema().relationships.len(), 2);
        }
    }
}

// AC: CM-04.1
#[test]
fn of_a_ref_setting_and_a_ref_line_only_the_changed_one_changes() {
    let line = "Ref: posts.user_id > users.id [update: cascade] // the second\n";
    let text = blog(", ref: > users.id", "", line);
    let kind = json!({ "kind": "one_to_one" });
    for is_second_first in [false, true] {
        for (id, set, replacements) in [
            ("first", &kind, vec![("ref: > users.id", "ref: - users.id")]),
            (
                "second",
                &kind,
                vec![("posts.user_id > users.id", "posts.user_id - users.id")],
            ),
            // A setting has no words for a name.
            (
                "first",
                &json!({ "name": "writer" }),
                vec![
                    (", ref: > users.id", ""),
                    (
                        line,
                        &*format!("{line}Ref writer: posts.user_id > users.id\n"),
                    ),
                ],
            ),
        ] {
            let mut sheet =
                sheet_of_two(&text, &json!({ "on_update": "cascade" }), is_second_first);
            let operation = json!({ "op": "relationship.update", "id": id, "set": set });
            sheet.expect(operation, &replacements);
        }
    }
}

// AC: CM-04.1
#[test]
fn both_lines_follow_what_they_share() {
    for mut sheet in both_orders_of_two_lines() {
        let users = sheet.table("users");
        let rename = json!({ "op": "table.update", "id": users, "set": { "name": "people" } });
        sheet.expect(
            rename,
            &[
                ("Table users", "Table people"),
                (FIRST, &FIRST.replace("users", "people")),
                (SECOND, &SECOND.replace("users", "people")),
            ],
        );
    }
    for mut sheet in both_orders_of_two_lines() {
        let with_both = sheet.schema().clone();
        let user_id = sheet.column("posts", "user_id");
        let operation = json!({ "op": "column.delete", "id": user_id });
        let column = "  user_id int [not null] // who\n";
        sheet.expect(operation, &[(FIRST, ""), (SECOND, ""), (column, "")]);
        // They come back together.
        let without = std::mem::replace(&mut sheet.diagram.schema, with_both);
        let followed = sheet.follow(&without);
        assert!(!followed.is_written_again);
        assert!(differing_ids(&followed.read.schema, sheet.schema()).is_empty());
        for line in [FIRST, SECOND] {
            let (line, _) = line.split_once(" //").expect("a comment");
            assert_eq!(sheet.text.matches(line).count(), 1, "{}", sheet.text);
        }
    }
}

/// The text of `sheet` with its relationships moved to `place`, which still says all of them.
fn moved_to(sheet: &Sheet, place: CodeRelationships) -> String {
    let mut no_new_id = || panic!("nothing is new");
    let read = ReadText::new(
        sheet.text.clone(),
        Dialect::Postgresql,
        sheet.schema(),
        &mut no_new_id,
    );
    let edits = edit_relationships_alone(&read, place);
    let text = replaced(&read.text, 0..read.text.len(), &edits);
    let moved = ReadText::new(text, Dialect::Postgresql, sheet.schema(), &mut no_new_id);
    assert!(
        differing_ids(&moved.schema, sheet.schema()).is_empty(),
        "{}",
        moved.text
    );
    moved.text
}

// AC: CM-13.4
#[test]
fn each_of_two_moves_to_the_place_the_diagram_chooses() {
    let lines = "Ref: posts.user_id > users.id\nRef: posts.user_id - users.id\n";
    let settings = ", ref: > users.id, ref: - users.id";
    let one_to_one = json!({ "kind": "one_to_one" });
    for is_second_first in [false, true] {
        let mut sheet = sheet_of_two(&blog("", "", lines), &one_to_one, is_second_first);
        let in_column = moved_to(&sheet, CodeRelationships::InColumn);
        assert!(!in_column.contains("Ref"), "{in_column}");
        for setting in ["ref: > users.id", "ref: - users.id"] {
            assert_eq!(in_column.matches(setting).count(), 1, "{in_column}");
        }
        sheet.text = blog(settings, "", "");
        let separate = moved_to(&sheet, CodeRelationships::Separate);
        assert!(!separate.contains("ref:"), "{separate}");
        for line in lines.lines() {
            assert_eq!(separate.matches(line).count(), 1, "{separate}");
        }
        // One that a column cannot say stays, and the other one moves.
        let text = blog("", "", &format!("Ref: posts.user_id > users.id\n{SECOND}"));
        let second = json!({ "name": "author", "on_delete": "cascade" });
        let sheet = sheet_of_two(&text, &second, is_second_first);
        assert_eq!(
            moved_to(&sheet, CodeRelationships::InColumn),
            blog(", ref: > users.id", "", SECOND)
        );
    }
}

// AC: CM-04.1
#[test]
fn only_a_line_without_a_relationship_is_told() {
    let notices = |sheet: &Sheet, text: &str| -> Vec<String> {
        let read = ReadText::new(
            text.to_owned(),
            Dialect::Postgresql,
            sheet.schema(),
            &mut || panic!("nothing is new"),
        );
        // Either way an edit reads the whole text.
        assert!(read.known_text(Dialect::Postgresql).is_none());
        let found = read.diagnostics.into_iter();
        found.map(|one| one.message).collect()
    };
    for sheet in both_orders_of_two_lines() {
        assert!(notices(&sheet, &sheet.text).is_empty());
        let with_third = format!("{}Ref third: posts.user_id > users.id\n", sheet.text);
        let told = notices(&sheet, &with_third);
        assert_eq!(told.len(), 1, "{told:?}");
        assert!(told[0].contains("links the same columns"), "{told:?}");
    }
}
