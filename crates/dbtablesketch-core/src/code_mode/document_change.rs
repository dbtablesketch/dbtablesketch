//! What a good text changes in the document: the schema, the places of what came and went, and
//! the diagram's name and description. It is made through the change recorder, as an operation is,
//! so an undo step of code mode holds changes as every other step does.

use std::collections::{BTreeMap, HashMap, HashSet};

#[cfg(feature = "live")]
use serde::{Deserialize, Serialize};

use super::SchemaChange;
use crate::document_lookup::ObjectKind;
use crate::editing::{ChangeRecorder, DiagramValue, ListOwner, Place};
use crate::model::{
    Check, Column, ColumnType, Diagram, GroupLayout, Id, Index, Layout, NoteLayout, Relationship,
    RelationshipLayout, SchemaSection, Table, TableLayout,
};

/// New places by object id; `None` takes the place away.
type Places<Layout> = Vec<(Id, Option<Layout>)>;

/// A change of places on the canvas. A batch of typed code carries it to every copy.
#[derive(Debug, Clone, Default, PartialEq)]
#[cfg_attr(feature = "live", derive(Serialize, Deserialize))]
pub struct LayoutChange {
    /// Tables.
    pub tables: Places<TableLayout>,
    /// Groups.
    pub groups: Places<GroupLayout>,
    /// Notes.
    pub notes: Places<NoteLayout>,
    /// Relationships' lines.
    pub relationships: Places<RelationshipLayout>,
}

fn record_places<Layout: Into<Place>>(
    document: &mut Diagram,
    recorder: &mut ChangeRecorder,
    kind: ObjectKind,
    changes: Places<Layout>,
) {
    for (id, place) in changes {
        match place {
            Some(place) => recorder.set_place(document, id, place),
            None => recorder.remove_place(document, kind, &id),
        }
    }
}

/// Takes away the places that the `removed` objects have in `places`.
fn without_removed<Layout>(removed: &[Id], places: &BTreeMap<Id, Layout>) -> Places<Layout> {
    let with_place = removed.iter().filter(|id| places.contains_key(*id));
    with_place.map(|id| (id.clone(), None)).collect()
}

/// The places that differ in `after`.
#[cfg(all(feature = "live", feature = "dbml-import"))]
fn other_places<Layout: Clone + PartialEq>(
    before: &BTreeMap<Id, Layout>,
    after: &BTreeMap<Id, Layout>,
) -> Places<Layout> {
    let gone = before.keys().filter(|id| !after.contains_key(*id));
    let gone = gone.map(|id| (id.clone(), None));
    let set = after
        .iter()
        .filter(|(id, place)| before.get(*id) != Some(*place));
    let set = set.map(|(id, place)| (id.clone(), Some(place.clone())));
    gone.chain(set).collect()
}

impl LayoutChange {
    /// Whether every place stays as it is.
    #[cfg(feature = "live")]
    pub fn is_empty(&self) -> bool {
        *self == Self::default()
    }

    /// The objects whose places change.
    #[cfg(feature = "live")]
    pub fn ids(&self) -> impl Iterator<Item = &Id> {
        let tables = self.tables.iter().map(|(id, _)| id);
        let groups = self.groups.iter().map(|(id, _)| id);
        let notes = self.notes.iter().map(|(id, _)| id);
        let relationships = self.relationships.iter().map(|(id, _)| id);
        tables.chain(groups).chain(notes).chain(relationships)
    }

    /// The change that makes `before` into `after`.
    #[cfg(all(feature = "live", feature = "dbml-import"))]
    pub fn between(before: &Layout, after: &Layout) -> Self {
        Self {
            tables: other_places(&before.tables, &after.tables),
            groups: other_places(&before.groups, &after.groups),
            notes: other_places(&before.notes, &after.notes),
            relationships: other_places(&before.relationships, &after.relationships),
        }
    }

    /// The places a change of the schema takes away, and the lines it turns around. Called before
    /// the schema changes.
    pub fn following(change: &SchemaChange, schema: &SchemaSection, layout: &Layout) -> Self {
        let mut relationships = without_removed(&change.removed, &layout.relationships);
        for relationship in &change.set.relationships {
            let Some(line) = layout.relationships.get(&relationship.id) else {
                continue;
            };
            let mut known = schema.relationships.iter();
            if known.any(|known| known.id == relationship.id && is_turned(known, relationship)) {
                relationships.push((relationship.id.clone(), Some(turned_line(line.clone()))));
            }
        }
        Self {
            tables: without_removed(&change.removed, &layout.tables),
            groups: without_removed(&change.removed, &layout.groups),
            notes: without_removed(&change.removed, &layout.notes),
            relationships,
        }
    }

