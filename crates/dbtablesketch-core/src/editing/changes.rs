//! What an operation changed, as data: the place, the value before and the value after
//! (`09-core-interface.md`, Undo). A batch is rolled back and a step is undone from these, newest
//! first.
//!
//! A place is an id with the position it had. The position is only where to look first: the list
//! is searched when another object is there, so taking back thousands of changes that nothing came
//! between searches no list.

use serde_json::Value;

use crate::document_lookup::ObjectKind;
use crate::model::{
    Check, Column, Diagram, Dialect, Enum, Group, GroupLayout, Id, Index, Note, NoteLayout,
    RecordValue, Records, Relationship, RelationshipLayout, Schema, Settings, Table, TableLayout,
};

/// What holds a list, by its position in the document as it is now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ListOwner {
    /// The diagram: tables, relationships, groups, notes, enums and schemas.
    Diagram,
    /// The table at this position: columns, indexes and checks.
    Table(usize),
    /// A column: checks.
    Column {
        /// The table's position.
        table_position: usize,
        /// The column's position in the table.
        column_position: usize,
    },
}

impl ListOwner {
    /// The table that holds the list, or whose column does.
    fn table(self, document: &mut Diagram) -> &mut Table {
        match self {
            Self::Diagram => unreachable!(),
            Self::Table(table_position) | Self::Column { table_position, .. } => {
                &mut document.schema.tables[table_position]
            }
        }
    }
}

/// An object by its id, and where it was.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ObjectPlace {
    /// The object's id.
    pub id: Id,
    /// Its position in its list when the change was made.
    pub position: usize,
}

impl ObjectPlace {
    /// The place of the object at `position`.
    pub(super) fn at<Object: ListedObject>(objects: &[Object], position: usize) -> Self {
        Self {
            id: objects[position].id().clone(),
            position,
        }
    }

    /// Where the object is in the list now, looked for where it was first.
    pub(super) fn find(&self, objects: &dyn ObjectList) -> Option<usize> {
        find_object(objects, &self.id, self.position)
    }
}

/// The position of the object with this id, looked for at `expected` first.
pub(super) fn find_object(objects: &dyn ObjectList, id: &str, expected: usize) -> Option<usize> {
    if objects.id_at(expected).is_some_and(|known| known == id) {
        return Some(expected);
    }
    (0..objects.count()).find(|&position| objects.id_at(position).is_some_and(|known| known == id))
}

/// What holds a list, by ids.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OwnerPlace {
    /// The diagram.
    Diagram,
    /// A table.
    Table(ObjectPlace),
    /// A column of a table.
    Column {
        /// The table.
        table: ObjectPlace,
        /// The column.
        column: ObjectPlace,
    },
}

impl OwnerPlace {
    /// The place of `owner`.
    pub(super) fn of(document: &Diagram, owner: ListOwner) -> Self {
        let tables = &document.schema.tables;
        match owner {
            ListOwner::Diagram => Self::Diagram,
            ListOwner::Table(position) => Self::Table(ObjectPlace::at(tables, position)),
            ListOwner::Column {
                table_position,
                column_position,
            } => Self::Column {
                table: ObjectPlace::at(tables, table_position),
                column: ObjectPlace::at(&tables[table_position].columns, column_position),
            },
        }
    }

    /// Where the owner is now, or none when it is gone.
    pub(super) fn find(&self, document: &Diagram) -> Option<ListOwner> {
        let tables = &document.schema.tables;
        Some(match self {
            Self::Diagram => ListOwner::Diagram,
            Self::Table(table) => ListOwner::Table(table.find(tables)?),
            Self::Column { table, column } => {
                let table_position = table.find(tables)?;
                ListOwner::Column {
                    table_position,
                    column_position: column.find(&tables[table_position].columns)?,
                }
            }
        })
    }
}

/// An object with an id that stands in a list of the document.
pub trait ListedObject {
    /// The object's id.
    fn id(&self) -> &Id;
}

