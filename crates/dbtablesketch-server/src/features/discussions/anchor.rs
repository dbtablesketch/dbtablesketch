//! What a thread is about: an object of the document by its id, or the whole diagram. An object that
//! goes leaves its name to its threads (D27, "Where a thread hangs").

use std::collections::HashSet;

use dbtablesketch_core::defaults::DEFAULT_TABLE_WIDTH;
use dbtablesketch_core::geometry::{ViewOptions, drawn_group_boxes, table_height};
use dbtablesketch_core::model::{Diagram, GroupLayout, Table};
use dbtablesketch_core::schema_names::shown_table_name;
use serde::{Deserialize, Serialize};

/// The most characters of a note's text that stand for its name.
const NOTE_NAME_LENGTH: usize = 80;

/// The name of a note without any text.
const EMPTY_NOTE_NAME: &str = "Empty note";

/// Where a thread hangs, as the API writes it: `kind`, and the `id` of the object.
#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Anchor {
    /// A table.
    Table {
        /// The table's id.
        id: String,
    },
    /// A group.
    Group {
        /// The group's id.
        id: String,
    },
    /// A sticky note.
    Note {
        /// The note's id.
        id: String,
    },
    /// The whole diagram.
    Diagram,
}

impl Anchor {
    /// The kind as the API and the database write it.
    pub fn kind(&self) -> &'static str {
        match self {
            Self::Table { .. } => "table",
            Self::Group { .. } => "group",
            Self::Note { .. } => "note",
            Self::Diagram => "diagram",
        }
    }

    /// The object's id, `None` for the whole diagram.
    pub fn object_id(&self) -> Option<&str> {
        match self {
            Self::Table { id } | Self::Group { id } | Self::Note { id } => Some(id),
            Self::Diagram => None,
        }
    }

    /// The anchor of a stored kind and id, `None` when they do not belong together.
    pub fn from_parts(kind: &str, object_id: Option<String>) -> Option<Self> {
        match (kind, object_id) {
            ("table", Some(id)) => Some(Self::Table { id }),
            ("group", Some(id)) => Some(Self::Group { id }),
            ("note", Some(id)) => Some(Self::Note { id }),
            ("diagram", None) => Some(Self::Diagram),
            _ => None,
        }
    }

    /// Whether the document has the object. An id of another kind is not found.
    pub fn is_in(&self, diagram: &Diagram) -> bool {
        let schema = &diagram.schema;
        match self {
            Self::Table { id } => schema.tables.iter().any(|table| table.id == *id),
            Self::Group { id } => schema.groups.iter().any(|group| group.id == *id),
            Self::Note { id } => schema.notes.iter().any(|note| note.id == *id),
            Self::Diagram => true,
        }
    }
}

/// Where the canvas draws a table or a group.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct DrawnBox {
    /// Its left edge.
    pub x: f64,
    /// Its top edge.
    pub y: f64,
    /// Its width.
    pub width: f64,
    /// Its height.
    pub height: f64,
}

/// An object that a thread can hang on, with the name people know it by.
#[derive(Clone, Debug, PartialEq)]
pub struct NamedObject {
    /// The object.
    pub anchor: Anchor,
    /// Its name: a table's with its schema when people see one, the beginning of a note's text.
    pub name: String,
    /// Where it is, which places the pins on it; `None` for a note, which has none.
    pub drawn_box: Option<DrawnBox>,
}

/// The tables, groups and notes of the diagram.
pub fn objects_of(diagram: &Diagram) -> HashSet<Anchor> {
    let schema = &diagram.schema;
    let tables = schema.tables.iter().map(|table| Anchor::Table {
        id: table.id.clone(),
    });
    let groups = schema.groups.iter().map(|group| Anchor::Group {
        id: group.id.clone(),
    });
    let notes = schema.notes.iter().map(|note| Anchor::Note {
        id: note.id.clone(),
    });
    tables.chain(groups).chain(notes).collect()
}

/// The tables, groups and notes of the diagram with their names and places.
pub fn named_objects(diagram: &Diagram) -> Vec<NamedObject> {
    let schema = &diagram.schema;
    let drawn_groups = drawn_group_boxes(schema, &diagram.layout, ViewOptions::default());
    let tables = schema.tables.iter().map(|table| NamedObject {
        anchor: Anchor::Table {
            id: table.id.clone(),
        },
        name: shown_table_name(diagram, table).into_owned(),
        drawn_box: Some(table_box(diagram, table)),
    });
    let groups = schema.groups.iter().map(|group| NamedObject {
        anchor: Anchor::Group {
            id: group.id.clone(),
        },
        name: group.name.clone(),
        // A group without tables is not drawn, so all there is for it is its stored box.
        drawn_box: drawn_groups
            .get(&group.id)
            .or_else(|| diagram.layout.groups.get(&group.id))
            .map(group_box),
    });
    let notes = schema.notes.iter().map(|note| NamedObject {
        anchor: Anchor::Note {
            id: note.id.clone(),
        },
        name: note_name(&note.content),
        drawn_box: None,
    });
    tables.chain(groups).chain(notes).collect()
}

