//! Whether what `changes.revert` would put back follows the file format. The changes come from a
//! browser, so an object in them may break a rule that its type alone does not show.

use std::collections::HashSet;

use serde_json::{Value, json};

use super::changes::{Change, DiagramValue, DocumentObject};
use crate::document_lookup::ObjectKind;
use crate::file_format::schema_problems;
use crate::model::{Diagram, Records};
use crate::protocol::{CoreFailure, ErrorCode};

/// Collects what the changes would put back in a file of its own, which is checked as one that is
/// opened.
#[derive(Debug)]
pub struct ChangeChecks {
    file: Value,
    place_count: usize,
}

impl ChangeChecks {
    /// Nothing collected yet, for changes of `document`.
    pub fn new(document: &Diagram) -> Self {
        let file = json!({
            "format": document.format, "format_version": document.format_version,
            "id": document.id, "name": document.name, "description": "", "dialect": document.dialect,
            "settings": document.settings,
            "schema": { "schemas": [], "enums": [], "tables": [], "relationships": [],
                "groups": [], "notes": [] },
            "layout": { "tables": {}, "groups": {}, "notes": {}, "relationships": {} },
            "dbml_text": null, "meta": document.meta,
        });
        Self {
            file,
            place_count: 0,
        }
    }

    /// Adds what the change would put back. Sample data whose rows do not fit its columns fails at
    /// once, since the next change may be of one of its cells.
    pub fn add(&mut self, change: &Change) -> Result<(), CoreFailure> {
        match change {
            Change::Object(change) => {
                let Some(object) = &change.before else {
                    return Ok(());
                };
                if let DocumentObject::Table(table) = object {
                    require_rows_that_fit(table.records.as_ref())?;
                }
                let fields = object.to_json();
                match object.kind() {
                    ObjectKind::Column => self.add_to_table("columns", json!([fields])),
                    ObjectKind::Index => self.add_to_table("indexes", json!([fields])),
                    ObjectKind::Check => self.add_to_table("checks", json!([fields])),
                    kind => self.add_object(kind, fields),
                }
            }
            Change::Place(change) => {
                if let Some(place) = &change.before {
                    // An id of its own for each: two changes of one place are both checked.
                    self.place_count += 1;
                    let id = format!("place-{}", self.place_count);
                    self.file["layout"][section(place.kind())][id] = place.to_json();
                }
            }
            Change::Records(change) => {
                require_rows_that_fit(change.before.as_ref())?;
                self.add_to_table("records", json!(change.before));
            }
            Change::Cell(change) => {
                let records = json!({ "columns": [change.column_id], "rows": [[change.before]] });
                self.add_to_table("records", records);
            }
            Change::Diagram(change) => {
                let value = match &change.before {
                    DiagramValue::Settings(settings) => json!(settings),
                    DiagramValue::Name(name) => json!(name),
                    // Any text is a description, and a dialect is one of its type.
                    _ => return Ok(()),
                };
                // A later value would hide this one, so it is checked now.
                self.file[change.before.field()] = value;
                self.finish()?;
            }
        }
        Ok(())
    }

    /// Fails with `invalid_op` when something that was added does not follow the file format.
    pub fn finish(&self) -> Result<(), CoreFailure> {
        match schema_problems(&self.file).first() {
            Some(problem) => Err(invalid(problem)),
            None => Ok(()),
        }
    }

    fn add_object(&mut self, kind: ObjectKind, fields: Value) {
        if let Some(objects) = self.file["schema"][section(kind)].as_array_mut() {
            objects.push(fields);
        }
    }

    /// Adds a table that has only this part.
    fn add_to_table(&mut self, part: &str, value: Value) {
        let mut table = json!({
            "id": "table", "schema_id": null, "name": "table", "alias": null, "comment": "",
            "color": null, "group_id": null, "columns": [], "indexes": [], "checks": [],
            "records": null,
        });
        table[part] = value;
        self.add_object(ObjectKind::Table, table);
    }
}

/// Where the file has the objects of `kind`, and their places.
fn section(kind: ObjectKind) -> &'static str {
    match kind {
        ObjectKind::Schema => "schemas",
        ObjectKind::Enum => "enums",
        ObjectKind::Relationship => "relationships",
        ObjectKind::Group => "groups",
        ObjectKind::Note => "notes",
        _ => "tables",
    }
}

/// Every row needs one value for each column, and no column comes twice.
fn require_rows_that_fit(records: Option<&Records>) -> Result<(), CoreFailure> {
    let Some(records) = records else {
        return Ok(());
    };
    let columns: HashSet<&str> = records.columns.iter().map(String::as_str).collect();
    let column_count = records.columns.len();
    if columns.len() != column_count || records.rows.iter().any(|row| row.len() != column_count) {
        return Err(invalid("the rows of sample data do not fit its columns"));
    }
    Ok(())
}

fn invalid(problem: &str) -> CoreFailure {
    CoreFailure::new(ErrorCode::InvalidOp, format!("changes.revert: {problem}"))
}
