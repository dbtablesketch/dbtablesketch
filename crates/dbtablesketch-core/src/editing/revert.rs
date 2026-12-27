//! Taking changes back after somebody else changed the document (`09-core-interface.md`, Live
//! editing: Undo; RT-05). A field goes back only while it still has the value the change gave it.
//! Undo and the operation `changes.revert` both go through [`Revert`].
//!
//! While nobody else edits, an undo compares nothing ([`turn_back`]). An object that still is as the
//! change left it goes back whole; only one that is not is compared field by field, as JSON.
//!
//! Whether an object can go or come back shows only once everything else went back: an added group
//! stays when somebody put a table in it, and a relationship needs its other end. So
//! [`revert_with`] takes all of it back, and once more without what turned out to stay
//! ([`Refusals`]). `revert_fit.rs` looks for what does not fit.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::change_recorder::ChangeRecorder;
use super::changes::{
    CellChange, Change, DiagramChange, DiagramValue, DocumentObject, ObjectChange, OwnerPlace,
    Place, PlaceChange, RecordsChange, find_object, list_of, place_of,
};
use crate::document_lookup::{ObjectKind, collect_object_ids, ids_in_table, owned_ids};
use crate::model::{Column, Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode};

/// What happens when something is no longer as the changes left it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RevertMode {
    /// It stays, and the rest goes back.
    Fields,
    /// Nothing goes back.
    Whole,
}

/// What a revert did.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Reverted {
    /// Whether everything went back.
    pub is_complete: bool,
    /// The relationships that did not come back since a table or a column of theirs is gone: the
    /// id and the name.
    pub not_restored: Vec<(Id, Option<String>)>,
}

/// What showed only at the end of a try that it cannot go back. The next try leaves it from the
/// start.
#[derive(Debug, Default)]
pub(super) struct Refusals {
    /// Added objects that stay and deleted ones that stay away. No change of theirs goes back.
    objects: HashSet<Id>,
    /// Fields that stay, each as its object's id and its name after a space.
    fields: HashSet<String>,
    /// The first added object that stays.
    first_to_stay: Option<(ObjectKind, Id)>,
    /// The added objects that went in the try before.
    went: HashSet<Id>,
    pub(super) not_restored: Vec<(Id, Option<String>)>,
    /// Whether this try found one, so that another has to follow.
    has_new: bool,
}

impl Refusals {
    /// Leaves a deleted object away, and tells whether that is new.
    fn leave_away(&mut self, id: &str) -> bool {
        let is_new = self.objects.insert(id.to_string());
        self.has_new |= is_new;
        is_new
    }

    /// Leaves an added object where it is.
    pub(super) fn let_stay(&mut self, kind: ObjectKind, id: &str) {
        if self.leave_away(id) {
            self.first_to_stay
                .get_or_insert_with(|| (kind, id.to_string()));
        }
    }

    /// Leaves a field as it is.
    pub(super) fn leave_field(&mut self, id: &str, field: &str) {
        self.has_new |= self.fields.insert(format!("{id} {field}"));
    }
}

