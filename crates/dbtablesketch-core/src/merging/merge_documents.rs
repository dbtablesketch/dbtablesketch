//! Puts the changes from `base` to `other` into `mine`: a field takes the other value where `mine`
//! still has the one of `base`. Where both changed it to two values there is a conflict with a choice,
//! but for looks and orders, which never ask and stay as in `mine`.
//!
//! `editing/revert.rs` has the same rule, but only counts what it leaves, looks for objects by their
//! position and mends what does not fit without a word, so it cannot say what a person has to choose.

use serde_json::{Map, Value};

use super::broken_rules::join_broken_rules;
use super::conflicts::{Conflict, conflicts_of};
use super::differences::{Differences, find_object, is_object_list, object_lists};
use super::merged_places::merged_places;
use super::pieces::{PieceObject, Pieces, plain_side};
use super::three_documents::{MINE, NO_VALUE, OTHER, SIDE_NAMES, Sides, sides_of};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::tools::{id_of, objects_of, positions_by_id, shared_ids};

/// Three documents with what differs and what has to be asked.
pub(super) struct Merge<'document> {
    sides: Sides<'document>,
    pieces: Pieces<'document>,
    /// What needs a choice, in the document's order.
    pub(super) conflicts: Vec<Conflict>,
}

impl<'document> Merge<'document> {
    /// Compares the documents. Every conflict has `mine` until something else is chosen.
    pub(super) fn new(sides: Sides<'document>) -> Self {
        let mut pieces = Pieces::default();
        pieces.merge_document(sides);
        join_broken_rules(&mut pieces);
        for piece in &mut pieces.list {
            if piece.group.is_some() {
                piece.side = MINE;
            }
        }
        let conflicts = conflicts_of(&pieces);
        Self {
            sides,
            pieces,
            conflicts,
        }
    }

    /// Takes the side that `choices` names for each conflict. It has to name every one and no other.
    pub(super) fn choose(&mut self, choices: &Map<String, Value>) -> Result<(), CoreFailure> {
        let mut is_complete = choices.len() == self.conflicts.len();
        for conflict in &self.conflicts {
            let choice = conflict.answer["key"]
                .as_str()
                .and_then(|key| choices.get(key));
            let side = [MINE, OTHER]
                .into_iter()
                .find(|side| choice.is_some_and(|choice| *choice == SIDE_NAMES[*side]));
            is_complete &= side.is_some();
            for piece in &mut self.pieces.list {
                if piece.group == Some(conflict.group) {
                    piece.side = side.unwrap_or(MINE);
                }
            }
        }
        if is_complete {
            return Ok(());
        }
        Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "choices must name mine or other for every conflict of the merge, and nothing else",
        ))
    }

    /// Both sides in one document, with what is chosen for each conflict.
    pub(super) fn document(&mut self) -> Value {
        self.pieces.merge_document(self.sides)
    }

    /// Whether the other text of code mode was changed too and is left out.
    pub(super) fn is_other_text_left_out(&self) -> bool {
        plain_side(sides_of(self.sides, "dbml_text")).is_none()
    }
}

/// The value that only one side changed the field to, or that of `mine`.
fn plain_value(sides: Sides<'_>) -> Value {
    sides[plain_side(sides).unwrap_or(MINE)].clone()
}

/// The names of the fields that any side has, those of `mine` first. A set of its own for them would
/// make `core.wasm` larger.
pub(super) fn field_names([base, mine, other]: Sides<'_>) -> Vec<&str> {
    let mut names: Vec<&str> = Vec::new();
    for side in [mine, base, other] {
        for (name, _) in side.as_object().into_iter().flatten() {
            if !names.contains(&name.as_str()) {
                names.push(name);
            }
        }
    }
    names
}

impl<'document> Pieces<'document> {
    /// The merged document. The first walk finds the pieces.
    fn merge_document(&mut self, sides: Sides<'document>) -> Value {
        let diagram = PieceObject {
            kind: "diagram",
            object: sides[MINE],
            table: &NO_VALUE,
        };
        let mut document = sides[MINE].clone();
        for name in field_names(sides) {
            let values = sides_of(sides, name);
            document[name] = match name {
                "format" | "format_version" | "id" | "layout" => continue,
                "schema" => self.merge_fields(&diagram, "", values),
                "settings" => self.merge_fields(&diagram, "settings.", values),
                "dbml_text" | "meta" => plain_value(values),
                _ => self.take_field(&diagram, name, None, values),
            };
        }
        document["layout"] = merged_places(sides, &document["schema"]);
        document
    }

    /// Merges everything in an object that both sides have. `place` comes before the names of its
    /// fields.
    fn merge_fields(
        &mut self,
        object: &PieceObject<'document>,
        place: &str,
        sides: Sides<'document>,
    ) -> Value {
        let mut merged = Map::new();
        for name in field_names(sides) {
            let values = sides_of(sides, name);
            let value = match name {
                name if is_object_list(name) => continue,
                "records" => self.merge_records(object, values),
                name => self.take_field(object, &format!("{place}{name}"), None, values),
            };
            merged.insert(name.to_string(), value);
        }
        let table = match object.kind {
            "table" => object.object,
            _ => object.table,
        };
        for (list_name, kind) in object_lists() {
            let lists = sides_of(sides, list_name);
            if lists[MINE].is_array() {
                let list = self.merge_lists(kind, table, lists);
                merged.insert(list_name.to_string(), Value::Array(list));
            }
        }
        Value::Object(merged)
    }

