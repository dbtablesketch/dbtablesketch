//! A change of a whole list of objects, as code mode makes of a text: what is new or not as it was,
//! what is gone and the order. The recorder makes it object by object, so an undo can leave the one
//! that somebody else changed since (RT-05.2).

use std::collections::{HashMap, HashSet};

use super::change_recorder::ChangeRecorder;
use super::changes::{DocumentObject, ListOwner, ObjectList, find_object, list_of};
use crate::document_lookup::ObjectKind;
use crate::model::{Diagram, Id};

/// A change of a list of objects of one kind.
#[derive(Debug)]
pub struct ListChange {
    kind: ObjectKind,
    /// Objects that are new or not as they were; tables with all their parts.
    set: Vec<DocumentObject>,
    /// Every id in its new order, when that is not the old one.
    order: Option<Vec<Id>>,
}

impl ListChange {
    /// The change that puts `set` in the list of the objects of `kind`, in `order` when there is
    /// one.
    pub fn new<Object: Into<DocumentObject>>(
        kind: ObjectKind,
        set: Vec<Object>,
        order: Option<Vec<Id>>,
    ) -> Self {
        let set = set.into_iter().map(Into::into).collect();
        Self { kind, set, order }
    }

    fn is_empty(&self, removed: &HashSet<Id>) -> bool {
        self.set.is_empty() && removed.is_empty() && self.order.is_none()
    }

    fn sets(&self, id: &Id) -> bool {
        self.set.iter().any(|object| object.id() == id)
    }

    fn set_by_id(self) -> HashMap<Id, DocumentObject> {
        let set = self.set.into_iter();
        set.map(|object| (object.id().clone(), object)).collect()
    }

    /// The ids of the list after the change, when those in `known` stay. One that the order does not
    /// name comes behind the others.
    fn new_order(&self, known: &[Id]) -> Vec<Id> {
        let set_ids = self.set.iter().map(DocumentObject::id);
        let mut waiting: HashSet<&Id> = known.iter().chain(set_ids.clone()).collect();
        let ids = self.order.iter().flatten().chain(known).chain(set_ids);
        ids.filter(|id| waiting.remove(*id)).cloned().collect()
    }

    /// Changes `objects`, which no undo takes back, and takes the ids in `removed` out of them.
    pub(crate) fn apply(self, objects: &mut dyn ObjectList, removed: &HashSet<Id>) {
        if self.is_empty(removed) {
            return;
        }
        let mut known = ids_of(objects);
        known.retain(|id| !removed.contains(id));
        let target = self.new_order(&known);
        let mut set = self.set_by_id();
        while let Some(last) = objects.count().checked_sub(1) {
            let object = objects.remove_object(last);
            if !removed.contains(object.id()) {
                set.entry(object.id().clone()).or_insert(object);
            }
        }
        for id in &target {
            if let Some(object) = set.remove(id) {
                objects.insert_object(objects.count(), object);
            }
        }
    }
}

fn ids_of(objects: &dyn ObjectList) -> Vec<Id> {
    let positions = 0..objects.count();
    let ids = positions.filter_map(|position| objects.id_at(position).cloned());
    ids.collect()
}

impl ChangeRecorder {
    /// Changes the list that `owner` holds and takes the ids in `removed` out of it. An object that
    /// the order does not name stays, behind the others.
    pub fn change_list(
        &mut self,
        document: &mut Diagram,
        owner: ListOwner,
        change: ListChange,
        removed: &HashSet<Id>,
    ) {
        if change.is_empty(removed) {
            return;
        }
        let kind = change.kind;
        for position in (0..list_of(document, kind, owner).count()).rev() {
            let id = list_of(document, kind, owner).id_at(position);
            if id.is_some_and(|id| removed.contains(id) && !change.sets(id)) {
                self.remove_at(document, kind, owner, position);
            }
        }
        let known = ids_of(list_of(document, kind, owner));
        let target = change.new_order(&known);
        let known: HashSet<Id> = known.into_iter().collect();
        let places = target.iter().cloned().enumerate();
        let places: HashMap<Id, usize> = places.map(|(place, id)| (id, place)).collect();
        let mut set = change.set_by_id();

        // Everything in front of `position` is in its place already.
        for (position, id) in target.iter().enumerate() {
            let object = set.remove(id);
            if known.contains(id) {
                self.bring_to(document, kind, owner, position, id, &places);
                if let Some(object) = object {
                    self.change_object(document, owner, position, object);
                }
            } else if let Some(object) = object {
                self.insert_at(document, owner, position, object);
            }
        }
    }

    /// Moves the object with this id to `position`, or the one there to its own place when that is
    /// all it takes: an object that moved down is one change, not one of each it passed.
    fn bring_to(
        &mut self,
        document: &mut Diagram,
        kind: ObjectKind,
        owner: ListOwner,
        position: usize,
        id: &Id,
        places: &HashMap<Id, usize>,
    ) {
        let objects = list_of(document, kind, owner);
        let Some(current) = find_object(objects, id, position) else {
            return;
        };
        if current == position + 1 {
            let last = objects.count() - 1;
            let place = objects.id_at(position).and_then(|id| places.get(id));
            let target = place.map_or(last, |place| last.min(*place));
            self.move_to(document, kind, owner, position, target);
        } else if current != position {
            self.move_to(document, kind, owner, current, position);
        }
    }

