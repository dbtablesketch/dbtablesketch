//! Taking changes back after somebody else changed the document (`09-core-interface.md`, Live
//! editing: Undo; RT-05). A field goes back only while it still has the value the change gave it.
//! Undo and the operation `changes.revert` both go through [`Revert`].
//!
//! While nobody else edits, every object still is as the change left it and goes back whole. Only
//! one that is not is compared field by field, as JSON.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::change_recorder::ChangeRecorder;
use super::changes::{
    CellChange, Change, DiagramChange, DiagramValue, DocumentObject, ObjectChange, Place,
    PlaceChange, RecordsChange, find_object, list_of, place_of,
};
use crate::document_lookup::ObjectKind;
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};

/// What happens when something is no longer as the changes left it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RevertMode {
    /// It stays, and the rest goes back.
    Fields,
    /// Nothing goes back.
    Whole,
}

/// Changes that are being taken back, newest first.
#[derive(Debug)]
pub struct Revert {
    mode: RevertMode,
    /// What stays: the ids of the objects, and each with a field after a space. An older change of
    /// the same field leaves it too, also when somebody set the very value that one gave it.
    kept: HashSet<String>,
    /// The object that stays and was met first.
    first_kept: Option<Id>,
    is_anything_taken_back: bool,
    /// The objects that got a place while they had none, which may be gone.
    placed: Vec<(ObjectKind, Id)>,
    /// The objects whose place stays, which may go with a later change.
    kept_places: Vec<(ObjectKind, Id)>,
}

impl Revert {
    /// Nothing taken back yet.
    pub fn new(mode: RevertMode) -> Self {
        Self {
            mode,
            kept: HashSet::new(),
            first_kept: None,
            is_anything_taken_back: false,
            placed: Vec::new(),
            kept_places: Vec::new(),
        }
    }

    /// Leaves a field of an object as it is, or with an empty `field` the object, which is gone.
    pub fn keep(&mut self, id: &str, field: &str) {
        self.kept.insert(id.to_string());
        self.kept.insert(format!("{id} {field}"));
        self.first_kept.get_or_insert_with(|| id.to_string());
    }

    fn is_kept(&self, id: &str, field: &str) -> bool {
        !self.kept.is_empty() && self.kept.contains(&format!("{id} {field}"))
    }

    /// Takes back what the document still has of `change`. What that changes is recorded when there
    /// is a `recorder`. Fails with `conflict` when all has to go back and something stays; the
    /// caller then rolls back what went before.
    pub fn take_back(
        &mut self,
        document: &mut Diagram,
        recorder: Option<&mut ChangeRecorder>,
        change: Change,
    ) -> Result<(), CoreFailure> {
        let change = match change {
            Change::Object(change) => self.rest_of_object(document, change).map(Change::Object),
            Change::Place(change) => self
                .rest_of_place(document, *change)
                .map(|change| Change::Place(Box::new(change))),
            Change::Records(change) => self.rest_of_records(document, change),
            Change::Cell(change) => self.rest_of_cell(document, change),
            Change::Diagram(change) => self.rest_of_value(document, change).map(Change::Diagram),
        };
        if let Some(change) = change {
            make(document, recorder, change);
        }
        self.require_whole()
    }

    /// Ends the revert and tells whether everything went back. Fails with `conflict` when nothing
    /// did, since somebody else changed all of it.
    pub fn finish(
        mut self,
        document: &mut Diagram,
        mut recorder: Option<&mut ChangeRecorder>,
    ) -> Result<bool, CoreFailure> {
        self.leave_no_place_without_object(document, &mut recorder);
        self.require_whole()?;
        match &self.first_kept {
            Some(id) if !self.is_anything_taken_back => Err(changed_since(id)),
            first_kept => Ok(first_kept.is_none()),
        }
    }

    fn require_whole(&self) -> Result<(), CoreFailure> {
        match &self.first_kept {
            Some(id) if self.mode == RevertMode::Whole => Err(changed_since(id)),
            _ => Ok(()),
        }
    }

    /// A place comes back before its object does, so only the end tells whether that is there.
    fn leave_no_place_without_object(
        &mut self,
        document: &mut Diagram,
        recorder: &mut Option<&mut ChangeRecorder>,
    ) {
        if self.placed.is_empty() && self.kept_places.is_empty() {
            return;
        }
        let schema = &document.schema;
        let mut existing: HashSet<&str> = HashSet::new();
        existing.extend(schema.tables.iter().map(|table| table.id.as_str()));
        existing.extend(schema.groups.iter().map(|group| group.id.as_str()));
        existing.extend(schema.notes.iter().map(|note| note.id.as_str()));
        let relationships = schema.relationships.iter();
        existing.extend(relationships.map(|relationship| relationship.id.as_str()));
        let mut places = Vec::new();
        for (kind, id) in std::mem::take(&mut self.placed) {
            if existing.contains(id.as_str()) {
                self.is_anything_taken_back = true;
            } else {
                places.push((kind, id));
            }
        }
        for (kind, id) in std::mem::take(&mut self.kept_places) {
            if !existing.contains(id.as_str()) {
                places.push((kind, id));
            }
        }
        for (kind, id) in places {
            self.keep(&id, "layout");
            let after = place_of(document, kind, &id);
            if after.is_some() {
                let before = None;
                let change = Change::Place(Box::new(PlaceChange { id, before, after }));
                make(document, recorder.as_deref_mut(), change);
            }
        }
    }