fn table_box(diagram: &Diagram, table: &Table) -> DrawnBox {
    let place = diagram.layout.tables.get(&table.id);
    let is_collapsed = place.is_some_and(|place| place.collapsed);
    DrawnBox {
        x: place.map_or(0.0, |place| place.x),
        y: place.map_or(0.0, |place| place.y),
        width: place.map_or(DEFAULT_TABLE_WIDTH, |place| place.width),
        height: table_height(table, is_collapsed, ViewOptions::default()),
    }
}

fn group_box(place: &GroupLayout) -> DrawnBox {
    DrawnBox {
        x: place.x,
        y: place.y,
        width: place.width,
        height: place.height,
    }
}

/// The objects of `before` that are not in `after`, each with the name it had.
pub fn names_of_removed(mut before: Vec<NamedObject>, after: &HashSet<Anchor>) -> Vec<NamedObject> {
    before.retain(|object| !after.contains(&object.anchor));
    before
}

/// What a note is called: the beginning of its first line with something in it, as the panel does it.
fn note_name(text: &str) -> String {
    text.lines()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map_or_else(
            || EMPTY_NOTE_NAME.to_owned(),
            |line| line.chars().take(NOTE_NAME_LENGTH).collect(),
        )
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn an_anchor_is_written_and_read_by_its_kind_and_id() {
        let id = "some-id".to_owned();
        for (anchor, written) in [
            (
                Anchor::Table { id: id.clone() },
                json!({ "kind": "table", "id": "some-id" }),
            ),
            (
                Anchor::Group { id: id.clone() },
                json!({ "kind": "group", "id": "some-id" }),
            ),
            (
                Anchor::Note { id },
                json!({ "kind": "note", "id": "some-id" }),
            ),
            (Anchor::Diagram, json!({ "kind": "diagram" })),
        ] {
            assert_eq!(
                serde_json::to_value(&anchor).expect("an anchor is written"),
                written
            );
            assert_eq!(written["kind"], anchor.kind());
            assert_eq!(
                Anchor::from_parts(anchor.kind(), anchor.object_id().map(str::to_owned)),
                Some(anchor.clone())
            );
            assert_eq!(
                serde_json::from_value::<Anchor>(written).expect("an anchor is read"),
                anchor
            );
        }
    }

    #[test]
    fn a_kind_without_its_id_and_an_unknown_kind_are_no_anchor() {
        for refused in [
            json!({ "kind": "table" }),
            json!({ "kind": "column", "id": "some-id" }),
            json!({ "id": "some-id" }),
        ] {
            assert!(serde_json::from_value::<Anchor>(refused).is_err());
        }
        assert_eq!(Anchor::from_parts("table", None), None);
        assert_eq!(Anchor::from_parts("diagram", Some("id".to_owned())), None);
        assert_eq!(Anchor::from_parts("column", Some("id".to_owned())), None);
    }

    #[test]
    fn a_note_is_called_by_the_beginning_of_its_first_line_with_text() {
        assert_eq!(
            note_name("\n  Prices are per day \nmore"),
            "Prices are per day"
        );
        assert_eq!(note_name(" \n"), "Empty note");
        assert_eq!(note_name(""), "Empty note");
        let long_line = "\u{1f600}".repeat(81);
        assert_eq!(note_name(&long_line), "\u{1f600}".repeat(80));
    }

    #[test]
    fn only_what_went_is_named_and_an_id_counts_with_its_kind() {
        let table = |id: &str| Anchor::Table { id: id.to_owned() };
        let group = |id: &str| Anchor::Group { id: id.to_owned() };
        let named = |anchor: Anchor, name: &str| NamedObject {
            anchor,
            name: name.to_owned(),
            drawn_box: None,
        };
        let before = vec![
            named(table("first"), "users"),
            named(table("second"), "sales.orders"),
            named(group("third"), "Sales"),
        ];
        let after = HashSet::from([table("first"), table("third"), table("new")]);
        assert_eq!(
            names_of_removed(before, &after),
            [
                named(table("second"), "sales.orders"),
                named(group("third"), "Sales"),
            ]
        );
    }
}