    fn merge_lists(
        &mut self,
        kind: &'static str,
        table: &'document Value,
        lists: Sides<'document>,
    ) -> Vec<Value> {
        let objects = lists.map(objects_of);
        let positions = objects.map(positions_by_id);
        let [_, mine, other] = objects;
        let only_in_other = other
            .iter()
            .filter(|object| !positions[MINE].contains_key(id_of(object)));
        let mut merged = Map::new();
        for object in mine.iter().chain(only_in_other) {
            let id = id_of(object);
            let versions = [0, MINE, OTHER]
                .map(|side| find_object(objects[side], &positions[side], id).unwrap_or(&NO_VALUE));
            let piece_object = PieceObject {
                kind,
                object,
                table,
            };
            if let Some(object) = self.merge_object(&piece_object, versions) {
                merged.insert(id.to_string(), object);
            }
        }
        let ids = arranged_ids(lists);
        ids.into_iter().filter_map(|id| merged.remove(id)).collect()
    }

    /// The object as the merge has it, or none when it is gone.
    fn merge_object(
        &mut self,
        object: &PieceObject<'document>,
        sides: Sides<'document>,
    ) -> Option<Value> {
        let [base, mine, other] = sides;
        if mine == other {
            // Most of a large diagram: there is nothing to look for in it.
            return Some(mine.clone());
        }
        if !mine.is_null() && !other.is_null() {
            return Some(self.merge_fields(object, "", sides));
        }
        let (holder, deleter) = match mine.is_null() {
            true => (OTHER, MINE),
            false => (MINE, OTHER),
        };
        let side = self.side_of(object, None, None, sides, || {
            if base.is_null() {
                return Some(holder);
            }
            // A new color or place is no reason to keep what the other side deleted.
            let mut differences = Differences::default();
            differences.compare_objects(object.kind, base, sides[holder]);
            differences.found.is_empty().then_some(deleter)
        });
        if sides[side].is_null() {
            return None;
        }
        let mut merged = sides[side].clone();
        if base.is_null() {
            // A new object stays when the group or the schema it was put in is gone.
            for field in ["group_id", "schema_id"] {
                if !merged[field].is_null() {
                    merged[field] = self.take_field(object, field, None, sides_of(sides, field));
                }
            }
        }
        Some(merged)
    }

    /// Merges sample data cell by cell where all three have the same columns and as many rows, and as
    /// a whole otherwise: rows have no id.
    fn merge_records(&mut self, table: &PieceObject<'document>, sides: Sides<'document>) -> Value {
        let mine = sides[MINE];
        let row_count = |records: &Value| objects_of(&records["rows"]).len();
        let has_same_cells = mine.is_object()
            && sides.into_iter().all(|records| {
                records["columns"] == mine["columns"] && row_count(records) == row_count(mine)
            });
        if !has_same_cells {
            return self.take_field(table, "records", None, sides);
        }
        let mut merged = mine.clone();
        for (row, cells) in objects_of(&mine["rows"]).iter().enumerate() {
            for position in 0..objects_of(cells).len() {
                let values = sides.map(|records| &records["rows"][row][position]);
                // Only a cell that the sides do not have alike needs its column.
                if values[MINE] == values[OTHER] {
                    continue;
                }
                let id = &mine["columns"][position];
                let mut columns = objects_of(&table.object["columns"]).iter();
                let column = PieceObject {
                    kind: "column",
                    object: columns
                        .find(|column| column["id"] == *id)
                        .unwrap_or(&NO_VALUE),
                    table: table.object,
                };
                merged["rows"][row][position] =
                    self.take_field(&column, "records", Some(row), values);
            }
        }
        merged
    }
}

/// Every id of a list of both sides, in the order of `mine` when that was changed and else in the
/// other's. What only one side has comes behind the object it stands behind there.
fn arranged_ids([base, mine, other]: Sides<'_>) -> Vec<&str> {
    let is_order_changed = shared_ids(base, mine) != shared_ids(mine, base);
    let (leading, following) = if is_order_changed {
        (mine, other)
    } else {
        (other, mine)
    };
    let leading = objects_of(leading);
    let positions = positions_by_id(leading);
    // The first place is in front of everything, the others are behind each object.
    let mut places: Vec<Vec<&str>> = vec![Vec::new()];
    places.extend(leading.iter().map(|object| vec![id_of(object)]));
    let mut place = 0;
    for id in objects_of(following).iter().map(id_of) {
        match positions.get(id).and_then(Value::as_u64) {
            Some(position) => place = position as usize + 1,
            None => places[place].push(id),
        }
    }
    places.concat()
}
