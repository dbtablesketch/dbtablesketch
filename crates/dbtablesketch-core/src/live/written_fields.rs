//! What a batch wrote: the fields it set and the objects that came or went, taken from its changes
//! as data. From these the server tells whose value a batch took the place of (RT-01.4).

use std::collections::{BTreeMap, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::document_lookup::ids_in_table;
use crate::editing::{Change, DiagramValue, DocumentObject, ObjectChange, OwnerPlace};
use crate::model::{Diagram, Id, RecordValue, Records};

/// The field of a place on the canvas and of a line's shape, as `changes.revert` names it.
const LAYOUT: &str = "layout";
/// The field of a table's sample data as a whole.
const RECORDS: &str = "records";
/// The field of one cell of it.
const CELL: &str = "cell";
/// The field of the diagram's lock.
const LOCK_FIELD: &str = "settings.locked";

/// The cell of a table's sample data that a field is about.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct WrittenCell {
    /// The row's position.
    pub row: usize,
    /// The column.
    pub column_id: Id,
}

/// A field of an object that got another value.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct WrittenField {
    /// The object.
    pub id: Id,
    /// The field's name as `changes.revert` has it, but `settings.` and its name for one of the
    /// settings.
    pub field: String,
    /// The cell, when the field is `cell`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cell: Option<WrittenCell>,
    /// Whether the core set it because of a change of something else, such as a check that names a
    /// renamed column. Nobody is told of these.
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_derived: bool,
}

impl WrittenField {
    fn new(id: &Id, field: impl Into<String>) -> Self {
        Self {
            id: id.clone(),
            field: field.into(),
            cell: None,
            is_derived: false,
        }
    }

    /// Whether somebody is told when another value takes the place of this one (RT-01.4).
    pub(super) fn is_announced(&self) -> bool {
        !self.is_layout() && !self.is_derived
    }

    /// Whether it is a place or a shape on the canvas.
    pub fn is_layout(&self) -> bool {
        self.field == LAYOUT
    }

    /// Whether the value of `other` is no longer there once this one is set.
    pub(super) fn overwrites(&self, other: &Self) -> bool {
        let is_part_of_records = |field: &Self| field.field == RECORDS || field.field == CELL;
        self == other
            || (self.id == other.id
                && self.field != other.field
                && is_part_of_records(self)
                && is_part_of_records(other))
    }
}

/// What happened to a name.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NameChange {
    /// An object with it came.
    Added,
    /// The object with it went.
    Deleted,
    /// An object had it before, or has it now.
    Renamed,
}

/// A name that came, went or changed. Typed code names objects by it, so when that no longer fits
/// this tells who took the name away or gave it to something else (RT-06.4).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct WrittenName {
    /// The object.
    pub id: Id,
    /// Its kind: `schema`, `enum`, `table`, `column` or `group`.
    pub kind: String,
    /// The name; for a new name of an object there is one of these for the old name too.
    pub name: String,
    /// The name of the table that a column is in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub table: Option<String>,
    /// What happened to it.
    pub change: NameChange,
}

/// What a batch wrote. The server stores it with the batch: its JSON leaves out what is empty, and is
/// read whether a later version added a field or took one away.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct WrittenFields {
    /// The fields that got another value, each once, but not those of objects that came.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub fields: Vec<WrittenField>,
    /// The objects that came, with the parts of a table.
    #[serde(skip_serializing_if = "HashSet::is_empty")]
    pub came: HashSet<Id>,
    /// The objects that went, with the parts of a table.
    #[serde(skip_serializing_if = "HashSet::is_empty")]
    pub went: HashSet<Id>,
    /// The names that came, went or changed, but not those of the columns of a table that came or
    /// went.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub names: Vec<WrittenName>,
    /// Whether another document took the place of the whole one. Then the rest does not say what
    /// changed.
    #[serde(skip_serializing_if = "is_false")]
    pub is_whole_document: bool,
}

impl WrittenFields {
    /// What the `operations` wrote in `document`, whose `changes` they are, oldest first.
    pub fn of(document: &Diagram, operations: &[Value], changes: &[Change]) -> Self {
        let mut named = HashSet::from([document.id.as_str()]);
        for operation in operations {
            collect_texts(operation, &mut named);
        }
        Self::collect(document, changes, |id| named.contains(id))
    }

