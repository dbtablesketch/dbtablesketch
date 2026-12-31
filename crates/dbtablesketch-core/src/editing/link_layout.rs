//! Where the tables and notes of a link with changes go when the link gives them no position
//! (PG-04.3): laid out by their relationships as Reset all positions does (CV-05.2) and placed as
//! one block beside what the link placed, as an import is (CV-06). What has a position stays. The
//! new objects of a patch for a diagram that has objects are placed the same way (AI-08.1), and so
//! are the tables that `layout.auto` lays out while the others stay (AI-06.7).

use std::collections::{HashMap, HashSet};

use serde_json::{Value, json};

use crate::geometry::{DEFAULT_NOTE_SIZE, ViewOptions, table_height};
use crate::import::{ImportPlacement, has_room_at, import_position};
use crate::model::{Diagram, GroupLayout, Id, Layout, Relationship, SchemaSection};
use crate::tools::tidy_layout::{GROUP_HEADER_HEIGHT, GROUP_PADDING, javascript_round};
use crate::tools::tidy_positions;

/// The space between two notes stacked without a table to go under.
const NOTE_GAP: f64 = 24.0;

/// Which groups the block of new objects may not lie on.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum GroupsInTheWay {
    /// Those without members, for a link: it brings every group itself.
    OnlyEmpty,
    /// Every group as the canvas draws it, for a diagram that has some already. The block then goes
    /// beside the group its objects are in when no relationship says where.
    AsDrawn,
}

/// The `layout.move` that lays these tables out by their relationships while every other table and
/// every note stays (AI-06.7); `None` when none of them can move. A locked one stays too (TB-14).
pub(crate) fn move_some_tables(
    document: &Diagram,
    table_ids: &HashSet<&str>,
    view: ViewOptions,
    snap_step: Option<f64>,
) -> Option<Value> {
    let is_locked = |id: &Id| {
        let table_layout = document.layout.tables.get(id);
        table_layout.is_some_and(|entry| entry.locked)
    };
    let staying_tables = document
        .schema
        .tables
        .iter()
        .map(|table| &table.id)
        .filter(|id| !table_ids.contains(id.as_str()) || is_locked(id));
    let notes = document.schema.notes.iter().map(|note| &note.id);
    let staying_ids: HashSet<Id> = staying_tables.chain(notes).cloned().collect();
    let groups_in_the_way = GroupsInTheWay::AsDrawn;
    move_block(
        document,
        &staying_ids,
        view,
        snap_step,
        groups_in_the_way,
        true,
    )
}

/// The `layout.move` that places every table and note not in `placed_ids`; `None` when all are.
pub(super) fn move_unplaced(
    document: &Diagram,
    placed_ids: &HashSet<Id>,
    view: ViewOptions,
    snap_step: Option<f64>,
    groups_in_the_way: GroupsInTheWay,
) -> Option<Value> {
    move_block(
        document,
        placed_ids,
        view,
        snap_step,
        groups_in_the_way,
        false,
    )
}