    fn rest_of_object(
        &mut self,
        document: &mut Diagram,
        change: ObjectChange,
    ) -> Option<ObjectChange> {
        let object = change.after.as_ref().or(change.before.as_ref())?;
        let (kind, id) = (object.kind(), object.id());
        let Some(owner) = change.owner.find(document) else {
            self.keep(id, "");
            return None;
        };
        if change.after.is_none() {
            self.is_anything_taken_back = true;
            return Some(change);
        }
        let objects = list_of(document, kind, owner);
        let Some(position) = find_object(objects, id, change.position_after) else {
            self.keep(id, "");
            return None;
        };
        let (Some(before), Some(after)) = (&change.before, &change.after) else {
            self.is_anything_taken_back = true;
            return Some(change);
        };
        let current = objects.own_fields_at(position);
        let mut target = position;
        if change.position_before != change.position_after {
            if position == change.position_after && !self.is_kept(id, "position") {
                target = change.position_before;
                self.is_anything_taken_back = true;
            } else {
                self.keep(id, "position");
            }
        }
        let fields = if current == *after && !self.kept.contains(id) {
            self.is_anything_taken_back |= before != after;
            change.before
        } else {
            let mut fields = current.to_json();
            let is_changed =
                self.take_fields_back(id, "", &mut fields, &before.to_json(), &after.to_json());
            if !is_changed && target == position {
                return None;
            }
            // Never without the object: a change without one before it takes the object away.
            Some(DocumentObject::from_json(kind, fields)?)
        };
        Some(ObjectChange {
            owner: change.owner,
            before: fields,
            after: Some(current),
            position_before: target,
            position_after: position,
        })
    }

    fn rest_of_place(&mut self, document: &Diagram, change: PlaceChange) -> Option<PlaceChange> {
        let PlaceChange { id, before, after } = change;
        let kind = before.as_ref().or(after.as_ref())?.kind();
        let current = place_of(document, kind, &id);
        let fields = if current == after && !self.kept.contains(&id) {
            if current.is_none() {
                self.placed.push((kind, id.clone()));
            } else {
                self.is_anything_taken_back |= before != after;
            }
            before
        } else if kind == ObjectKind::Relationship
            || (current.is_some() && before.is_some() && after.is_some())
        {
            // A line without a shape of its own has no place, which is one without fields.
            let to_json =
                |place: &Option<Place>| place.as_ref().map_or_else(|| json!({}), Place::to_json);
            let mut fields = to_json(&current);
            let (before, after) = (to_json(&before), to_json(&after));
            if !self.take_fields_back(&id, "layout.", &mut fields, &before, &after) {
                return None;
            }
            let has_fields = fields.as_object().is_some_and(|fields| !fields.is_empty());
            if current.is_none() {
                self.placed.push((kind, id.clone()));
            }
            if has_fields {
                Some(Place::from_json(kind, fields)?)
            } else {
                None
            }
        } else {
            self.keep(&id, "layout");
            self.kept_places.push((kind, id));
            return None;
        };
        Some(PlaceChange {
            id,
            before: fields,
            after: current,
        })
    }

    fn rest_of_records(
        &mut self,
        document: &Diagram,
        change: Box<RecordsChange>,
    ) -> Option<Change> {
        let tables = &document.schema.tables;
        let position = change.table.find(tables);
        let is_same = position.is_some_and(|position| tables[position].records == change.after);
        self.whole_value(&change.table.id, "records", is_same)
            .then_some(Change::Records(change))
    }

    fn rest_of_cell(&mut self, document: &Diagram, change: Box<CellChange>) -> Option<Change> {
        let is_same = change.current(document).as_ref() == Some(&change.after);
        let field = format!("cell {} {}", change.row, change.column_id);
        self.whole_value(&change.table.id, &field, is_same)
            .then_some(Change::Cell(change))
    }

