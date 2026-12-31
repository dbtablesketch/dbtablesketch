//! The counted naming styles (AI-04.1) of the diagrams in `packages/core-protocol/fixtures/naming-styles/`,
//! whose README says how each name counts.

use std::fs;
use std::path::Path;

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::naming_styles::{NamingStyle, count_naming_styles};
use serde_json::Value;

fn read_fixture(file_name: &str) -> Vec<u8> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/naming-styles")
        .join(file_name);
    fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

// AC: AI-04.1
#[test]
fn ai_04_1_the_styles_of_each_diagram_are_the_golden_ones() {
    for case in ["snake-case", "camel-case", "pascal-case", "mixed", "empty"] {
        let document = read_document(&read_fixture(&format!("{case}.dbts.json")))
            .unwrap_or_else(|_| panic!("{case} opens"))
            .diagram;
        let golden: Value = serde_json::from_slice(&read_fixture(&format!("{case}.counts.json")))
            .expect("the counts are JSON");

        let styles = serde_json::to_value(count_naming_styles(&document)).expect("they are JSON");

        assert_eq!(styles, golden, "{case}");
    }
}

// AC: AI-04.1
#[test]
fn ai_04_1_a_name_has_one_style() {
    use NamingStyle::{CamelCase, OneWord, Other, PascalCase, SnakeCase};
    for (name, style) in [
        ("order_items", SnakeCase),
        ("line_2", SnakeCase),
        ("users", OneWord),
        ("address2", OneWord),
        ("straße", OneWord),
        ("orderItems", CamelCase),
        ("userID", CamelCase),
        ("Users", PascalCase),
        ("OrderItems", PascalCase),
        ("ORDER_ITEMS", Other),
        ("ID", Other),
        ("Order_Items", Other),
        ("order_Items", Other),
        ("order__items", Other),
        ("order_", Other),
        ("_order", Other),
        ("order-items", Other),
        ("order items", Other),
        ("2nd_line", Other),
        ("名前", Other),
        ("", Other),
    ] {
        assert_eq!(NamingStyle::of(name), style, "{name:?}");
    }
}
