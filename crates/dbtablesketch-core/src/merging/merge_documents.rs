//! Puts the changes from `base` to `other` into `mine`: a field takes the other value where `mine`
//! still has the one of `base`. Where both changed it to two values, `mine` stays and the conflict is
//! listed, but for looks and orders, which never ask.
//!
//! `editing/revert.rs` has the same rule, but only counts what it leaves, looks for objects by their
//! position and mends what does not fit without a word, so it cannot say what a person has to choose.

use serde_json::{Map, Value};

use super::conflicts::ConflictObject;
use super::differences::{Differences, find_object, is_object_list, is_same, object_lists};
use super::merged_places::merged_places;
use super::three_documents::{NO_VALUE, Sides, sides_of};
use crate::tools::{LAYOUT_FIELDS, id_of, objects_of, positions_by_id, shared_ids};

/// Both sides in one document.
pub(super) struct Merged {
    /// The document, with `mine` for every conflict.
    pub(super) document: Value,
    /// What needs a choice, in the document's order.
    pub(super) conflicts: Vec<Value>,
    /// Whether the other text of code mode was changed too and is left out.
    pub(super) other_text_changed: bool,
}

/// The value that only one side changed the field to, or none when both changed it to two values.
pub(super) fn chosen_value(sides: Sides<'_>) -> Option<&Value> {
    let [base, mine, other] = sides;
    if is_same(other, base) || is_same(other, mine) {
        Some(mine)
    } else if is_same(mine, base) {
        Some(other)
    } else {
        None
    }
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

/// Merges three documents, given as [`Sides`].
pub(super) fn merge_documents(sides: Sides<'_>) -> Merged {
    let mut merger = Merger::new(sides_of(sides, "schema"));
    let diagram = ConflictObject {
        kind: "diagram",
        object: sides[1],
        table_name: &NO_VALUE,
    };
    let mut document = sides[1].clone();
    let mut other_text_changed = false;
    for name in field_names(sides) {
        let values = sides_of(sides, name);
        let merged = match name {
            "format" | "format_version" | "id" | "layout" => continue,
            "schema" => merger.merge_fields(&diagram, "", values),
            "settings" => merger.merge_fields(&diagram, "settings.", values),
            "dbml_text" => {
                let chosen = chosen_value(values);
                other_text_changed = chosen.is_none();
                chosen.unwrap_or(values[1]).clone()
            }
            "meta" => chosen_value(values).unwrap_or(values[1]).clone(),
            _ => merger.merge_field(&diagram, name, values).clone(),
        };
        document[name] = merged;
    }
    document["layout"] = merged_places(sides, &document["schema"]);
    Merged {
        document,
        conflicts: merger.conflicts,
        other_text_changed,
    }
}

/// A line that one side added or changed, with the change.
type ChangedLine<'document> = (&'document Value, Value);

struct Merger<'document> {
    /// The tables that `mine` deleted, by id.
    deleted_by_mine: Map<String, Value>,
    /// The tables that the other deleted and that stay, since `mine` changed them.
    kept_tables: Map<String, Value>,
    lines_of_mine: Vec<ChangedLine<'document>>,
    lines_of_other: Vec<ChangedLine<'document>>,
    conflicts: Vec<Value>,
}

impl<'document> Merger<'document> {
    /// Nothing merged yet of these schema sections.
    fn new([base, mine, other]: Sides<'document>) -> Self {
        let tables_of_mine = positions_by_id(objects_of(&mine["tables"]));
        let mut deleted_by_mine = positions_by_id(objects_of(&base["tables"]));
        deleted_by_mine.retain(|id, _| !tables_of_mine.contains_key(id));
        Self {
            deleted_by_mine,
            kept_tables: Map::new(),
            lines_of_mine: changed_lines(base, mine),
            lines_of_other: changed_lines(base, other),
            conflicts: Vec::new(),
        }
    }