    /// What typed code wrote in `document`, whose `changes` they are, oldest first. A person typed
    /// all of it.
    pub(super) fn of_typed_code(document: &Diagram, changes: &[Change]) -> Self {
        Self::collect(document, changes, |_| true)
    }

    fn collect(document: &Diagram, changes: &[Change], is_named: impl Fn(&str) -> bool) -> Self {
        let mut written = Self::default();
        let mut fields = Vec::new();
        for change in changes {
            match change {
                Change::Object(change) => {
                    written.add_object(change, &mut fields);
                    written.add_names(document, change);
                }
                Change::Place(change) => fields.push(WrittenField::new(&change.id, LAYOUT)),
                Change::Records(change) => add_records(
                    &change.table.id,
                    change.before.as_ref(),
                    change.after.as_ref(),
                    &mut fields,
                ),
                Change::Cell(change) => {
                    if change.before != change.after {
                        fields.push(cell_field(&change.table.id, change.row, &change.column_id));
                    }
                }
                Change::Diagram(change) => {
                    if change.before == change.after {
                        continue;
                    }
                    match (&change.before, &change.after) {
                        (DiagramValue::Whole(_), _) => written.is_whole_document = true,
                        (DiagramValue::Settings(before), DiagramValue::Settings(after)) => {
                            for name in changed_names(&json!(before), &json!(after)) {
                                let field = format!("settings.{name}");
                                fields.push(WrittenField::new(&document.id, field));
                            }
                        }
                        (_, after) => {
                            fields.push(WrittenField::new(&document.id, after.field()));
                        }
                    }
                }
            }
        }
        for field in &mut fields {
            // Who deletes a group or a schema takes the objects out of it, which is no derived change.
            let is_membership = ["group_id", "schema_id"].contains(&field.field.as_str());
            field.is_derived = !is_membership && !is_named(&field.id);
        }
        let mut seen = HashSet::new();
        fields.retain(|field| !written.came.contains(&field.id) && seen.insert(field.clone()));
        written.fields = fields;
        written
    }

    fn add_object(&mut self, change: &ObjectChange, fields: &mut Vec<WrittenField>) {
        match (&change.before, &change.after) {
            (Some(before), Some(after)) => {
                let names = changed_names(&before.to_json(), &after.to_json());
                fields.extend(
                    names
                        .into_iter()
                        .map(|name| WrittenField::new(after.id(), name)),
                );
                if change.position_before != change.position_after {
                    fields.push(WrittenField::new(after.id(), "position"));
                }
            }
            (None, Some(object)) => self.came.extend(ids_in(object)),
            (Some(object), None) => self.went.extend(ids_in(object)),
            (None, None) => {}
        }
    }

    fn add_names(&mut self, document: &Diagram, change: &ObjectChange) {
        let (before, after) = (change.before.as_ref(), change.after.as_ref());
        let names = [before.and_then(name_of), after.and_then(name_of)];
        let Some(object) = after.or(before).filter(|_| names[0] != names[1]) else {
            return;
        };
        let name_change = match (before, after) {
            (None, _) => NameChange::Added,
            (_, None) => NameChange::Deleted,
            _ => NameChange::Renamed,
        };
        let table = match &change.owner {
            OwnerPlace::Table(place) => {
                let mut tables = document.schema.tables.iter();
                let table = tables.find(|table| table.id == place.id);
                table.map(|table| table.name.clone())
            }
            _ => None,
        };
        let names = names.into_iter().flatten().map(|name| WrittenName {
            id: object.id().clone(),
            kind: object.kind().name().to_owned(),
            name: name.to_owned(),
            table: table.clone(),
            change: name_change,
        });
        self.names.extend(names);
    }

    /// Whether the batch changed nothing but places and shapes on the canvas.
    #[cfg(feature = "dbml-import")]
    pub(super) fn is_only_layout(&self) -> bool {
        !self.is_whole_document
            && self.came.is_empty()
            && self.went.is_empty()
            && self.fields.iter().all(WrittenField::is_layout)
    }

