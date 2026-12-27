//! What a revert leaves has to fit together (RT-05.3, RT-05.4): an added object that something
//! still needs stays, and what came back without what it names loses the name, as the delete of
//! that object would have done.

use std::collections::HashMap;

use super::change_recorder::ChangeRecorder;
use super::changes::{DocumentObject, ListOwner};
use super::revert::Revert;
use crate::document_lookup::{ObjectKind, collect_object_ids};
use crate::model::{Column, ColumnType, Diagram, Id, IndexPart, Records, Table};

/// Something that names an object the document does not have, by its position.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Misfit {
    /// A table or a note in a group.
    Group(ObjectKind, usize),
    /// A table or an enum in a schema.
    Schema(ObjectKind, usize),
    /// A column with the type of an enum.
    Enum {
        table_position: usize,
        column_position: usize,
    },
    /// An index of a column.
    Index {
        table_position: usize,
        index_position: usize,
    },
    /// A table's sample data of a column.
    Records(usize),
    /// A relationship to a table or a column.
    Relationship(usize),
}

/// Calls `visit` with each misfit, the id of the object it is in and what is missing.
pub(super) fn visit_misfits(
    document: &Diagram,
    visit: &mut dyn FnMut(Misfit, &Id, ObjectKind, &Id),
) {
    let schema = &document.schema;
    let known = collect_object_ids(document);
    let mut visit_missing = |kind: ObjectKind, id: Option<&Id>, misfit: Misfit, holder: &Id| {
        if let Some(id) = id
            && known.get(id.as_str()) != Some(&kind)
        {
            visit(misfit, holder, kind, id);
        }
    };
    for (position, named_enum) in schema.enums.iter().enumerate() {
        let misfit = Misfit::Schema(ObjectKind::Enum, position);
        let schema_id = named_enum.schema_id.as_ref();
        visit_missing(ObjectKind::Schema, schema_id, misfit, &named_enum.id);
    }
    for (position, note) in schema.notes.iter().enumerate() {
        let misfit = Misfit::Group(ObjectKind::Note, position);
        visit_missing(ObjectKind::Group, note.group_id.as_ref(), misfit, &note.id);
    }
    for (table_position, table) in schema.tables.iter().enumerate() {
        let misfit = Misfit::Schema(ObjectKind::Table, table_position);
        let schema_id = table.schema_id.as_ref();
        visit_missing(ObjectKind::Schema, schema_id, misfit, &table.id);
        let misfit = Misfit::Group(ObjectKind::Table, table_position);
        visit_missing(
            ObjectKind::Group,
            table.group_id.as_ref(),
            misfit,
            &table.id,
        );
        for (column_position, column) in table.columns.iter().enumerate() {
            if let ColumnType::NamedEnum { enum_id, .. } = &column.column_type {
                let misfit = Misfit::Enum {
                    table_position,
                    column_position,
                };
                visit_missing(ObjectKind::Enum, Some(enum_id), misfit, &column.id);
            }
        }
    }
    let mut tables: HashMap<&str, &Table> = HashMap::new();
    for (table_position, table) in schema.tables.iter().enumerate() {
        tables.insert(&table.id, table);
        for (index_position, index) in table.indexes.iter().enumerate() {
            for part in &index.parts {
                if let IndexPart::Column { column_id, .. } = part
                    && !has_column(table, column_id)
                {
                    let misfit = Misfit::Index {
                        table_position,
                        index_position,
                    };
                    visit(misfit, &index.id, ObjectKind::Column, column_id);
                }
            }
        }
        for column_id in table.records.iter().flat_map(|records| &records.columns) {
            if !has_column(table, column_id) {
                let misfit = Misfit::Records(table_position);
                visit(misfit, &table.id, ObjectKind::Column, column_id);
            }
        }
    }
    for (position, relationship) in schema.relationships.iter().enumerate() {
        let misfit = Misfit::Relationship(position);
        for end in [&relationship.from, &relationship.to] {
            let Some(table) = tables.get(end.table_id.as_str()) else {
                visit(misfit, &relationship.id, ObjectKind::Table, &end.table_id);
                continue;
            };
            for column_id in &end.column_ids {
                if !has_column(table, column_id) {
                    visit(misfit, &relationship.id, ObjectKind::Column, column_id);
                }
            }
        }
    }
}

fn has_column(table: &Table, column_id: &str) -> bool {
    table.columns.iter().any(|column| column.id == column_id)
}

/// The sample data without the columns the table does not have; none when no column is left.
fn records_that_fit(table: &Table) -> Option<Records> {
    let records = table.records.as_ref()?;
    let fits: Vec<bool> = (records.columns.iter())
        .map(|column_id| has_column(table, column_id))
        .collect();
    if !fits.contains(&true) {
        return None;
    }
    let mut records = records.clone();
    let mut fits_again = fits.iter();
    records
        .columns
        .retain(|_| fits_again.next().is_some_and(|fits| *fits));
    for row in &mut records.rows {
        let mut fits = fits.iter();
        row.retain(|_| fits.next().is_some_and(|fits| *fits));
    }
    Some(records)
}