    fn merge_field(
        &mut self,
        object: &ConflictObject<'_>,
        field: &str,
        sides: Sides<'document>,
    ) -> &'document Value {
        chosen_value(sides).unwrap_or_else(|| {
            if !LAYOUT_FIELDS.contains(&field) && field != "settings.default_table_color" {
                self.conflicts.push(object.field_conflict(field, sides));
            }
            sides[1]
        })
    }

    /// Merges everything in an object that both sides have. `place` comes before the names of its
    /// fields.
    fn merge_fields(
        &mut self,
        object: &ConflictObject<'document>,
        place: &str,
        sides: Sides<'document>,
    ) -> Value {
        let mut merged = Map::new();
        for name in field_names(sides) {
            let values = sides_of(sides, name);
            let value = match name {
                name if is_object_list(name) => continue,
                "records" => self.merge_records(object, values),
                name => {
                    let field = format!("{place}{name}");
                    self.merge_field(object, &field, values).clone()
                }
            };
            merged.insert(name.to_string(), value);
        }
        let table_name = match object.kind {
            "table" => &object.object["name"],
            _ => object.table_name,
        };
        for (list_name, kind) in object_lists() {
            let lists = sides_of(sides, list_name);
            if lists[1].is_array() {
                let list = self.merge_lists(kind, table_name, lists);
                merged.insert(list_name.to_string(), Value::Array(list));
            }
        }
        Value::Object(merged)
    }

    fn merge_lists(
        &mut self,
        kind: &'static str,
        table_name: &'document Value,
        lists: Sides<'document>,
    ) -> Vec<Value> {
        let objects = lists.map(objects_of);
        let positions = objects.map(positions_by_id);
        let [_, mine, other] = objects;
        let only_in_other = other
            .iter()
            .filter(|object| !positions[1].contains_key(id_of(object)));
        let mut merged = Map::new();
        for object in mine.iter().chain(only_in_other) {
            let id = id_of(object);
            let versions = [0, 1, 2].map(|side| find_object(objects[side], &positions[side], id));
            let conflict_object = ConflictObject {
                kind,
                object,
                table_name,
            };
            if let Some(object) = self.merge_object(&conflict_object, versions) {
                merged.insert(id.to_string(), object);
            }
        }
        let ids = arranged_ids(lists);
        ids.into_iter().filter_map(|id| merged.remove(id)).collect()
    }

    /// The object as the merge has it, or none when it is gone.
    fn merge_object(
        &mut self,
        object: &ConflictObject<'document>,
        [base, mine, other]: [Option<&'document Value>; 3],
    ) -> Option<Value> {
        // What the other did to a line of a table that `mine` deleted goes with that table.
        let is_line = object.kind == "relationship";
        let goes_with_table =
            is_line && other.is_some_and(|line| is_line_of(line, &self.deleted_by_mine));
        match (mine, other) {
            (Some(mine), Some(other)) if !goes_with_table => {
                let sides = [base.unwrap_or(&NO_VALUE), mine, other];
                Some(self.merge_fields(object, "", sides))
            }
            (Some(mine), None) => {
                let stays = match base {
                    None => true,
                    Some(_) if is_line && is_line_of(mine, &self.kept_tables) => true,
                    Some(base) => self.ask_about_delete(object, "other", base, mine),
                };
                stays.then(|| mine.clone())
            }
            (None, Some(other)) if !goes_with_table => match base {
                None => Some(other.clone()),
                Some(base) => {
                    self.ask_about_delete(object, "mine", base, other);
                    None
                }
            },
            (mine, _) => mine.cloned(),
        }
    }

    /// Lists the conflict of a deleted object when the side that kept it changed it, and tells whether
    /// it did. A new line to a table is a change in it.
    fn ask_about_delete(
        &mut self,
        object: &ConflictObject<'document>,
        deleted_by: &str,
        base: &Value,
        kept: &Value,
    ) -> bool {
        let mut differences = Differences::default();
        differences.compare_objects(object.kind, base, kept);
        let mut also = differences.found;
        let id = id_of(object.object);
        if object.kind == "table" {
            let lines = match deleted_by {
                "mine" => &self.lines_of_other,
                _ => &self.lines_of_mine,
            };
            let own_lines = lines.iter().filter(|(line, _)| ends_of(line).contains(&id));
            also.extend(own_lines.map(|(_, change)| change.clone()));
        }
        if also.is_empty() {
            return false;
        }
        if object.kind == "table" && deleted_by == "other" {
            self.kept_tables.insert(id.to_string(), Value::Null);
        }
        self.conflicts
            .push(object.delete_conflict(deleted_by, also));
        true
    }

    /// Merges sample data cell by cell where all three have the same columns and as many rows, and as
    /// a whole otherwise: rows have no id.
    fn merge_records(
        &mut self,
        table: &ConflictObject<'document>,
        sides: Sides<'document>,
    ) -> Value {
        let mine = sides[1];
        let row_count = |records: &Value| objects_of(&records["rows"]).len();
        let has_same_cells = mine.is_object()
            && sides.into_iter().all(|records| {
                records["columns"] == mine["columns"] && row_count(records) == row_count(mine)
            });
        if !has_same_cells {
            return self.merge_field(table, "records", sides).clone();
        }
        let mut merged = mine.clone();
        for (row, cells) in objects_of(&mine["rows"]).iter().enumerate() {
            for position in 0..objects_of(cells).len() {
                let values = sides.map(|records| &records["rows"][row][position]);
                let value = chosen_value(values).unwrap_or_else(|| {
                    let id = &mine["columns"][position];
                    let mut columns = objects_of(&table.object["columns"]).iter();
                    let column = ConflictObject {
                        kind: "column",
                        object: columns
                            .find(|column| column["id"] == *id)
                            .unwrap_or(&NO_VALUE),
                        table_name: &table.object["name"],
                    };
                    self.conflicts.push(column.cell_conflict(row, values));
                    values[1]
                });
                merged["rows"][row][position] = value.clone();
            }
        }
        merged
    }
}

/// The ids of the tables at both ends of a line.
fn ends_of(line: &Value) -> [&str; 2] {
    ["from", "to"].map(|end| line[end]["table_id"].as_str().unwrap_or_default())
}

fn is_line_of(line: &Value, table_ids: &Map<String, Value>) -> bool {
    ends_of(line).iter().any(|id| table_ids.contains_key(*id))
}

/// The lines that are new or not as they were in a schema section.
fn changed_lines<'document>(base: &Value, side: &'document Value) -> Vec<ChangedLine<'document>> {
    let mut differences = Differences::default();
    differences.compare_lists(
        "relationship",
        &base["relationships"],
        &side["relationships"],
    );
    let lines = objects_of(&side["relationships"]);
    let positions = positions_by_id(lines);
    let changes = differences.found.into_iter();
    changes
        .filter_map(|change| Some((find_object(lines, &positions, id_of(&change))?, change)))
        .collect()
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
