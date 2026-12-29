//! What a patch changes about the looks of what was there (PR-03.4): place, size, color, collapsed
//! and locked state, line shapes, a note's text size, and the order of groups and of a table's
//! indexes, which no database knows. `diff` lists none of it (VH-05.1), so a review counts it apart.
//! What the patch made or removed is in the review's other lists.

use std::collections::{HashMap, HashSet};

use serde_json::Value;

use crate::model::{Diagram, Id};
use crate::tools::json_object;

/// An object as a layout change names it.
#[derive(Clone, Copy)]
struct NamedObject<'diagram> {
    kind: &'static str,
    id: &'diagram str,
    table_id: Option<&'diagram str>,
    name: Option<&'diagram str>,
}

/// One entry for each object and kind of change, in the file's order.
pub(super) fn layout_changes(before: &Diagram, after: &Diagram) -> Value {
    let mut entries = Vec::new();
    let mut add = |object: NamedObject<'_>, change: &str, is_changed: bool| {
        if is_changed {
            entries.push(layout_change(object, change));
        }
    };
    let (layout_before, layout) = (&before.layout, &after.layout);

    let tables_before = by_id(&before.schema.tables, |table| &table.id);
    for table in &after.schema.tables {
        let Some(table_before) = tables_before.get(table.id.as_str()) else {
            continue;
        };
        let object = NamedObject {
            kind: "table",
            id: &table.id,
            table_id: None,
            name: Some(&table.name),
        };
        let places = (
            layout_before.tables.get(&table.id),
            layout.tables.get(&table.id),
        );
        if let (Some(old), Some(new)) = places {
            add(object, "position", (old.x, old.y) != (new.x, new.y));
            add(object, "size", old.width != new.width);
            add(object, "collapsed", old.collapsed != new.collapsed);
            add(object, "locked", old.locked != new.locked);
        }
        add(object, "color", table_before.color != table.color);
        let indexes = by_id(&table.indexes, |index| &index.id);
        for id in moved_ids(
            table_before.indexes.iter().map(|index| &index.id),
            table.indexes.iter().map(|index| &index.id),
        ) {
            let index = NamedObject {
                kind: "index",
                id,
                table_id: Some(&table.id),
                name: indexes.get(id).and_then(|index| index.name.as_deref()),
            };
            add(index, "order", true);
        }
    }

    let relationships_before = by_id(&before.schema.relationships, |relationship| {
        &relationship.id
    });
    for relationship in &after.schema.relationships {
        let Some(relationship_before) = relationships_before.get(relationship.id.as_str()) else {
            continue;
        };
        let object = NamedObject {
            kind: "relationship",
            id: &relationship.id,
            table_id: None,
            name: relationship.name.as_deref(),
        };
        // A line without an entry has the automatic shape.
        let shape_before = layout_before.relationships.get(&relationship.id);
        let shape = layout.relationships.get(&relationship.id);
        add(object, "line", shape_before != shape);
        add(
            object,
            "color",
            relationship_before.color != relationship.color,
        );
    }

    let groups_before = by_id(&before.schema.groups, |group| &group.id);
    let moved_groups: HashSet<&str> = moved_ids(
        before.schema.groups.iter().map(|group| &group.id),
        after.schema.groups.iter().map(|group| &group.id),
    )
    .into_iter()
    .collect();
    for group in &after.schema.groups {
        let Some(group_before) = groups_before.get(group.id.as_str()) else {
            continue;
        };
        let object = NamedObject {
            kind: "group",
            id: &group.id,
            table_id: None,
            name: Some(&group.name),
        };
        let places = (
            layout_before.groups.get(&group.id),
            layout.groups.get(&group.id),
        );
        if let (Some(old), Some(new)) = places {
            add(object, "position", (old.x, old.y) != (new.x, new.y));
            add(
                object,
                "size",
                (old.width, old.height) != (new.width, new.height),
            );
            add(object, "collapsed", old.collapsed != new.collapsed);
        }
        add(object, "color", group_before.color != group.color);
        add(object, "order", moved_groups.contains(group.id.as_str()));
    }

    let notes_before = by_id(&before.schema.notes, |note| &note.id);
    for note in &after.schema.notes {
        let Some(note_before) = notes_before.get(note.id.as_str()) else {
            continue;
        };
        let object = NamedObject {
            kind: "note",
            id: &note.id,
            table_id: None,
            name: note.name.as_deref(),
        };
        let places = (
            layout_before.notes.get(&note.id),
            layout.notes.get(&note.id),
        );
        if let (Some(old), Some(new)) = places {
            add(object, "position", (old.x, old.y) != (new.x, new.y));
            add(
                object,
                "size",
                (old.width, old.height) != (new.width, new.height),
            );
        }
        add(object, "color", note_before.color != note.color);
        add(object, "font_size", note_before.font_size != note.font_size);
    }
    Value::Array(entries)
}

fn layout_change(object: NamedObject<'_>, change: &str) -> Value {
    let mut entry = json_object(&[
        ("kind", &Value::from(object.kind)),
        ("id", &Value::from(object.id)),
        ("name", &Value::from(object.name)),
        ("change", &Value::from(change)),
    ]);
    if let Some(table_id) = object.table_id {
        entry["table_id"] = Value::from(table_id);
    }
    entry
}

fn by_id<Object>(objects: &[Object], id_of: fn(&Object) -> &Id) -> HashMap<&str, &Object> {
    objects
        .iter()
        .map(|object| (id_of(object).as_str(), object))
        .collect()
}

/// The ids that have to move for `before` to get the order of `after`: of those both lists have, as
/// few as moving one after another from the top gives.
fn moved_ids<'diagram>(
    before: impl Iterator<Item = &'diagram Id> + Clone,
    after: impl Iterator<Item = &'diagram Id> + Clone,
) -> Vec<&'diagram str> {
    let shared = |ids: Vec<&'diagram str>, others: &[&str]| -> Vec<&'diagram str> {
        let others: HashSet<&str> = others.iter().copied().collect();
        ids.into_iter().filter(|id| others.contains(id)).collect()
    };
    let old_order: Vec<&str> = before.map(String::as_str).collect();
    let new_order: Vec<&str> = after.map(String::as_str).collect();
    let mut old_order = shared(old_order, &new_order);
    let mut new_order = shared(new_order, &old_order);
    let mut moved = Vec::new();
    while let Some(position) = (0..new_order.len()).find(|&at| old_order[at] != new_order[at]) {
        // What stood here went down when the next one took its place; otherwise the new one came up.
        let went_down = old_order.get(position + 1) == new_order.get(position);
        let id = if went_down {
            old_order[position]
        } else {
            new_order[position]
        };
        old_order.retain(|other| *other != id);
        new_order.retain(|other| *other != id);
        moved.push(id);
    }
    moved
}