macro_rules! document_objects {
    ($($object:ident),+) => {
        /// An object of any kind that stands in a list. Each is typed and in a box of its own: as
        /// JSON, thousands of tables take too much memory and time.
        #[derive(Debug, Clone, PartialEq)]
        #[allow(missing_docs, reason = "each is named as its type")]
        pub enum DocumentObject {
            $($object(Box<$object>)),+
        }

        impl DocumentObject {
            /// The object's kind.
            pub fn kind(&self) -> ObjectKind {
                match self {
                    $(Self::$object(_) => ObjectKind::$object),+
                }
            }

            /// The object's id.
            pub fn id(&self) -> &Id {
                match self {
                    $(Self::$object(object) => &object.id),+
                }
            }

            /// The object's fields, as the file writes them.
            pub(crate) fn to_json(&self) -> Value {
                match self {
                    $(Self::$object(object) => serde_json::to_value(object)),+
                }
                .unwrap_or_default()
            }

            /// The object of `kind` with these fields, or none when they do not make one.
            pub(super) fn from_json(kind: ObjectKind, fields: Value) -> Option<Self> {
                match kind {
                    $(ObjectKind::$object => {
                        serde_json::from_value(fields).ok().map(Self::$object)
                    })+
                    ObjectKind::Diagram => None,
                }
            }
        }

        $(
            impl ListedObject for $object {
                fn id(&self) -> &Id {
                    &self.id
                }
            }

            impl From<$object> for DocumentObject {
                fn from(object: $object) -> Self {
                    Self::$object(Box::new(object))
                }
            }

            impl From<DocumentObject> for $object {
                fn from(object: DocumentObject) -> Self {
                    match object {
                        DocumentObject::$object(object) => *object,
                        _ => unreachable!(),
                    }
                }
            }
        )+
    };
}

document_objects!(
    Schema,
    Enum,
    Table,
    Column,
    Index,
    Check,
    Relationship,
    Group,
    Note
);

impl DocumentObject {
    /// The object without the parts that change on their own ([`Table::own_fields`]).
    pub(super) fn own_fields(&self) -> Self {
        match self {
            Self::Table(table) => table.own_fields().into(),
            other => other.clone(),
        }
    }

    /// Puts the own fields of `fields` in the place of the object's own.
    pub(super) fn set_own_fields(&mut self, mut fields: Self) {
        if let (Self::Table(table), Self::Table(fields)) = (&mut *self, &mut fields) {
            fields.take_parts(table);
        }
        *self = fields;
    }
}

impl Table {
    /// The table without its columns, indexes, checks and sample data. Those change on their own,
    /// so a change of the table's color keeps no copy of them.
    pub fn own_fields(&self) -> Self {
        Self {
            id: self.id.clone(),
            schema_id: self.schema_id.clone(),
            name: self.name.clone(),
            alias: self.alias.clone(),
            comment: self.comment.clone(),
            color: self.color.clone(),
            group_id: self.group_id.clone(),
            columns: Vec::new(),
            indexes: Vec::new(),
            checks: Vec::new(),
            records: None,
        }
    }

    /// Takes the parts of `table` that change on their own.
    fn take_parts(&mut self, table: &mut Self) {
        self.columns = std::mem::take(&mut table.columns);
        self.indexes = std::mem::take(&mut table.indexes);
        self.checks = std::mem::take(&mut table.checks);
        self.records = table.records.take();
    }
}

/// A list of objects of one kind. `core.wasm` holds these methods once for each kind, so they are
/// few and short, and everything else works on any list.
pub(crate) trait ObjectList {
    /// How many objects there are.
    fn count(&self) -> usize;

    /// The id of the object at `position`.
    fn id_at(&self, position: usize) -> Option<&Id>;

    /// Inserts an object of the list's kind.
    fn insert_object(&mut self, position: usize, object: DocumentObject);

    /// Removes the object at `position`.
    fn remove_object(&mut self, position: usize) -> DocumentObject;

    /// Lets two objects change places.
    fn swap_objects(&mut self, position: usize, other: usize);
}

impl dyn ObjectList + '_ {
    /// Takes the object at `position` out to change it, without moving the ones behind it: the last
    /// one stands there until [`put_back`](Self::put_back).
    pub(super) fn take_out(&mut self, position: usize) -> DocumentObject {
        let last = self.count() - 1;
        self.swap_objects(position, last);
        self.remove_object(last)
    }

    /// The own fields of the object at `position`.
    pub(super) fn own_fields_at(&mut self, position: usize) -> DocumentObject {
        let object = self.take_out(position);
        let fields = object.own_fields();
        self.put_back(position, object);
        fields
    }

    /// Puts the object that was taken out back at `position`, and the last one where it was.
    pub(super) fn put_back(&mut self, position: usize, object: DocumentObject) {
        let last = self.count();
        self.insert_object(last, object);
        self.swap_objects(position, last);
    }
}

impl<Object> ObjectList for Vec<Object>
where
    Object: ListedObject + From<DocumentObject> + Into<DocumentObject>,
{
    fn count(&self) -> usize {
        self.len()
    }

    fn id_at(&self, position: usize) -> Option<&Id> {
        self.get(position).map(ListedObject::id)
    }

    fn insert_object(&mut self, position: usize, object: DocumentObject) {
        self.insert(position, object.into());
    }

    fn remove_object(&mut self, position: usize) -> DocumentObject {
        self.remove(position).into()
    }

    fn swap_objects(&mut self, position: usize, other: usize) {
        self.swap(position, other);
    }
}

