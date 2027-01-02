//! What a text calls the objects that are new in it, so that the server gives each the id it has in
//! the document of whoever typed it.

use std::collections::{HashMap, HashSet};

use super::typed_code::CreatedObject;
use crate::code_mode::SchemaChange;
use crate::document_lookup::ObjectKind;
use crate::model::{Check, Diagram, Id, Index, IndexPart, RelationshipEnd, Table};

/// The objects of `change` with an id in `created_ids`, in that order. `diagram` is the document
/// before the change. An id that the change does not have is left out.
pub fn name_created_objects(
    change: &SchemaChange,
    diagram: &Diagram,
    created_ids: &[Id],
) -> Vec<CreatedObject> {
    let mut found = Found {
        created: created_ids.iter().collect(),
        by_id: HashMap::with_capacity(created_ids.len()),
    };
    if created_ids.is_empty() {
        return Vec::new();
    }
    let set = &change.set;
    for schema in &set.schemas {
        found.add(&schema.id, ObjectKind::Schema, || schema.name.clone());
    }
    for named_enum in &set.enums {
        found.add(&named_enum.id, ObjectKind::Enum, || named_enum.name.clone());
    }
    for group in &set.groups {
        found.add(&group.id, ObjectKind::Group, || group.name.clone());
    }
    for note in &set.notes {
        found.add(&note.id, ObjectKind::Note, || {
            note.name.as_ref().unwrap_or(&note.content).clone()
        });
    }
    for table in &set.tables {
        add_table(table, &mut found);
    }
    let mut new_relationships = set.relationships.iter();
    if new_relationships.any(|one| found.created.contains(&one.id)) {
        let mut names = EndNames::default();
        names.add(&diagram.schema.tables);
        names.add(&set.tables);
        for one in &set.relationships {
            found.add(&one.id, ObjectKind::Relationship, || {
                let ends = || format!("{} > {}", names.name(&one.from), names.name(&one.to));
                one.name.clone().unwrap_or_else(ends)
            });
        }
    }
    let ids = created_ids.iter();
    ids.filter_map(|id| found.by_id.remove(id)).collect()
}

struct Found<'ids> {
    created: HashSet<&'ids Id>,
    by_id: HashMap<Id, CreatedObject>,
}

impl Found<'_> {
    fn add(&mut self, id: &Id, kind: ObjectKind, name: impl FnOnce() -> String) {
        if self.created.contains(id) {
            let object = CreatedObject {
                id: id.clone(),
                kind: kind.name().to_owned(),
                name: name(),
            };
            self.by_id.insert(id.clone(), object);
        }
    }
}

fn add_table(table: &Table, found: &mut Found<'_>) {
    found.add(&table.id, ObjectKind::Table, || table.name.clone());
    let in_table = |name: &str| format!("{}.{name}", table.name);
    let check_name = |check: &Check| in_table(check.name.as_ref().unwrap_or(&check.expression));
    for column in &table.columns {
        found.add(&column.id, ObjectKind::Column, || in_table(&column.name));
        for check in &column.checks {
            found.add(&check.id, ObjectKind::Check, || check_name(check));
        }
    }
    for check in &table.checks {
        found.add(&check.id, ObjectKind::Check, || check_name(check));
    }
    for index in &table.indexes {
        found.add(&index.id, ObjectKind::Index, || {
            in_table(&index_name(table, index))
        });
    }
}

/// The index's name, or what it is made of.
fn index_name(table: &Table, index: &Index) -> String {
    if let Some(name) = &index.name {
        return name.clone();
    }
    let part_name = |part: &IndexPart| match part {
        IndexPart::Column { column_id, .. } => {
            let mut columns = table.columns.iter();
            let column = columns.find(|column| column.id == *column_id);
            column.map_or_else(String::new, |column| column.name.clone())
        }
        IndexPart::Expression { expression, .. } => format!("`{expression}`"),
    };
    let parts: Vec<String> = index.parts.iter().map(part_name).collect();
    format!("({})", parts.join(", "))
}

/// The names of tables and their columns by id.
#[derive(Default)]
struct EndNames<'schema> {
    names: HashMap<&'schema Id, &'schema str>,
}

impl<'schema> EndNames<'schema> {
    fn add(&mut self, tables: &'schema [Table]) {
        for table in tables {
            self.names.insert(&table.id, &table.name);
            let columns = table.columns.iter();
            self.names
                .extend(columns.map(|column| (&column.id, &*column.name)));
        }
    }

    fn name(&self, end: &RelationshipEnd) -> String {
        let name = |id: &Id| self.names.get(id).copied().unwrap_or_default();
        let columns: Vec<&str> = end.column_ids.iter().map(name).collect();
        format!("{}.({})", name(&end.table_id), columns.join(", "))
    }
}
