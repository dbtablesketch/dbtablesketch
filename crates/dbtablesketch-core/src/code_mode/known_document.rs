//! What a document had when it was last looked at, as far as its text says it: enough to tell the
//! next change of it without keeping the whole schema.

use super::schema_change::{OrderHashes, order_hashes};
use super::{DiagramChange, SchemaChange};
use crate::model::{CodeRelationships, Diagram, Dialect, Id, Note};

/// The document as it was last seen.
#[derive(Debug, Default)]
pub(crate) struct KnownDocument {
    notes: Vec<Note>,
    dialect: Option<Dialect>,
    code_relationships: CodeRelationships,
    name: String,
    description: String,
    orders: OrderHashes,
}

impl KnownDocument {
    /// Notes what the document has now.
    pub(crate) fn see(&mut self, diagram: &Diagram) {
        self.notes.clone_from(&diagram.schema.notes);
        self.dialect = Some(diagram.dialect);
        self.code_relationships = diagram.settings.code_relationships;
        self.name.clone_from(&diagram.name);
        self.description.clone_from(&diagram.description);
        self.orders = order_hashes(&diagram.schema);
    }

    /// Whether a document was ever seen.
    pub(super) fn is_seen(&self) -> bool {
        self.dialect.is_some()
    }

    /// Where its relationships stood in the text.
    #[cfg(all(feature = "live", feature = "dbml-import"))]
    pub(crate) fn code_relationships(&self) -> CodeRelationships {
        self.code_relationships
    }

    /// The change of the document that touched these ids, which is seen now; `None` when a text says
    /// nothing of it.
    pub(crate) fn change_since(
        &mut self,
        diagram: &Diagram,
        touched: &[Id],
        is_schema_changed: bool,
    ) -> Option<DiagramChange> {
        // A change of notes alone is not told as one of the schema.
        let is_changed = is_schema_changed
            || self.dialect != Some(diagram.dialect)
            || self.notes != diagram.schema.notes;
        let is_other = |known: &str, text: &String| (known != text).then(|| text.clone());
        let code_relationships = diagram.settings.code_relationships;
        let mut change = DiagramChange {
            schema: SchemaChange::default(),
            name: is_other(&self.name, &diagram.name),
            description: is_other(&self.description, &diagram.description),
            code_relationships: (self.code_relationships != code_relationships)
                .then_some(code_relationships),
        };
        if is_changed {
            change.schema = SchemaChange::of_touched(&diagram.schema, touched, &self.orders);
        } else if change == DiagramChange::default() {
            return None;
        }
        self.see(diagram);
        Some(change)
    }
}
