//! What a merge has to ask (PG-19.3): one field with two new values, or an object that one side
//! deleted and the other changed. The app makes the sentences; here are the ids, names and values.

use serde_json::Value;

use super::three_documents::{NO_VALUE, Sides};
use crate::tools::{id_of, json_object};

/// The object a conflict is about.
#[derive(Clone, Copy)]
pub(super) struct ConflictObject<'document> {
    /// Its kind; `diagram` for the diagram itself.
    pub(super) kind: &'static str,
    /// The object as `mine` has it, or as the other has it when `mine` does not.
    pub(super) object: &'document Value,
    /// The name of the table it is in, null when it is in none.
    pub(super) table_name: &'document Value,
}

impl ConflictObject<'_> {
    /// A conflict with everything null that not every one has. `detail` makes the key of this one
    /// among those of the object.
    fn conflict(&self, detail: &str, own_fields: &[(&str, &Value)]) -> Value {
        let id = id_of(self.object);
        let mut conflict = json_object(&[
            ("key", &format!("{} {id} {detail}", self.kind).into()),
            ("kind", &self.kind.into()),
            ("id", &self.object["id"]),
            ("name", &self.object["name"]),
            ("table_name", self.table_name),
            ("field", &NO_VALUE),
            ("row", &NO_VALUE),
            ("before", &NO_VALUE),
            ("mine", &NO_VALUE),
            ("other", &NO_VALUE),
            ("deleted_by", &NO_VALUE),
            ("also", &Value::Array(Vec::new())),
        ]);
        for (name, value) in own_fields {
            conflict[*name] = (*value).clone();
        }
        conflict
    }

    /// Both sides gave the field another value.
    pub(super) fn field_conflict(&self, field: &str, [before, mine, other]: Sides<'_>) -> Value {
        self.conflict(
            field,
            &[
                ("field", &field.into()),
                ("before", before),
                ("mine", mine),
                ("other", other),
            ],
        )
    }

    /// Both sides gave a cell of the sample data another value; the object is its column.
    pub(super) fn cell_conflict(&self, row: usize, [before, mine, other]: Sides<'_>) -> Value {
        self.conflict(
            &format!("records {row}"),
            &[
                ("field", &"records".into()),
                ("row", &row.into()),
                ("before", before),
                ("mine", mine),
                ("other", other),
            ],
        )
    }

    /// One side deleted the object, and the other made the changes in `also`.
    pub(super) fn delete_conflict(&self, deleted_by: &str, also: Vec<Value>) -> Value {
        self.conflict(
            "deleted",
            &[
                ("deleted_by", &deleted_by.into()),
                ("also", &Value::Array(also)),
            ],
        )
    }
}
