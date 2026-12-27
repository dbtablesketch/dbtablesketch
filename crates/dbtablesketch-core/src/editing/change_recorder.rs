//! Records every change an operation makes to the document, so a batch can be rolled back when one
//! of its operations fails (a batch is atomic) and undone later as one step
//! (`09-core-interface.md`, Editing and History; `change-recorder.ts` in the TypeScript core).
//! Operations change the document only through it. What it keeps is data (`changes.rs`).

use super::changes::{
    CellChange, Change, DiagramChange, DiagramValue, DocumentObject, ListOwner, ObjectChange,
    ObjectPlace, OwnerPlace, Place, PlaceChange, RecordsChange, list_of, put_place, remove_place,
    undo_all,
};
use crate::document_lookup::ObjectKind;
use crate::model::{Diagram, Id, RecordValue, Records};

/// The changes made so far, oldest first.
#[derive(Debug, Default)]
pub struct ChangeRecorder {
    changes: Vec<Change>,
}

impl ChangeRecorder {
    /// A recorder with nothing recorded.
    pub fn new() -> Self {
        Self::default()
    }

    /// Inserts `object` into the list of its kind that `owner` holds, at `position`.
    pub fn insert_at(
        &mut self,
        document: &mut Diagram,
        owner: ListOwner,
        position: usize,
        object: impl Into<DocumentObject>,
    ) {
        self.insert_object(document, owner, position, object.into());
    }

    fn insert_object(
        &mut self,
        document: &mut Diagram,
        owner: ListOwner,
        position: usize,
        object: DocumentObject,
    ) {
        let after = Some(object.clone());
        list_of(document, object.kind(), owner).insert_object(position, object);
        self.push_object(document, owner, [position; 2], None, after);
    }

    /// Removes the object at `position` from the list of the objects of `kind` that `owner` holds.
    pub fn remove_at(
        &mut self,
        document: &mut Diagram,
        kind: ObjectKind,
        owner: ListOwner,
        position: usize,
    ) {
        let removed = list_of(document, kind, owner).remove_object(position);
        self.push_object(document, owner, [position; 2], Some(removed), None);
    }

    /// Puts `object` in the place of the one at `position`; a table keeps the parts it has
    /// ([`Table::own_fields`](crate::model::Table::own_fields)).
    pub fn replace_at(
        &mut self,
        document: &mut Diagram,
        owner: ListOwner,
        position: usize,
        object: impl Into<DocumentObject>,
    ) {
        let object = object.into();
        self.change_at(document, object.kind(), owner, position, |current| {
            current.set_own_fields(object);
        });
    }

    /// Moves the object at `position` to `target` in the list of the objects of `kind`.
    pub fn move_to(
        &mut self,
        document: &mut Diagram,
        kind: ObjectKind,
        owner: ListOwner,
        position: usize,
        target: usize,
    ) {
        let objects = list_of(document, kind, owner);
        let object = objects.remove_object(position);
        let fields = Some(object.own_fields());
        objects.insert_object(target, object);
        self.push_object(document, owner, [position, target], fields.clone(), fields);
    }

    /// Changes own fields of the object of `kind` at `position`: all it has, but for the parts of a
    /// table ([`Table::own_fields`](crate::model::Table::own_fields)).
    pub fn change_at(
        &mut self,
        document: &mut Diagram,
        kind: ObjectKind,
        owner: ListOwner,
        position: usize,
        change: impl FnOnce(&mut DocumentObject),
    ) {
        let objects = list_of(document, kind, owner);
        let mut object = objects.take_out(position);
        let before = Some(object.own_fields());
        change(&mut object);
        let after = Some(object.own_fields());
        objects.put_back(position, object);
        self.push_object(document, owner, [position; 2], before, after);
    }

    fn push_object(
        &mut self,
        document: &Diagram,
        owner: ListOwner,
        [position_before, position_after]: [usize; 2],
        before: Option<DocumentObject>,
        after: Option<DocumentObject>,
    ) {
        self.changes.push(Change::Object(ObjectChange {
            owner: OwnerPlace::of(document, owner),
            before,
            after,
            position_before,
            position_after,
        }));
    }