/// The list of the objects of `kind` that `owner` holds.
pub(super) fn list_of(
    document: &mut Diagram,
    kind: ObjectKind,
    owner: ListOwner,
) -> &mut dyn ObjectList {
    match kind {
        ObjectKind::Schema => &mut document.schema.schemas,
        ObjectKind::Enum => &mut document.schema.enums,
        ObjectKind::Table => &mut document.schema.tables,
        ObjectKind::Relationship => &mut document.schema.relationships,
        ObjectKind::Group => &mut document.schema.groups,
        ObjectKind::Note => &mut document.schema.notes,
        ObjectKind::Column => &mut owner.table(document).columns,
        ObjectKind::Index => &mut owner.table(document).indexes,
        ObjectKind::Check => {
            let table = owner.table(document);
            match owner {
                ListOwner::Column {
                    column_position, ..
                } => &mut table.columns[column_position].checks,
                _ => &mut table.checks,
            }
        }
        ObjectKind::Diagram => unreachable!(),
    }
}

/// The position of the object of `kind` with this id in the diagram's own lists.
pub fn position_of(document: &mut Diagram, kind: ObjectKind, id: &str) -> Option<usize> {
    find_object(list_of(document, kind, ListOwner::Diagram), id, 0)
}

/// Puts `fields` in the place of the own fields of the object at `position` and moves it to `target`.
fn put_own_fields(
    objects: &mut dyn ObjectList,
    position: usize,
    target: usize,
    fields: DocumentObject,
) {
    if position == target {
        let mut object = objects.take_out(position);
        object.set_own_fields(fields);
        objects.put_back(position, object);
    } else {
        let mut object = objects.remove_object(position);
        object.set_own_fields(fields);
        objects.insert_object(target.min(objects.count()), object);
    }
}

/// An object that came (nothing before), went (nothing after), changed or moved in its list. One
/// that came or went is whole; of one that changed only its own fields are here
/// ([`Table::own_fields`]).
#[derive(Debug, Clone, PartialEq)]
pub struct ObjectChange {
    /// What holds the list.
    pub owner: OwnerPlace,
    /// The object before the change.
    pub before: Option<DocumentObject>,
    /// The object after it.
    pub after: Option<DocumentObject>,
    /// Its position before the change; the one after it for an object that came.
    pub position_before: usize,
    /// Its position after the change; the one before it for an object that went.
    pub position_after: usize,
}

impl ObjectChange {
    /// Takes the change back; nothing happens when what it changed is gone.
    fn take_back(self, document: &mut Diagram) {
        let Some(object) = self.after.as_ref().or(self.before.as_ref()) else {
            return;
        };
        let Some(owner) = self.owner.find(document) else {
            return;
        };
        let objects = list_of(document, object.kind(), owner);
        let position = match &self.after {
            Some(after) => find_object(objects, after.id(), self.position_after),
            None => None,
        };
        match (self.before, position) {
            (Some(before), Some(position)) => {
                let stays = self.position_before == self.position_after;
                let target = if stays {
                    position
                } else {
                    self.position_before
                };
                put_own_fields(objects, position, target, before);
            }
            (Some(before), None) if self.after.is_none() => {
                objects.insert_object(self.position_before.min(objects.count()), before);
            }
            (None, Some(position)) => {
                objects.remove_object(position);
            }
            _ => {}
        }
    }
}