/// Changes that are being taken back, newest first.
#[derive(Debug)]
pub struct Revert {
    mode: RevertMode,
    pub(super) refusals: Refusals,
    /// The added objects that went.
    pub(super) went: HashSet<Id>,
    /// The objects that came back or got a field back.
    pub(super) put_back: HashSet<Id>,
    /// Those of them that came back.
    pub(super) came_back: HashSet<Id>,
    /// Every id in the document, once an object comes back.
    taken_ids: Option<HashSet<Id>>,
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
    fn new(mode: RevertMode, refusals: Refusals) -> Self {
        Self {
            mode,
            refusals,
            went: HashSet::new(),
            put_back: HashSet::new(),
            came_back: HashSet::new(),
            taken_ids: None,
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

    /// Leaves a deleted object away from the next try on, and tells whether that is new.
    pub(super) fn leave_away(&mut self, id: &str) -> bool {
        self.keep(id, "");
        self.refusals.leave_away(id)
    }

    fn is_kept(&self, id: &str, field: &str) -> bool {
        if self.kept.is_empty() && self.refusals.fields.is_empty() {
            return false;
        }
        let field = format!("{id} {field}");
        self.kept.contains(&field) || self.refusals.fields.contains(&field)
    }

    /// Whether the object goes back without a look at its fields once it is as the change left it.
    fn goes_whole(&self, id: &str) -> bool {
        self.refusals.objects.is_empty()
            && self.refusals.fields.is_empty()
            && !self.kept.contains(id)
    }

    /// The object the change is about when that stays, or stays away.
    fn refused_object<'change>(&self, change: &'change Change) -> Option<&'change Id> {
        let refused = &self.refusals.objects;
        if refused.is_empty() {
            return None;
        }
        let (id, owners) = match change {
            Change::Object(change) => {
                let object = change.after.as_ref().or(change.before.as_ref())?;
                let owners = match &change.owner {
                    OwnerPlace::Diagram => [None, None],
                    OwnerPlace::Table(table) => [Some(&table.id), None],
                    OwnerPlace::Column { table, column } => [Some(&table.id), Some(&column.id)],
                };
                // The line of a table that stays, stays too, unless what is at its other end goes.
                if let DocumentObject::Relationship(relationship) = object
                    && change.before.is_none()
                {
                    let ends = [&relationship.from, &relationship.to];
                    let mut ids = ends
                        .into_iter()
                        .flat_map(|end| end.column_ids.iter().chain([&end.table_id]));
                    if ids.clone().any(|id| refused.contains(id))
                        && !ids.any(|id| self.refusals.went.contains(id))
                    {
                        return Some(object.id());
                    }
                }
                (object.id(), owners)
            }
            Change::Place(change) => (&change.id, [None, None]),
            Change::Records(change) => (&change.table.id, [None, None]),
            Change::Cell(change) => (&change.table.id, [None, None]),
            Change::Diagram(_) => return None,
        };
        let mut ids = owners.into_iter().flatten().chain([id]);
        ids.any(|id| refused.contains(id)).then_some(id)
    }