/// Lays out what is not in `placed_ids` as one block. With `stays_with_room` the block begins where
/// its tables began, when it lies on nothing there.
fn move_block(
    document: &Diagram,
    placed_ids: &HashSet<Id>,
    view: ViewOptions,
    snap_step: Option<f64>,
    groups_in_the_way: GroupsInTheWay,
    stays_with_room: bool,
) -> Option<Value> {
    let schema = &document.schema;
    let unplaced = SchemaSection {
        schemas: Vec::new(),
        enums: Vec::new(),
        tables: schema
            .tables
            .iter()
            .filter(|table| !placed_ids.contains(&table.id))
            .cloned()
            .collect(),
        relationships: schema.relationships.clone(),
        groups: schema.groups.clone(),
        notes: schema
            .notes
            .iter()
            .filter(|note| !placed_ids.contains(&note.id))
            .cloned()
            .collect(),
    };
    let mut layout = document.layout.clone();
    // A lock keeps a table where the link put it; this one was put nowhere.
    for table_layout in layout.tables.values_mut() {
        table_layout.locked = false;
    }
    for position in tidy_positions(&unplaced, &layout.clone(), view, snap_step) {
        if let Some(entry) = layout.tables.get_mut(position.id) {
            (entry.x, entry.y) = (position.x, position.y);
        } else if let Some(entry) = layout.notes.get_mut(position.id) {
            (entry.x, entry.y) = (position.x, position.y);
        }
    }
    if unplaced.tables.is_empty() {
        let mut top = 0.0;
        for note in &unplaced.notes {
            if let Some(entry) = layout.notes.get_mut(&note.id) {
                (entry.x, entry.y) = (0.0, top);
            }
            let height = layout
                .notes
                .get(&note.id)
                .map_or(DEFAULT_NOTE_SIZE.1, |entry| entry.height);
            let next_top = top + height + NOTE_GAP;
            top = snap_step.map_or(next_top, |step| (next_top / step).ceil() * step);
        }
    }

    let table_places = unplaced.tables.iter().filter_map(|table| {
        let entry = layout.tables.get(&table.id)?;
        Some((table.id.clone(), entry.x, entry.y))
    });
    let note_places = unplaced.notes.iter().filter_map(|note| {
        let entry = layout.notes.get(&note.id)?;
        Some((note.id.clone(), entry.x, entry.y))
    });
    let places: Vec<(Id, f64, f64)> = table_places.chain(note_places).collect();
    if places.is_empty() {
        return None;
    }

    let mut beside_table_ids = placed_beside(&schema.relationships, placed_ids);
    let mut block = SchemaSection {
        groups: Vec::new(),
        ..unplaced
    };
    let surroundings = (groups_in_the_way == GroupsInTheWay::AsDrawn).then(|| {
        let their_group_ids: HashSet<&Id> = block
            .tables
            .iter()
            .filter_map(|table| table.group_id.as_ref())
            .chain(block.notes.iter().filter_map(|note| note.group_id.as_ref()))
            .collect();
        let placed_neighbors = schema.tables.iter().filter(|table| {
            let group_id = table.group_id.as_ref();
            placed_ids.contains(&table.id)
                && group_id.is_some_and(|id| their_group_ids.contains(id))
        });
        if beside_table_ids.is_empty() {
            beside_table_ids.extend(placed_neighbors.map(|table| table.id.as_str()));
        }
        let mut surroundings = document.clone();
        surroundings
            .schema
            .tables
            .retain(|table| placed_ids.contains(&table.id));
        surroundings
            .schema
            .notes
            .retain(|note| placed_ids.contains(&note.id));
        // A group with only new tables is drawn around them, so it is part of the block.
        let drawn_around = draw_groups(&surroundings.schema, &mut surroundings.layout, view);
        let drawn_in_block = draw_groups(&block, &mut layout, view);
        let is_in_block = |id: &Id| drawn_in_block.contains(id) && !drawn_around.contains(id);
        let groups = std::mem::take(&mut surroundings.schema.groups);
        (block.groups, surroundings.schema.groups) =
            groups.into_iter().partition(|group| is_in_block(&group.id));
        surroundings
    });
    let group_places = block.groups.iter().filter_map(|group| {
        let entry = layout.groups.get(&group.id)?;
        Some((entry.x, entry.y))
    });
    let (block_left, block_top) = top_left(
        places
            .iter()
            .map(|place| (place.1, place.2))
            .chain(group_places),
    );

    // The canvas draws a group around its members, so only an empty group takes up room itself.
    let member_group_ids = schema
        .tables
        .iter()
        .filter_map(|table| table.group_id.as_deref());
    let note_group_ids = schema
        .notes
        .iter()
        .filter_map(|note| note.group_id.as_deref());
    let leave_out: HashSet<&str> = if surroundings.is_some() {
        HashSet::new()
    } else {
        places
            .iter()
            .map(|place| place.0.as_str())
            .chain(member_group_ids)
            .chain(note_group_ids)
            .collect()
    };
    let placement = ImportPlacement {
        document: surroundings.as_ref().unwrap_or(document),
        schema: &block,
        layout: &layout,
        beside_table_ids: &beside_table_ids,
        leave_out: &leave_out,
        view,
        snap_step,
    };
    let own_corner = stays_with_room.then(|| {
        let began_at = |id: &Id| {
            let entry = document.layout.tables.get(id);
            entry.map_or((0.0, 0.0), |entry| (entry.x, entry.y))
        };
        let first_corner = top_left(block.tables.iter().map(|table| began_at(&table.id)));
        let laid_out_corner = top_left(places.iter().map(|place| (place.1, place.2)));
        let step = snap_step.unwrap_or(1.0);
        let whole_steps = |distance: f64| javascript_round(distance / step) * step;
        (
            block_left + whole_steps(first_corner.0 - laid_out_corner.0),
            block_top + whole_steps(first_corner.1 - laid_out_corner.1),
        )
    });
    // The canvas draws a group anew around its tables, so the one they are in is not in their way.
    let own_group_ids = block
        .tables
        .iter()
        .filter_map(|table| table.group_id.as_deref());
    let own_placement = ImportPlacement {
        leave_out: &own_group_ids.collect(),
        ..placement
    };
    let (x, y) = own_corner
        .filter(|corner| has_room_at(&own_placement, *corner))
        .unwrap_or_else(|| import_position(&placement));
    let moves: Vec<Value> = places
        .iter()
        .map(|(id, left, top)| json!({ "id": id, "x": left - block_left + x, "y": top - block_top + y }))
        .collect();
    Some(json!({ "op": "layout.move", "moves": moves }))
}