macro_rules! places {
    ($($kind:ident($layout:ident) in $places:ident),+) => {
        /// An object's place on the canvas, or the shape of a relationship's line.
        #[derive(Debug, Clone, PartialEq)]
        #[allow(missing_docs, reason = "each is named as the kind of its object")]
        pub enum Place {
            $($kind($layout)),+
        }

        impl Place {
            /// The kind of the object with the place.
            pub fn kind(&self) -> ObjectKind {
                match self {
                    $(Self::$kind(_) => ObjectKind::$kind),+
                }
            }

            /// The place's fields, as the file writes them.
            pub(super) fn to_json(&self) -> Value {
                match self {
                    $(Self::$kind(layout) => serde_json::to_value(layout)),+
                }
                .unwrap_or_default()
            }

            /// The place of an object of `kind` with these fields, or none when they do not make
            /// one.
            pub(super) fn from_json(kind: ObjectKind, fields: Value) -> Option<Self> {
                match kind {
                    $(ObjectKind::$kind => {
                        serde_json::from_value(fields).ok().map(Self::$kind)
                    })+
                    _ => None,
                }
            }
        }

        /// The place of the object of `kind` with this id.
        pub(super) fn place_of(document: &Diagram, kind: ObjectKind, id: &str) -> Option<Place> {
            match kind {
                $(ObjectKind::$kind => {
                    document.layout.$places.get(id).cloned().map(Place::$kind)
                })+
                _ => None,
            }
        }

        $(impl From<$layout> for Place {
            fn from(layout: $layout) -> Self {
                Self::$kind(layout)
            }
        })+

        /// Gives the object with this id a place, and gives the one it had.
        pub(super) fn put_place(document: &mut Diagram, id: &str, place: Place) -> Option<Place> {
            match place {
                $(Place::$kind(layout) => {
                    let places = &mut document.layout.$places;
                    places.insert(id.to_string(), layout).map(Place::$kind)
                })+
            }
        }

        /// Takes the place of the object with this id away, and gives it.
        pub(super) fn remove_place(
            document: &mut Diagram,
            kind: ObjectKind,
            id: &str,
        ) -> Option<Place> {
            match kind {
                $(ObjectKind::$kind => document.layout.$places.remove(id).map(Place::$kind),)+
                _ => None,
            }
        }
    };
}

places!(
    Table(TableLayout) in tables,
    Group(GroupLayout) in groups,
    Note(NoteLayout) in notes,
    Relationship(RelationshipLayout) in relationships
);

/// A place on the canvas that came, went or changed.
#[derive(Debug, Clone, PartialEq)]
pub struct PlaceChange {
    /// The object with the place.
    pub id: Id,
    /// The place before the change.
    pub before: Option<Place>,
    /// The place after it.
    pub after: Option<Place>,
}

impl PlaceChange {
    fn take_back(self, document: &mut Diagram) {
        if let Some(before) = self.before {
            put_place(document, &self.id, before);
        } else if let Some(after) = self.after {
            remove_place(document, after.kind(), &self.id);
        }
    }
}

/// A change of a table's sample data as a whole.
#[derive(Debug, Clone, PartialEq)]
pub struct RecordsChange {
    /// The table.
    pub table: ObjectPlace,
    /// The sample data before the change.
    pub before: Option<Records>,
    /// The sample data after it.
    pub after: Option<Records>,
}

/// A change of one cell of a table's sample data.
#[derive(Debug, Clone, PartialEq)]
pub struct CellChange {
    /// The table.
    pub table: ObjectPlace,
    /// The row's position; rows have no id.
    pub row: usize,
    /// The column of the cell.
    pub column_id: Id,
    /// The value before the change.
    pub before: RecordValue,
    /// The value after it.
    pub after: RecordValue,
}

impl CellChange {
    /// The value the cell has now, or none when it is gone.
    pub(super) fn current(&self, document: &Diagram) -> Option<RecordValue> {
        let tables = &document.schema.tables;
        let records = tables[self.table.find(tables)?].records.as_ref()?;
        let column = records
            .columns
            .iter()
            .position(|id| *id == self.column_id)?;
        records.rows.get(self.row)?.get(column).cloned()
    }

    fn take_back(self, document: &mut Diagram) {
        let tables = &mut document.schema.tables;
        let Some(position) = self.table.find(tables) else {
            return;
        };
        if let Some(records) = &mut tables[position].records
            && let Some(column) = records.columns.iter().position(|id| *id == self.column_id)
            && let Some(row) = records.rows.get_mut(self.row)
        {
            row[column] = self.before;
        }
    }
}

/// A field of the diagram itself with its value, or the diagram as a whole.
#[derive(Debug, Clone, PartialEq)]
pub enum DiagramValue {
    /// The name.
    Name(String),
    /// The description.
    Description(String),
    /// The database it is designed for.
    Dialect(Dialect),
    /// The editor's settings.
    Settings(Box<Settings>),
    /// Whether the diagram is locked, which is one of the settings but changed by itself.
    IsLocked(bool),
    /// Everything, when another document takes its place. The value after such a change is not kept
    /// (none): it would be a second copy of the document, only to compare with.
    Whole(Option<Box<Diagram>>),
}

impl DiagramValue {
    /// The value the document has now in the same field, but not the diagram as a whole.
    pub(super) fn current(&self, document: &Diagram) -> Option<Self> {
        Some(match self {
            Self::Name(_) => Self::Name(document.name.clone()),
            Self::Description(_) => Self::Description(document.description.clone()),
            Self::Dialect(_) => Self::Dialect(document.dialect),
            Self::Settings(_) => Self::Settings(Box::new(document.settings.clone())),
            Self::IsLocked(_) => Self::IsLocked(document.settings.locked),
            Self::Whole(_) => return None,
        })
    }

