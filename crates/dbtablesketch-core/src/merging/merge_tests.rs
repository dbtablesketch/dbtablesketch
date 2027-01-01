//! What the merged document holds where two sides changed it: orders, deletes, sample data and places.

use std::fs;
use std::path::Path;

use serde_json::{Value, json};

use super::merge_documents::Merge;
use super::three_documents::Sides;
use crate::model::Diagram;

/// Both sides in one document, with `mine` for every conflict.
pub(super) struct Merged {
    pub(super) document: Value,
    pub(super) conflicts: Vec<Value>,
    pub(super) other_text_changed: bool,
}

pub(super) fn merge_documents(sides: Sides<'_>) -> Merged {
    let mut merge = Merge::new(sides);
    Merged {
        document: merge.document(),
        other_text_changed: merge.is_other_text_left_out(),
        conflicts: merge
            .conflicts
            .into_iter()
            .map(|conflict| conflict.answer)
            .collect(),
    }
}

/// The blog with a third column in `users`, so that there is an order to change.
fn blog() -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/merge/base.dbts.json");
    let text = fs::read(path).expect("a readable file");
    let mut blog = serde_json::from_slice(&text).expect("JSON");
    add_column(&mut blog, 2, "city");
    blog
}

fn changed(document: &Value, change: impl FnOnce(&mut Value)) -> Value {
    let mut document = document.clone();
    change(&mut document);
    document
}

fn list<'document>(document: &'document mut Value, pointer: &str) -> &'document mut Vec<Value> {
    let list = document.pointer_mut(pointer).expect("a list");
    list.as_array_mut().expect("a list")
}

const USERS_COLUMNS: &str = "/schema/tables/0/columns";

/// Puts a column named like its id in `users`.
fn add_column(document: &mut Value, position: usize, id: &str) {
    let columns = list(document, USERS_COLUMNS);
    let mut column = columns[0].clone();
    column["id"] = id.into();
    column["name"] = id.into();
    columns.insert(position, column);
}

fn names(document: &Value, pointer: &str) -> Vec<String> {
    let objects = document.pointer(pointer).expect("a list");
    let objects = objects.as_array().expect("a list").iter();
    objects
        .map(|object| object["name"].as_str().unwrap_or("-").to_string())
        .collect()
}

/// Merges and checks that the result is a diagram.
fn merge(base: &Value, mine: &Value, other: &Value) -> Merged {
    let merged = merge_documents([base, mine, other]);
    serde_json::from_value::<Diagram>(merged.document.clone()).expect("a diagram");
    merged
}

/// Takes `posts` with its line and its place out, as a delete does.
fn delete_posts(document: &mut Value) {
    list(document, "/schema/tables").remove(1);
    list(document, "/schema/relationships").clear();
    let places = document["layout"]["tables"].as_object_mut();
    places.expect("places").remove("t-posts");
}

fn line_to_posts(id: &str) -> Value {
    let mut line = blog()["schema"]["relationships"][0].clone();
    line["id"] = id.into();
    line["name"] = id.into();
    line
}

// AC: PG-19.2
#[test]
fn two_fields_of_one_column_are_both_in_the_result() {
    let base = blog();
    let renamed = changed(&base, |document| {
        document["schema"]["tables"][0]["columns"][1]["name"] = "mail".into();
    });
    let commented = changed(&base, |document| {
        document["schema"]["tables"][0]["columns"][1]["comment"] = "To write to".into();
    });
    let both = changed(&renamed, |document| {
        document["schema"]["tables"][0]["columns"][1]["comment"] = "To write to".into();
    });
    for (mine, other) in [(&renamed, &commented), (&commented, &renamed)] {
        let merged = merge(&base, mine, other);
        assert_eq!(merged.document, both);
        assert_eq!(merged.conflicts, Vec::<Value>::new());
    }
}

// AC: PG-19.2
#[test]
fn what_both_sides_added_stands_where_each_put_it() {
    let base = blog();
    let mine = changed(&base, |document| add_column(document, 1, "mine"));
    let other = changed(&base, |document| {
        add_column(document, 0, "first");
        add_column(document, 3, "behind_email");
        add_column(document, 4, "behind_that");
    });
    let merged = merge(&base, &mine, &other);
    let expected = [
        "first",
        "id",
        "mine",
        "email",
        "behind_email",
        "behind_that",
        "city",
    ];
    assert_eq!(names(&merged.document, USERS_COLUMNS), expected);
}

// AC: PG-19.2
#[test]
fn an_order_that_one_side_changed_is_taken_and_mine_stays_when_both_did() {
    let base = blog();
    let reversed = changed(&base, |document| list(document, USERS_COLUMNS).reverse());
    let first_moved = changed(&base, |document| {
        list(document, USERS_COLUMNS).swap(0, 1);
    });
    let with_new = changed(&base, |document| add_column(document, 3, "new"));
    let columns = |mine: &Value, other: &Value| {
        let merged = merge(&base, mine, other);
        assert_eq!(merged.conflicts, Vec::<Value>::new());
        names(&merged.document, USERS_COLUMNS)
    };
    assert_eq!(
        columns(&with_new, &reversed),
        ["city", "new", "email", "id"]
    );
    assert_eq!(
        columns(&reversed, &with_new),
        ["city", "new", "email", "id"]
    );
    assert_eq!(columns(&first_moved, &reversed), ["email", "id", "city"]);
}