    /// Whether the batch locked or unlocked the diagram.
    pub(super) fn is_about_lock(&self) -> bool {
        self.fields.iter().any(|field| field.field == LOCK_FIELD)
    }

    /// Whether the batch set nothing that anybody is told of.
    pub(super) fn is_unannounced(&self) -> bool {
        !self.is_whole_document
            && self.came.is_empty()
            && self.went.is_empty()
            && !self.fields.iter().any(WrittenField::is_announced)
    }

    /// Whether the batch added the object, took it away or set a field of it, but for its layout.
    pub(super) fn is_about(&self, id: &str) -> bool {
        let is_field_of = |field: &WrittenField| field.id == id && !field.is_layout();
        self.came.contains(id) || self.went.contains(id) || self.fields.iter().any(is_field_of)
    }
}

/// Whether a flag is off, which stored JSON leaves out.
fn is_false(flag: &bool) -> bool {
    !flag
}

/// Adds every text in the value, the ids that an operation names among them.
fn collect_texts<'value>(value: &'value Value, texts: &mut HashSet<&'value str>) {
    match value {
        Value::String(text) => {
            texts.insert(text);
        }
        Value::Array(values) => {
            for value in values {
                collect_texts(value, texts);
            }
        }
        Value::Object(fields) => {
            for value in fields.values() {
                collect_texts(value, texts);
            }
        }
        _ => {}
    }
}

/// The name that a DBML text knows an object by, for the kinds whose names an error can be about.
fn name_of(object: &DocumentObject) -> Option<&str> {
    match object {
        DocumentObject::Schema(schema) => Some(&schema.name),
        DocumentObject::Enum(named_enum) => Some(&named_enum.name),
        DocumentObject::Table(table) => Some(&table.name),
        DocumentObject::Column(column) => Some(&column.name),
        DocumentObject::Group(group) => Some(&group.name),
        _ => None,
    }
}

/// The object's id and those of its parts.
fn ids_in(object: &DocumentObject) -> Vec<Id> {
    match object {
        DocumentObject::Table(table) => ids_in_table(table).into_iter().map(Id::from).collect(),
        DocumentObject::Column(column) => std::iter::once(&column.id)
            .chain(column.checks.iter().map(|check| &check.id))
            .cloned()
            .collect(),
        object => vec![object.id().clone()],
    }
}

/// The names of the fields that differ between two versions of one object.
fn changed_names(before: &Value, after: &Value) -> Vec<String> {
    let fields = before.as_object().into_iter().flatten();
    fields
        .filter(|(name, value)| after[name.as_str()] != **value)
        .map(|(name, _)| name.clone())
        .collect()
}

fn cell_field(table_id: &Id, row: usize, column_id: &Id) -> WrittenField {
    WrittenField {
        id: table_id.clone(),
        field: CELL.to_string(),
        cell: Some(WrittenCell {
            row,
            column_id: column_id.clone(),
        }),
        is_derived: false,
    }
}

/// Adds the cells that differ while the rows stay as many: a deleted column takes its cells out of
/// every row, which sets none of the others. Otherwise the sample data is written as a whole.
fn add_records(
    table_id: &Id,
    before: Option<&Records>,
    after: Option<&Records>,
    fields: &mut Vec<WrittenField>,
) {
    let (Some(before), Some(after)) = (before, after) else {
        if before.is_some() || after.is_some() {
            fields.push(WrittenField::new(table_id, RECORDS));
        }
        return;
    };
    if before.rows.len() != after.rows.len() {
        fields.push(WrittenField::new(table_id, RECORDS));
        return;
    }
    let positions_before: BTreeMap<&Id, usize> = before.columns.iter().zip(0..).collect();
    for (position, column_id) in after.columns.iter().enumerate() {
        let position_before = positions_before.get(column_id);
        for (row, (cells_before, cells)) in before.rows.iter().zip(&after.rows).enumerate() {
            let value_before: Option<&RecordValue> =
                position_before.and_then(|&position| cells_before.get(position));
            if value_before != cells.get(position) {
                fields.push(cell_field(table_id, row, column_id));
            }
        }
    }
}