    /// The field's name in the file.
    pub(crate) fn field(&self) -> &'static str {
        match self {
            Self::Name(_) => "name",
            Self::Description(_) => "description",
            Self::Dialect(_) => "dialect",
            Self::Settings(_) => "settings",
            Self::IsLocked(_) => "settings.locked",
            Self::Whole(_) => "document",
        }
    }

    /// Puts the value in the document, and gives the one it takes the place of.
    pub(super) fn put_in(self, document: &mut Diagram) -> Self {
        use std::mem::replace;
        match self {
            Self::Name(name) => Self::Name(replace(&mut document.name, name)),
            Self::Description(description) => {
                Self::Description(replace(&mut document.description, description))
            }
            Self::Dialect(dialect) => Self::Dialect(replace(&mut document.dialect, dialect)),
            Self::Settings(mut settings) => {
                std::mem::swap(&mut document.settings, &mut settings);
                Self::Settings(settings)
            }
            Self::IsLocked(is_locked) => {
                Self::IsLocked(replace(&mut document.settings.locked, is_locked))
            }
            Self::Whole(mut diagram) => {
                if let Some(diagram) = &mut diagram {
                    std::mem::swap(document, diagram);
                }
                Self::Whole(diagram)
            }
        }
    }
}

/// A change of the diagram itself.
#[derive(Debug, Clone, PartialEq)]
pub struct DiagramChange {
    /// The value before the change.
    pub before: DiagramValue,
    /// The value after it.
    pub after: DiagramValue,
}

/// One change of the document.
#[derive(Debug, Clone, PartialEq)]
pub enum Change {
    /// An object that stands in a list.
    Object(ObjectChange),
    /// A place on the canvas.
    Place(Box<PlaceChange>),
    /// A table's sample data.
    Records(Box<RecordsChange>),
    /// One cell of a table's sample data.
    Cell(Box<CellChange>),
    /// The diagram itself.
    Diagram(DiagramChange),
}

impl Change {
    /// Whether another document took the place of this one.
    pub(crate) fn is_of_whole_document(&self) -> bool {
        matches!(self, Self::Diagram(change) if matches!(change.before, DiagramValue::Whole(_)))
    }

    /// Whether the diagram was locked or unlocked, which is no part of an undo step (DM-12.4).
    pub(crate) fn is_of_lock(&self) -> bool {
        matches!(self, Self::Diagram(change) if matches!(change.before, DiagramValue::IsLocked(_)))
    }

    /// Whether no DBML text says anything of the change: a place on the canvas, or the lock.
    #[cfg(feature = "live")]
    pub(crate) fn is_beside_text(&self) -> bool {
        matches!(self, Self::Place(_)) || self.is_of_lock()
    }

    /// Whether the step with this change goes back whole or not at all (RT-05.5).
    pub(crate) fn needs_whole_step(&self) -> bool {
        let is_dialect = matches!(self, Self::Diagram(change) if matches!(change.before, DiagramValue::Dialect(_)));
        is_dialect || self.is_of_whole_document()
    }

    /// The change that makes this one again after it was taken back, and the other way round.
    pub fn reversed(mut self) -> Self {
        use std::mem::swap;
        match &mut self {
            Self::Object(change) => {
                swap(&mut change.before, &mut change.after);
                swap(&mut change.position_before, &mut change.position_after);
            }
            Self::Place(change) => swap(&mut change.before, &mut change.after),
            Self::Records(change) => swap(&mut change.before, &mut change.after),
            Self::Cell(change) => swap(&mut change.before, &mut change.after),
            Self::Diagram(change) => swap(&mut change.before, &mut change.after),
        }
        self
    }

    /// Puts what was before the change back, whatever is there now.
    pub(super) fn take_back(self, document: &mut Diagram) {
        match self {
            Self::Object(change) => change.take_back(document),
            Self::Place(change) => change.take_back(document),
            Self::Records(change) => {
                let tables = &mut document.schema.tables;
                if let Some(position) = change.table.find(tables) {
                    tables[position].records = change.before;
                }
            }
            Self::Cell(change) => change.take_back(document),
            Self::Diagram(change) => {
                change.before.put_in(document);
            }
        }
    }
}

/// Takes changes back, newest first, that nothing came after (a batch that failed). An undo goes
/// through `revert.rs`, which leaves what somebody else changed since.
pub fn undo_all(changes: Vec<Change>, document: &mut Diagram) {
    for change in changes.into_iter().rev() {
        change.take_back(document);
    }
}