// AC: PG-19.2
#[test]
fn a_table_that_one_side_deleted_goes_with_its_line_and_its_place() {
    let base = blog();
    let deleted = changed(&base, delete_posts);
    // A color and a place are no reason to ask.
    let colored = changed(&base, |document| {
        document["schema"]["tables"][1]["color"] = "#22c55e".into();
        document["layout"]["tables"]["t-posts"]["x"] = 900.0.into();
    });
    for (mine, other) in [
        (&base, &deleted),
        (&deleted, &base),
        (&colored, &deleted),
        (&deleted, &colored),
    ] {
        let merged = merge(&base, mine, other);
        assert_eq!(merged.document, deleted);
        assert_eq!(merged.conflicts, Vec::<Value>::new());
    }
}

// AC: PG-19.3
#[test]
fn a_table_deleted_on_one_side_and_changed_on_the_other_stays_as_it_is_in_mine() {
    let base = blog();
    let deleted = changed(&base, delete_posts);
    let changed_table = changed(&base, |document| {
        document["schema"]["tables"][1]["name"] = "articles".into();
        list(document, "/schema/relationships").push(line_to_posts("editor"));
        document["layout"]["relationships"]["editor"] = json!({ "bend": { "dx": 5.0, "dy": 6.0 } });
    });
    for (mine, other) in [(&changed_table, &deleted), (&deleted, &changed_table)] {
        let merged = merge(&base, mine, other);
        assert_eq!(merged.document, *mine);
        assert_eq!(merged.conflicts.len(), 1, "{:?}", merged.conflicts);
        assert_eq!(merged.conflicts[0]["key"], "table t-posts deleted");
        let also = merged.conflicts[0]["also"].as_array().expect("changes");
        let ids: Vec<&Value> = also.iter().map(|change| &change["id"]).collect();
        assert_eq!(ids, ["t-posts", "editor"]);
    }
}

// AC: PG-19.2
#[test]
fn cells_of_sample_data_are_merged_one_by_one() {
    let base = blog();
    let with_cell = |row: usize, value: &str| {
        changed(&base, |document| {
            document["schema"]["tables"][0]["records"]["rows"][row][1] = value.into();
        })
    };
    let merged = merge(&base, &with_cell(0, "one"), &with_cell(1, "two"));
    let rows = &merged.document["schema"]["tables"][0]["records"]["rows"];
    assert_eq!([&rows[0][1], &rows[1][1]], ["one", "two"]);
    assert_eq!(merged.conflicts, Vec::<Value>::new());
}

// AC: PG-19.2
#[test]
fn places_never_ask_and_a_move_is_taken_whole_or_not_at_all() {
    let base = blog();
    let with_place = |fields: &[(&str, f64)]| {
        changed(&base, |document| {
            for (field, value) in fields {
                document["layout"]["tables"]["t-users"][*field] = (*value).into();
            }
        })
    };
    let place = |mine: &Value, other: &Value| {
        let merged = merge(&base, mine, other);
        assert_eq!(merged.conflicts, Vec::<Value>::new());
        let place = &merged.document["layout"]["tables"]["t-users"];
        ["x", "y", "width"].map(|field| place[field].as_f64().expect("a number"))
    };
    let moved_across = with_place(&[("x", 40.0)]);
    let moved_down = with_place(&[("y", 80.0), ("width", 300.0)]);
    assert_eq!(place(&moved_across, &moved_down), [40.0, 0.0, 300.0]);
    assert_eq!(place(&moved_down, &moved_across), [0.0, 80.0, 300.0]);
}

// AC: PG-19.2
#[test]
fn a_line_has_the_bend_or_the_route_of_one_side() {
    let base = blog();
    let with_shape = |shape: Value| {
        changed(&base, |document| {
            document["layout"]["relationships"]["r-user-posts"] = shape;
        })
    };
    let bent = with_shape(json!({ "bend": { "dx": 5.0, "dy": 6.0 } }));
    let route = json!({
        "from_side": "left", "to_side": "right", "vertical_xs": [1.0], "horizontal_ys": [],
    });
    let routed = with_shape(json!({ "route": route }));
    assert_eq!(merge(&base, &bent, &routed).document, bent);
    // From a bend to a route, in the other file alone.
    assert_eq!(merge(&bent, &bent, &routed).document, routed);
    // Back to its automatic route.
    assert_eq!(merge(&bent, &bent, &base).document, base);
}

/// `core.wasm` may read a fraction with its last bit off.
#[test]
fn a_fraction_read_with_its_last_bit_off_is_no_change() {
    let number = 370.0_f64 / 3.0;
    let base = changed(&blog(), |document| {
        document["layout"]["tables"]["t-users"]["x"] = number.into();
    });
    let mine = changed(&base, |document| {
        document["layout"]["tables"]["t-users"]["x"] = f64::from_bits(number.to_bits() + 1).into();
    });
    let other = changed(&base, |document| {
        document["layout"]["tables"]["t-users"]["x"] = 500.0.into();
    });
    let merged = merge(&base, &mine, &other).document;
    assert_eq!(merged["layout"]["tables"]["t-users"]["x"], 500.0);
}