/// Gives a column that came back without its enum the type of a new column. Its default was a value
/// of the enum.
fn leave_enum(column: &mut Column, default_type: &ColumnType) {
    column.column_type = match default_type {
        ColumnType::NamedEnum { .. } => ColumnType::Named {
            name: "text".to_string(),
            params: Vec::new(),
            array_dims: 0,
            values: None,
        },
        named => named.clone(),
    };
    column.default = None;
}

impl Revert {
    /// Finds added objects that something still needs, which stay, and takes out of what was put
    /// back what is gone. What was wrong before the revert is left alone.
    pub(super) fn make_fit(&mut self, document: &mut Diagram, recorder: &mut ChangeRecorder) {
        if self.went.is_empty() && self.put_back.is_empty() {
            return;
        }
        let mut needed: Vec<(ObjectKind, Id)> = Vec::new();
        let mut misfits: Vec<(Misfit, Id, bool)> = Vec::new();
        visit_misfits(document, &mut |misfit, holder, kind, missing| {
            if self.went.contains(missing) {
                needed.push((kind, missing.clone()));
            } else if self.put_back.contains(holder) {
                let is_whole = self.came_back.contains(holder);
                misfits.push((misfit, holder.clone(), is_whole));
            }
        });
        for (kind, id) in &needed {
            self.refusals.let_stay(*kind, id);
        }
        if !needed.is_empty() {
            return;
        }
        misfits.dedup();
        // Last first, so that the positions of the others stay.
        for (misfit, id, is_whole) in misfits.into_iter().rev() {
            self.fix(document, recorder, misfit, &id, is_whole);
        }
    }

    fn fix(
        &mut self,
        document: &mut Diagram,
        recorder: &mut ChangeRecorder,
        misfit: Misfit,
        id: &Id,
        is_whole: bool,
    ) {
        match misfit {
            Misfit::Group(kind, position) => {
                self.keep(id, "group_id");
                let owner = ListOwner::Diagram;
                recorder.change_at(document, kind, owner, position, |object| match object {
                    DocumentObject::Table(table) => table.group_id = None,
                    DocumentObject::Note(note) => note.group_id = None,
                    _ => {}
                });
            }
            Misfit::Schema(kind, position) => {
                self.keep(id, "schema_id");
                let owner = ListOwner::Diagram;
                recorder.change_at(document, kind, owner, position, |object| match object {
                    DocumentObject::Table(table) => table.schema_id = None,
                    DocumentObject::Enum(named_enum) => named_enum.schema_id = None,
                    _ => {}
                });
            }
            Misfit::Enum {
                table_position,
                column_position,
            } => {
                self.keep(id, "type");
                if !is_whole {
                    self.refusals.leave_field(id, "type");
                    return;
                }
                let default_type = document.settings.default_column_type.clone();
                let owner = ListOwner::Table(table_position);
                recorder.change_at(
                    document,
                    ObjectKind::Column,
                    owner,
                    column_position,
                    |object| {
                        if let DocumentObject::Column(column) = object {
                            leave_enum(column, &default_type);
                        }
                    },
                );
            }
            Misfit::Index {
                table_position,
                index_position,
            } => {
                self.keep(id, "parts");
                let table = &document.schema.tables[table_position];
                let mut parts = table.indexes[index_position].parts.clone();
                parts.retain(|part| match part {
                    IndexPart::Column { column_id, .. } => has_column(table, column_id),
                    IndexPart::Expression { .. } => true,
                });
                let (kind, owner) = (ObjectKind::Index, ListOwner::Table(table_position));
                if !parts.is_empty() {
                    recorder.change_at(document, kind, owner, index_position, |object| {
                        if let DocumentObject::Index(index) = object {
                            index.parts = parts;
                        }
                    });
                } else if !is_whole {
                    self.refusals.leave_field(id, "parts");
                } else if !self.leave_away(id) {
                    // It came back inside its table, which does come back.
                    recorder.remove_at(document, kind, owner, index_position);
                }
            }
            Misfit::Records(table_position) => {
                self.keep(id, "records");
                let records = records_that_fit(&document.schema.tables[table_position]);
                recorder.replace_records(document, table_position, records);
            }
            Misfit::Relationship(position) => {
                if !is_whole {
                    self.keep(id, "from");
                    self.refusals.leave_field(id, "from");
                    self.refusals.leave_field(id, "to");
                } else if self.leave_away(id) {
                    let name = document.schema.relationships[position].name.clone();
                    self.refusals.not_restored.push((id.clone(), name));
                }
            }
        }
    }
}