    fn rest_of_value(
        &mut self,
        document: &Diagram,
        change: DiagramChange,
    ) -> Option<DiagramChange> {
        let id = &document.id;
        let Some(after) = change.after.current(document) else {
            self.is_anything_taken_back = true;
            return Some(change);
        };
        let is_same = after == change.after;
        let is_settings = matches!(after, DiagramValue::Settings(_));
        if !is_settings || (is_same && !self.kept.contains(id)) {
            let field = after.field();
            return self.whole_value(id, field, is_same).then_some(change);
        }
        let to_json = |value: &DiagramValue| match value {
            DiagramValue::Settings(settings) => serde_json::to_value(settings).unwrap_or_default(),
            _ => Value::Null,
        };
        let mut fields = to_json(&after);
        let (values_before, values_after) = (to_json(&change.before), to_json(&change.after));
        if !self.take_fields_back(id, "settings.", &mut fields, &values_before, &values_after) {
            return None;
        }
        let before = DiagramValue::Settings(serde_json::from_value(fields).ok()?);
        Some(DiagramChange { before, after })
    }

    /// Whether a value that has no fields of its own goes back.
    fn whole_value(&mut self, id: &str, field: &str, is_same: bool) -> bool {
        let goes_back = is_same && !self.is_kept(id, field);
        if goes_back {
            self.is_anything_taken_back = true;
        } else {
            self.keep(id, field);
        }
        goes_back
    }

    /// Puts the fields that differ between `before` and `after` back where `current` still has the
    /// one of `after`, and tells whether there were any. `place` comes before their names.
    fn take_fields_back(
        &mut self,
        id: &str,
        place: &str,
        current: &mut Value,
        before: &Value,
        after: &Value,
    ) -> bool {
        let (Value::Object(current), Value::Object(before), Value::Object(after)) =
            (current, before, after)
        else {
            return false;
        };
        let mut is_changed = false;
        let gone = after.keys().filter(|name| !before.contains_key(*name));
        for name in before.keys().chain(gone) {
            let (old, new) = (before.get(name), after.get(name));
            let field = format!("{place}{name}");
            if old == new {
                continue;
            }
            if let (Some(Value::Array(parts)), Some(Value::Array(old)), Some(Value::Array(new))) =
                (current.get_mut(name), old, new)
                && name == "checks"
            {
                is_changed |= self.take_parts_back(parts, old, new);
            } else if current.get(name) != new || self.is_kept(id, &field) {
                self.keep(id, &field);
            } else {
                is_changed = true;
                match old {
                    Some(old) => current.insert(name.clone(), old.clone()),
                    None => current.remove(name),
                };
            }
        }
        self.is_anything_taken_back |= is_changed;
        is_changed
    }

    /// [`Self::take_fields_back`] for a list whose parts have ids: each part goes its own way.
    fn take_parts_back(
        &mut self,
        current: &mut Vec<Value>,
        before: &[Value],
        after: &[Value],
    ) -> bool {
        let position_in =
            |parts: &[Value], id: &Value| parts.iter().position(|part| part["id"] == *id);
        let mut is_changed = false;
        for new in after {
            let id = new["id"].as_str().unwrap_or_default();
            let old = position_in(before, &new["id"]).map(|position| &before[position]);
            if old == Some(new) {
                continue;
            }
            match (position_in(current, &new["id"]), old) {
                (Some(position), Some(old)) => {
                    is_changed |= self.take_fields_back(id, "", &mut current[position], old, new);
                }
                (Some(position), None) if current[position] == *new => {
                    current.remove(position);
                    is_changed = true;
                }
                _ => self.keep(id, ""),
            }
        }
        for (position, old) in before.iter().enumerate() {
            let id = &old["id"];
            if position_in(after, id).is_none() && position_in(current, id).is_none() {
                current.insert(position.min(current.len()), old.clone());
                is_changed = true;
            }
        }
        is_changed
    }
}

/// Takes `change` back, which the document has as it is.
fn make(document: &mut Diagram, recorder: Option<&mut ChangeRecorder>, change: Change) {
    match recorder {
        Some(recorder) => recorder.take_back(document, change),
        None => change.take_back(document),
    }
}

/// The failure of a revert that met what somebody else did. It names the object by its id; whose
/// change it was, the caller knows.
fn changed_since(id: &str) -> CoreFailure {
    CoreFailure::with_details(
        ErrorCode::Conflict,
        "Somebody else has changed this since",
        Map::from_iter([("id".to_string(), json!(id))]),
    )
}

/// Takes the changes of a step back, given oldest first, and tells whether everything went back.
/// Fails with `conflict` when nothing did, which leaves the document as it was. With
/// [`RevertMode::Whole`] a failure takes back what went before it.
pub fn revert_changes(
    document: &mut Diagram,
    changes: Vec<Change>,
    mode: RevertMode,
) -> Result<bool, CoreFailure> {
    let mut recorder = (mode == RevertMode::Whole).then(ChangeRecorder::new);
    let mut revert = Revert::new(mode);
    let mut outcome = Ok(());
    for change in changes.into_iter().rev() {
        outcome = revert.take_back(document, recorder.as_mut(), change);
        if outcome.is_err() {
            break;
        }
    }
    let outcome = outcome.and_then(|()| revert.finish(document, recorder.as_mut()));
    if outcome.is_err()
        && let Some(recorder) = &mut recorder
    {
        recorder.roll_back(document);
    }
    outcome
}