    /// Gives the object with this id a place on the canvas.
    pub fn set_place(&mut self, document: &mut Diagram, id: Id, place: impl Into<Place>) {
        self.put_place(document, id, place.into());
    }

    fn put_place(&mut self, document: &mut Diagram, id: Id, place: Place) {
        let after = Some(place.clone());
        let before = put_place(document, &id, place);
        self.push_place(id, before, after);
    }

    /// Takes the place of the object of `kind` with this id away; nothing happens when it has none.
    pub fn remove_place(&mut self, document: &mut Diagram, kind: ObjectKind, id: &str) {
        let before = remove_place(document, kind, id);
        if before.is_some() {
            self.push_place(id.to_string(), before, None);
        }
    }

    fn push_place(&mut self, id: Id, before: Option<Place>, after: Option<Place>) {
        self.changes
            .push(Change::Place(Box::new(PlaceChange { id, before, after })));
    }

    /// Puts `records` in the place of the table's sample data.
    pub fn replace_records(
        &mut self,
        document: &mut Diagram,
        table_position: usize,
        records: Option<Records>,
    ) {
        let tables = &mut document.schema.tables;
        let table = ObjectPlace::at(tables, table_position);
        let after = records.clone();
        let before = std::mem::replace(&mut tables[table_position].records, records);
        self.changes.push(Change::Records(Box::new(RecordsChange {
            table,
            before,
            after,
        })));
    }

    /// Puts `value` in a cell of the table's sample data, which it has.
    pub fn replace_cell(
        &mut self,
        document: &mut Diagram,
        table_position: usize,
        row: usize,
        column_position: usize,
        value: RecordValue,
    ) {
        let tables = &mut document.schema.tables;
        let table = ObjectPlace::at(tables, table_position);
        let records = tables[table_position]
            .records
            .as_mut()
            .expect("the table's records stay while its cells change");
        let after = value.clone();
        let before = std::mem::replace(&mut records.rows[row][column_position], value);
        self.changes.push(Change::Cell(Box::new(CellChange {
            table,
            row,
            column_id: records.columns[column_position].clone(),
            before,
            after,
        })));
    }

    /// Puts a value in a field of the diagram itself, or another document in its place.
    pub fn replace_value(&mut self, document: &mut Diagram, value: DiagramValue) {
        let after = match &value {
            DiagramValue::Whole(_) => DiagramValue::Whole(None),
            value => value.clone(),
        };
        let before = value.put_in(document);
        self.changes
            .push(Change::Diagram(DiagramChange { before, after }));
    }

    /// Takes `change` back, which the document still has as it is.
    pub(super) fn take_back(&mut self, document: &mut Diagram, change: Change) {
        if change.is_of_whole_document()
            && let Change::Diagram(change) = change
        {
            return self.replace_value(document, change.before);
        }
        self.changes.push(change.clone().reversed());
        change.take_back(document);
    }

    /// How many changes are recorded, for [`Self::roll_back_to`].
    pub(super) fn change_count(&self) -> usize {
        self.changes.len()
    }

    /// The changes recorded after the first `count`.
    #[cfg(feature = "live")]
    pub(super) fn changes_after(&self, count: usize) -> &[Change] {
        &self.changes[count..]
    }

    /// Takes back what was recorded after the first `count` changes, newest first.
    pub(super) fn roll_back_to(&mut self, document: &mut Diagram, count: usize) {
        undo_all(self.changes.split_off(count), document);
    }

    /// Takes back everything recorded so far, newest first.
    pub fn roll_back(&mut self, document: &mut Diagram) {
        self.roll_back_to(document, 0);
    }

    /// The recorded changes, oldest first, for the history entry.
    pub fn into_changes(self) -> Vec<Change> {
        self.changes
    }
}