    /// Makes the object at `position` into `object`, a table part by part.
    fn change_object(
        &mut self,
        document: &mut Diagram,
        owner: ListOwner,
        position: usize,
        object: DocumentObject,
    ) {
        let fields = object.own_fields();
        if list_of(document, object.kind(), owner).own_fields_at(position) != fields {
            self.replace_at(document, owner, position, fields);
        }
        let DocumentObject::Table(table) = object else {
            return;
        };
        let owner = ListOwner::Table(position);
        for parts in [
            ListChange::new(ObjectKind::Column, table.columns, None),
            ListChange::new(ObjectKind::Index, table.indexes, None),
            ListChange::new(ObjectKind::Check, table.checks, None),
        ] {
            self.change_parts(document, owner, parts);
        }
        if document.schema.tables[position].records != table.records {
            self.replace_records(document, position, table.records);
        }
    }

    /// Changes a list whose every object is given, in order.
    fn change_parts(&mut self, document: &mut Diagram, owner: ListOwner, mut change: ListChange) {
        let order: Vec<Id> = change.set.iter().map(|part| part.id().clone()).collect();
        let kept: HashSet<&Id> = order.iter().collect();
        let known = ids_of(list_of(document, change.kind, owner)).into_iter();
        let removed: HashSet<Id> = known.filter(|id| !kept.contains(id)).collect();
        change.order = Some(order);
        self.change_list(document, owner, change, &removed);
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::editing::changes_tests::diagram;
    use crate::editing::{Change, turn_back};
    use crate::model::Table;

    /// Three tables: `posts` and `users` of the diagram and a new one.
    fn tables() -> (Diagram, Table) {
        let document = diagram();
        let mut added = document.schema.tables[0].clone();
        added.id = "tags".to_string();
        added.columns.truncate(1);
        added.columns[0].id = "tags-id".to_string();
        (document, added)
    }

    /// Makes the change, takes it back and makes it again, and gives what was recorded.
    fn check(
        before: &Diagram,
        change: ListChange,
        removed: &[&str],
        after: &[Table],
    ) -> Vec<Change> {
        let removed: HashSet<Id> = removed.iter().map(|id| id.to_string()).collect();
        let mut document = before.clone();
        let mut recorder = ChangeRecorder::new();
        recorder.change_list(&mut document, ListOwner::Diagram, change, &removed);
        assert_eq!(document.schema.tables, after);
        let changes = recorder.into_changes();
        let undone = turn_back(&mut document, changes.clone());
        assert_eq!(document, *before);
        turn_back(&mut document, undone);
        assert_eq!(document.schema.tables, after);
        changes
    }

    #[test]
    fn a_list_gets_every_order_with_what_came_and_went() {
        let (before, added) = tables();
        let [users, posts] = &before.schema.tables[..] else {
            panic!("two tables");
        };
        for after in [
            vec![added.clone(), users.clone(), posts.clone()],
            vec![posts.clone(), added.clone(), users.clone()],
            vec![posts.clone(), users.clone(), added.clone()],
        ] {
            let order = after.iter().map(|table| table.id.clone()).collect();
            let set = vec![added.clone()];
            let change = ListChange::new(ObjectKind::Table, set, Some(order));
            check(&before, change, &[], &after);
        }
        let set = vec![added.clone()];
        let change = ListChange::new(ObjectKind::Table, set, Some(vec!["tags".to_string()]));
        check(&before, change, &["users"], &[added.clone(), posts.clone()]);
        let change = ListChange::new(ObjectKind::Table, vec![added.clone()], None);
        check(&before, change, &[], &[users.clone(), posts.clone(), added]);
    }

    #[test]
    fn an_object_that_moved_is_one_change() {
        let (mut before, added) = tables();
        before.schema.tables.push(added);
        let [users, posts, tags] = &before.schema.tables[..] else {
            panic!("three tables");
        };
        for after in [
            [posts.clone(), tags.clone(), users.clone()],
            [tags.clone(), users.clone(), posts.clone()],
        ] {
            let order = after.iter().map(|table| table.id.clone()).collect();
            let change = ListChange::new(ObjectKind::Table, Vec::<Table>::new(), Some(order));
            assert_eq!(check(&before, change, &[], &after).len(), 1);
        }
    }

    #[test]
    fn a_table_changes_part_by_part() {
        let (before, _) = tables();
        let mut posts = before.schema.tables[1].clone();
        posts.name = "texts".to_string();
        posts.columns.reverse();
        posts.columns[0].comment = "The author".to_string();
        posts.indexes.remove(0);
        posts.checks.clear();
        posts.records = serde_json::from_value(json!({ "columns": ["posts-id"], "rows": [[7]] }))
            .expect("sample data");
        let after = [before.schema.tables[0].clone(), posts.clone()];
        let change = ListChange::new(ObjectKind::Table, vec![posts], None);
        // The name, the place and the comment of a column, an index, a check and the sample data.
        assert_eq!(check(&before, change, &[], &after).len(), 6);
    }
}