    /// Changes the places in `document`.
    pub fn record(self, document: &mut Diagram, recorder: &mut ChangeRecorder) {
        record_places(document, recorder, ObjectKind::Table, self.tables);
        record_places(document, recorder, ObjectKind::Group, self.groups);
        record_places(document, recorder, ObjectKind::Note, self.notes);
        record_places(
            document,
            recorder,
            ObjectKind::Relationship,
            self.relationships,
        );
    }
}

/// Whether `new` is `known` written from its other side.
fn is_turned(known: &Relationship, new: &Relationship) -> bool {
    known.from == new.to && known.to == new.from && known.from != known.to
}

/// The same line drawn from its other end.
fn turned_line(mut line: RelationshipLayout) -> RelationshipLayout {
    if let Some(route) = &mut line.route {
        std::mem::swap(&mut route.from_side, &mut route.to_side);
        route.vertical_xs.reverse();
        route.horizontal_ys.reverse();
    }
    line
}

/// A change of the document, but for the places on the canvas.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct DocumentChange {
    /// The database objects.
    pub schema: SchemaChange,
    /// The diagram's new name.
    pub name: Option<String>,
    /// The diagram's new description.
    pub description: Option<String>,
}

impl DocumentChange {
    /// Changes `document`.
    pub fn record(self, document: &mut Diagram, recorder: &mut ChangeRecorder) {
        let (lists, removed) = self.schema.into_lists();
        for list in lists {
            recorder.change_list(document, ListOwner::Diagram, list, &removed);
        }
        let name = self.name.map(DiagramValue::Name);
        let description = self.description.map(DiagramValue::Description);
        for value in [name, description].into_iter().flatten() {
            recorder.replace_value(document, value);
        }
    }
}

/// The ids `change` touches, for the `changed` event: every object that is new, changed or gone,
/// the parts of its tables that are, and the tables that show a changed enum. Called before the
/// schema changes.
pub fn touched_ids(change: &SchemaChange, schema: &SchemaSection) -> Vec<Id> {
    let mut touched = Vec::new();
    let changed_ids: HashSet<&Id> = change
        .set_ids()
        .into_iter()
        .chain(&change.removed)
        .collect();
    let mut new_tables: HashMap<&Id, &Table> = HashMap::new();
    new_tables.extend(change.set.tables.iter().map(|table| (&table.id, table)));
    let shows_changed_enum = |table: &Table| {
        table.columns.iter().any(|column| {
            matches!(&column.column_type, ColumnType::NamedEnum { enum_id, .. } if changed_ids.contains(enum_id))
        })
    };
    for table in &schema.tables {
        if changed_ids.contains(&table.id) {
            touched.push(table.id.clone());
            touch_parts(Some(table), new_tables.remove(&table.id), &mut touched);
        } else if shows_changed_enum(table) {
            touched.push(table.id.clone());
        }
    }
    for table in &change.set.tables {
        if new_tables.contains_key(&table.id) {
            touched.push(table.id.clone());
            touch_parts(None, Some(table), &mut touched);
        }
    }
    let table_ids: HashSet<Id> = touched.iter().cloned().collect();
    let others = change.set_ids().into_iter().chain(&change.removed);
    touched.extend(others.filter(|id| !table_ids.contains(*id)).cloned());
    touched
}

/// Adds the columns, indexes and checks that differ between what a table was and what it is.
fn touch_parts(before: Option<&Table>, after: Option<&Table>, touched: &mut Vec<Id>) {
    let mut known: HashMap<&Id, TablePart<'_>> = HashMap::new();
    if let Some(before) = before {
        for_each_part(before, &mut |id, part| {
            known.insert(id, part);
        });
    }
    if let Some(after) = after {
        for_each_part(after, &mut |id, part| {
            if known.remove(id).as_ref() != Some(&part) {
                touched.push(id.clone());
            }
        });
    }
    if let Some(before) = before {
        for_each_part(before, &mut |id, _| {
            if known.contains_key(id) {
                touched.push(id.clone());
            }
        });
    }
}

/// A part of a table, to compare it with what it was.
#[derive(PartialEq)]
enum TablePart<'table> {
    Column(&'table Column),
    Index(&'table Index),
    Check(&'table Check),
}

fn for_each_part<'table>(
    table: &'table Table,
    visit: &mut dyn FnMut(&'table Id, TablePart<'table>),
) {
    for column in &table.columns {
        visit(&column.id, TablePart::Column(column));
        for check in &column.checks {
            visit(&check.id, TablePart::Check(check));
        }
    }
    for index in &table.indexes {
        visit(&index.id, TablePart::Index(index));
    }
    for check in &table.checks {
        visit(&check.id, TablePart::Check(check));
    }
}
