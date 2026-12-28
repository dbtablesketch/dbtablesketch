//! What a thread is about: an object of the document by its id, or the whole diagram.

use dbtablesketch_core::model::Diagram;
use serde::{Deserialize, Serialize};

/// Where a thread hangs, as the API writes it: `kind`, and the `id` of the object.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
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
}