    /// Takes back what the document still has of `change`. Fails with `conflict` when all has to go
    /// back and something stays.
    pub fn take_back(
        &mut self,
        document: &mut Diagram,
        recorder: &mut ChangeRecorder,
        change: Change,
    ) -> Result<(), CoreFailure> {
        if let Some(id) = self.refused_object(&change) {
            self.keep(id, "");
            return self.require_whole();
        }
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
            recorder.take_back(document, change);
        }
        self.require_whole()
    }

    /// Ends the try. Gives nothing when it has to be taken back for another one, which leaves more,
    /// and fails with `conflict` when nothing went back, since somebody else changed all of it.
    fn finish(
        &mut self,
        document: &mut Diagram,
        recorder: &mut ChangeRecorder,
    ) -> Result<Option<Reverted>, CoreFailure> {
        self.make_fit(document, recorder);
        self.require_whole()?;
        if self.refusals.has_new {
            return Ok(None);
        }
        self.leave_no_place_without_object(document, recorder);
        self.require_whole()?;
        if self.first_kept.is_some() && !self.is_anything_taken_back {
            return Err(self.changed_since());
        }
        Ok(Some(Reverted {
            is_complete: self.first_kept.is_none(),
            not_restored: std::mem::take(&mut self.refusals.not_restored),
        }))
    }

    fn require_whole(&self) -> Result<(), CoreFailure> {
        let is_kept = self.first_kept.is_some() || self.refusals.has_new;
        if is_kept && self.mode == RevertMode::Whole {
            return Err(self.changed_since());
        }
        Ok(())
    }

    /// The failure of a revert that met what somebody else did. It names the object by its id, with
    /// its kind when it is an added one that stays; whose change it was, the caller knows.
    fn changed_since(&self) -> CoreFailure {
        let mut details = Map::new();
        if let Some((kind, id)) = &self.refusals.first_to_stay {
            details.insert("id".to_string(), json!(id));
            details.insert("kind".to_string(), json!(kind.name()));
        } else if let Some(id) = &self.first_kept {
            details.insert("id".to_string(), json!(id));
        }
        CoreFailure::with_details(
            ErrorCode::Conflict,
            "Somebody else has changed this since",
            details,
        )
    }

    /// A place comes back before its object does, so only the end tells whether that is there.
    fn leave_no_place_without_object(
        &mut self,
        document: &mut Diagram,
        recorder: &mut ChangeRecorder,
    ) {
        if self.placed.is_empty() && self.kept_places.is_empty() {
            return;
        }
        let existing = collect_object_ids(document);
        let mut places = Vec::new();
        for (kind, id) in std::mem::take(&mut self.placed) {
            if existing.get(id.as_str()) == Some(&kind) {
                self.is_anything_taken_back = true;
            } else {
                places.push((kind, id));
            }
        }
        for (kind, id) in std::mem::take(&mut self.kept_places) {
            if existing.get(id.as_str()) != Some(&kind) {
                places.push((kind, id));
            }
        }
        for (kind, id) in places {
            self.keep(&id, "layout");
            let after = place_of(document, kind, &id);
            if after.is_some() {
                let before = None;
                let change = Change::Place(Box::new(PlaceChange { id, before, after }));
                recorder.take_back(document, change);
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
            if !self.take_ids(document, object) {
                self.leave_away(id);
                return None;
            }
            self.is_anything_taken_back = true;
            return Some(change);
        }
        let objects = list_of(document, kind, owner);
        let Some(position) = find_object(objects, id, change.position_after) else {
            self.keep(id, "");
            return None;
        };
        let (Some(before), Some(after)) = (&change.before, &change.after) else {
            // It goes only as it came.
            let current = objects.take_out(position);
            let is_same = Some(&current) == change.after.as_ref();
            if is_same {
                self.went.insert(id.clone());
                if let Some(taken_ids) = &mut self.taken_ids {
                    for id in ids_in_object(&current) {
                        taken_ids.remove(&id);
                    }
                }
                self.is_anything_taken_back = true;
            } else {
                self.refusals.let_stay(kind, id);
            }
            objects.put_back(position, current);
            // From where it is now: taken back itself, this puts the object there again.
            return is_same.then_some(ObjectChange {
                position_before: position,
                position_after: position,
                ..change
            });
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
        self.put_back.insert(id.clone());
        let fields = if current == *after
            && self.goes_whole(id)
            && self.exchange_checks(document, before, after)
        {
            self.is_anything_taken_back |= before != after;
            change.before
        } else {
            if kind == ObjectKind::Column {
                self.taken_ids(document);
            }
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

    /// The ids in the document, those of what came back and went meanwhile included.
    fn taken_ids(&mut self, document: &Diagram) -> &mut HashSet<Id> {
        self.taken_ids.get_or_insert_with(|| {
            let ids = collect_object_ids(document).into_keys();
            ids.map(str::to_string).collect()
        })
    }

    /// Takes the ids of an object that comes back, or none when one of them is in the document
    /// again: somebody restored a version that has it.
    fn take_ids(&mut self, document: &Diagram, object: &DocumentObject) -> bool {
        let ids = ids_in_object(object);
        let taken_ids = self.taken_ids(document);
        let mut seen = HashSet::new();
        if ids
            .iter()
            .any(|id| taken_ids.contains(id) || !seen.insert(id))
        {
            return false;
        }
        taken_ids.extend(ids.iter().cloned());
        self.put_back.extend(ids.iter().cloned());
        self.came_back.extend(ids);
        true
    }

    /// Takes the ids of the checks that come back with a column's fields and lets go of those that
    /// go, or does nothing when one that comes is in the document again.
    fn exchange_checks(
        &mut self,
        document: &Diagram,
        before: &DocumentObject,
        after: &DocumentObject,
    ) -> bool {
        let (DocumentObject::Column(before), DocumentObject::Column(after)) = (before, after)
        else {
            return true;
        };
        if before.checks == after.checks {
            return true;
        }
        let ids_of = |column: &Column| -> HashSet<Id> {
            column.checks.iter().map(|check| check.id.clone()).collect()
        };
        let (ids_before, ids_after) = (ids_of(before), ids_of(after));
        let taken_ids = self.taken_ids(document);
        if ids_before.len() != before.checks.len()
            || ids_before
                .difference(&ids_after)
                .any(|id| taken_ids.contains(id))
        {
            return false;
        }
        for id in ids_after.difference(&ids_before) {
            taken_ids.remove(id);
        }
        taken_ids.extend(ids_before);
        true
    }

    fn rest_of_place(&mut self, document: &Diagram, change: PlaceChange) -> Option<PlaceChange> {
        let PlaceChange { id, before, after } = change;
        let kind = before.as_ref().or(after.as_ref())?.kind();
        let current = place_of(document, kind, &id);
        let fields = if current == after && self.goes_whole(&id) {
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
            let was_anything_taken_back = self.is_anything_taken_back;
            if !self.take_fields_back(&id, "layout.", &mut fields, &before, &after) {
                return None;
            }
            // A line has a bend or a shape, never both: the one it has stays.
            let shapes = ["bend", "route"];
            if shapes.iter().all(|name| fields.get(name).is_some()) {
                let known = to_json(&current);
                if let Value::Object(fields) = &mut fields {
                    fields.retain(|name, _| {
                        !shapes.contains(&name.as_str()) || known.get(name).is_some()
                    });
                }
                self.keep(&id, "layout");
                if fields == known {
                    self.is_anything_taken_back = was_anything_taken_back;
                    return None;
                }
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
        self.put_back.insert(change.table.id.clone());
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
            // Nothing is kept to compare the document with, and somebody changed it since, or the
            // change would not be here.
            self.keep(id, "document");
            return None;
        };
        let is_same = after == change.after;
        let is_settings = matches!(after, DiagramValue::Settings(_));
        if !is_settings || (is_same && self.goes_whole(id)) {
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
            } else if current.get(name) != new
                || self.is_kept(id, &field)
                || self.names_refused(name, new)
            {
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

    /// Whether the value of the field is an added object that stays: what the step put in it stays
    /// there.
    fn names_refused(&self, field: &str, value: Option<&Value>) -> bool {
        let id = match (field, value) {
            ("group_id" | "schema_id", Some(id)) => id.as_str(),
            ("type", Some(column_type)) => column_type["enum_id"].as_str(),
            _ => None,
        };
        id.is_some_and(|id| self.refusals.objects.contains(id))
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
                    if let Some(taken_ids) = &mut self.taken_ids {
                        taken_ids.remove(id);
                    }
                }
                _ => self.keep(id, ""),
            }
        }
        for (position, old) in before.iter().enumerate() {
            if position_in(after, &old["id"]).is_some() {
                continue;
            }
            let id = old["id"].as_str().unwrap_or_default();
            // The ids are known here: `exchange_checks` or `rest_of_object` asked for them.
            let is_free =
                (self.taken_ids.as_mut()).is_some_and(|taken_ids| taken_ids.insert(id.to_string()));
            if is_free {
                current.insert(position.min(current.len()), old.clone());
                is_changed = true;
            } else {
                self.keep(id, "");
            }
        }
        is_changed
    }
}

/// Every id the object holds: a table's are those of its parts too, a column's those of its checks.
fn ids_in_object(object: &DocumentObject) -> Vec<Id> {
    match object {
        DocumentObject::Table(table) => owned_ids(ids_in_table(table)),
        DocumentObject::Column(column) => {
            let checks = column.checks.iter().map(|check| check.id.clone());
            checks.chain([column.id.clone()]).collect()
        }
        object => vec![object.id().clone()],
    }
}

/// Takes changes back. `take_all_back` hands each to [`Revert::take_back`], newest first; it runs
/// again when something turned out to stay. A failure leaves the document as it was.
pub fn revert_with(
    document: &mut Diagram,
    recorder: &mut ChangeRecorder,
    mode: RevertMode,
    take_all_back: &mut dyn FnMut(
        &mut Revert,
        &mut Diagram,
        &mut ChangeRecorder,
    ) -> Result<(), CoreFailure>,
) -> Result<Reverted, CoreFailure> {
    let start = recorder.change_count();
    let mut refusals = Refusals::default();
    // Every further try leaves at least one object or field more than the one before.
    loop {
        let mut revert = Revert::new(mode, refusals);
        let outcome = take_all_back(&mut revert, document, recorder)
            .and_then(|()| revert.finish(document, recorder));
        if let Ok(Some(reverted)) = outcome {
            return Ok(reverted);
        }
        recorder.roll_back_to(document, start);
        outcome?;
        refusals = revert.refusals;
        refusals.has_new = false;
        refusals.went = revert.went;
    }
}

/// Takes changes back that nobody else's came after, given oldest first, and gives what that did,
/// which makes them again when it is taken back in turn.
pub fn turn_back(document: &mut Diagram, changes: Vec<Change>) -> Vec<Change> {
    let mut recorder = ChangeRecorder::new();
    for change in changes.into_iter().rev() {
        recorder.take_back(document, change);
    }
    recorder.into_changes()
}

/// Takes the changes of a step back, given oldest first, and gives what that did too. Fails with `conflict` when nothing went
/// back, or with [`RevertMode::Whole`] when something stays, which leaves the document as it was.
pub fn revert_changes(
    document: &mut Diagram,
    changes: &[Change],
    mode: RevertMode,
) -> Result<(Reverted, Vec<Change>), CoreFailure> {
    let mut recorder = ChangeRecorder::new();
    let reverted = revert_with(
        document,
        &mut recorder,
        mode,
        &mut |revert, document, recorder| {
            let mut newest_first = changes.iter().rev();
            newest_first.try_for_each(|change| revert.take_back(document, recorder, change.clone()))
        },
    )?;
    Ok((reverted, recorder.into_changes()))
}