/// The top left corner of a box around all of these.
fn top_left(corners: impl Iterator<Item = (f64, f64)>) -> (f64, f64) {
    corners.fold((f64::MAX, f64::MAX), |(left, top), (x, y)| {
        (left.min(x), top.min(y))
    })
}

/// Gives each group with tables the place the canvas draws it at (GR-01): around its tables, with the
/// padding and the header. Returns the ids of those groups.
fn draw_groups(schema: &SchemaSection, layout: &mut Layout, view: ViewOptions) -> HashSet<Id> {
    let mut edges_by_group: HashMap<&Id, [f64; 4]> = HashMap::new();
    for table in &schema.tables {
        let (Some(group_id), Some(place)) = (&table.group_id, layout.tables.get(&table.id)) else {
            continue;
        };
        let (right, bottom) = (
            place.x + place.width,
            place.y + table_height(table, place.collapsed, view),
        );
        let edges = edges_by_group
            .entry(group_id)
            .or_insert([place.x, place.y, right, bottom]);
        *edges = [
            edges[0].min(place.x),
            edges[1].min(place.y),
            edges[2].max(right),
            edges[3].max(bottom),
        ];
    }
    let mut drawn_ids = HashSet::new();
    for (group_id, [left, top, right, bottom]) in edges_by_group {
        let drawn = GroupLayout {
            x: left - GROUP_PADDING,
            y: top - GROUP_PADDING - GROUP_HEADER_HEIGHT,
            width: right - left + GROUP_PADDING * 2.0,
            height: bottom - top + GROUP_PADDING * 2.0 + GROUP_HEADER_HEIGHT,
            collapsed: false,
        };
        layout.groups.insert(group_id.clone(), drawn);
        drawn_ids.insert(group_id.clone());
    }
    drawn_ids
}

/// The placed tables that a relationship links to one that is not, which the block goes beside.
fn placed_beside<'schema>(
    relationships: &'schema [Relationship],
    placed_ids: &HashSet<Id>,
) -> HashSet<&'schema str> {
    relationships
        .iter()
        .filter_map(|relationship| {
            let (from, to) = (&relationship.from.table_id, &relationship.to.table_id);
            match (placed_ids.contains(from), placed_ids.contains(to)) {
                (true, false) => Some(from.as_str()),
                (false, true) => Some(to.as_str()),
                _ => None,
            }
        })
        .collect()
}
