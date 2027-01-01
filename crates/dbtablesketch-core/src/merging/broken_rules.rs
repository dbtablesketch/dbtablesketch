//! Changes that are fine alone and break a rule of the core together (PG-19.3, RT-01.6): something
//! that names an object the other side deleted, a second primary key, and a relationship whose ends
//! have another number of columns. Their pieces get one choice: each side's own version of all of them
//! fits, so no choice leads to another question.

use serde_json::{Map, Value};

use super::pieces::{Piece, Pieces};
use super::three_documents::{MINE, OTHER};
use crate::tools::{id_of, objects_of};

/// What one side's version of a piece names.
struct NamedPieces {
    holder: usize,
    side: usize,
    /// The objects that only this side has.
    named: Vec<usize>,
}

/// Calls `visit` with every id in the value of a field, its objects' own too, and the field it is in.
pub(super) fn visit_ids(field: &str, value: &Value, visit: &mut dyn FnMut(&str, &str)) {
    match value {
        Value::String(id) => {
            // Sample data names its columns in `columns`.
            if field == "id" || field.ends_with("_id") || ["column_ids", "columns"].contains(&field)
            {
                visit(field, id);
            }
        }
        Value::Array(values) => {
            for value in values {
                visit_ids(field, value, visit);
            }
        }
        Value::Object(fields) => {
            for (field, value) in fields {
                visit_ids(field, value, visit);
            }
        }
        _ => {}
    }
}

/// Gives one choice to all pieces that fit only together.
pub(super) fn join_broken_rules(pieces: &mut Pieces<'_>) {
    let named_pieces = named_pieces(pieces);
    // What is joined can only grow, so this ends.
    loop {
        let mut is_joined = join_missing_references(pieces, &named_pieces);
        is_joined |= join_primary_keys(pieces);
        is_joined |= join_column_counts(pieces);
        if !is_joined {
            return;
        }
    }
}

fn named_pieces(pieces: &Pieces<'_>) -> Vec<NamedPieces> {
    let mut objects = Map::new();
    for (position, piece) in pieces.list.iter().enumerate() {
        if piece.field.is_none() {
            objects.insert(id_of(piece.object.object).to_string(), position.into());
        }
    }
    let mut found = Vec::new();
    for (holder, piece) in pieces.list.iter().enumerate() {
        for side in [MINE, OTHER] {
            let mut named = Vec::new();
            let field = piece.field.as_deref().unwrap_or_default();
            visit_ids(field, piece.sides[side], &mut |field, id| {
                // The group and the schema of a new object are pieces of their own.
                let has_own_piece =
                    piece.is_addition() && ["group_id", "schema_id"].contains(&field);
                let position = objects.get(id).and_then(Value::as_u64);
                if let Some(position) = position
                    && !has_own_piece
                {
                    let position = position as usize;
                    if position != holder && !pieces.list[position].sides[side].is_null() {
                        named.push(position);
                    }
                }
            });
            if !named.is_empty() {
                found.push(NamedPieces {
                    holder,
                    side,
                    named,
                });
            }
        }
    }
    found
}

/// Whether the object is not in the result while nobody is asked about it.
fn is_gone(piece: &Piece<'_>) -> bool {
    piece.group.is_none() && piece.sides[piece.side].is_null()
}

fn join_missing_references(pieces: &mut Pieces<'_>, named_pieces: &[NamedPieces]) -> bool {
    let mut is_joined = false;
    for NamedPieces {
        holder,
        side,
        named,
    } in named_pieces
    {
        for position in named {
            let (piece, object) = (&pieces.list[*holder], &pieces.list[*position]);
            let can_name = piece.group.is_some() || piece.side == *side;
            let can_be_missing = object.group.is_some() || is_gone(object);
            let needs_object = can_name && can_be_missing;
            // What went only because the object did comes back with it: its relationships, or the
            // group of a table.
            let goes_with_object = object.is_asked
                && !named
                    .iter()
                    .any(|position| is_gone(&pieces.list[*position]));
            if !needs_object && !goes_with_object {
                continue;
            }
            // An object that is only there for another one that stays brings nothing back.
            let is_used_anew = !piece.is_deletion() || piece.object.kind == "relationship";
            if needs_object && is_used_anew && object.is_deletion() && !object.is_asked {
                pieces.list[*position].is_asked = true;
                is_joined = true;
            }
            is_joined |= pieces.join(*position, *holder, "missing_reference");
        }
    }
    is_joined
}

/// Whether one side's version of a piece makes a column or an index a primary key.
fn is_primary_key(piece: &Piece<'_>, side: usize) -> bool {
    let value = piece.sides[side];
    match piece.field.as_deref() {
        None => is_key_object(value),
        Some("primary_key") => *value == true,
        Some("kind") => *value == "primary",
        _ => false,
    }
}

fn is_key_object(object: &Value) -> bool {
    object["primary_key"] == true || object["kind"] == "primary"
}

fn join_primary_keys(pieces: &mut Pieces<'_>) -> bool {
    let mut key_pieces: Vec<usize> = Vec::new();
    for (position, piece) in pieces.list.iter().enumerate() {
        let is_changed = is_primary_key(piece, MINE) != is_primary_key(piece, OTHER);
        if is_changed && !piece.object.table.is_null() {
            key_pieces.push(position);
        }
    }
    let mut is_joined = false;
    // The pieces of a table stand together.
    let table_of = |position: usize| id_of(pieces.list[position].object.table);
    let tables: Vec<&[usize]> = key_pieces
        .chunk_by(|one, two| table_of(*one) == table_of(*two))
        .collect();
    for positions in tables {
        let list = &pieces.list;
        let table = list[positions[0]].object.table;
        let parts = ["columns", "indexes"].map(|parts| objects_of(&table[parts]));
        let keys = parts.concat();
        let count_of_mine = keys.iter().filter(|part| is_key_object(part)).count();
        let count_changed = |is_key: &dyn Fn(&Piece<'_>) -> bool| {
            let changed = positions
                .iter()
                .filter(|position| is_key(&list[**position]));
            changed.count()
        };
        let count_alike = count_of_mine - count_changed(&|piece| is_primary_key(piece, MINE));
        let count_of_other = count_alike + count_changed(&|piece| is_primary_key(piece, OTHER));
        let most = count_alike
            + count_changed(&|piece| piece.group.is_some() || is_primary_key(piece, piece.side));
        // A side that has two already is asked nothing about them.
        if most > 1 && count_of_mine <= 1 && count_of_other <= 1 {
            for position in positions {
                is_joined |= pieces.join(positions[0], *position, "multiple_primary_keys");
            }
        }
    }
    is_joined
}

/// One side gave both ends of a relationship more or fewer columns, and the other changed one end.
fn join_column_counts(pieces: &mut Pieces<'_>) -> bool {
    let mut is_joined = false;
    for from in 0..pieces.list.len() {
        let piece = &pieces.list[from];
        if piece.field.as_deref() != Some("from") {
            continue;
        }
        let key_of_other_end = format!("relationship {} to", id_of(piece.object.object));
        let Some(to) = pieces.position_of(&key_of_other_end) else {
            continue;
        };
        let column_count = |side: usize| objects_of(&piece.sides[side]["column_ids"]).len();
        let is_choice = piece.group.is_some() || pieces.list[to].group.is_some();
        if is_choice && column_count(MINE) != column_count(OTHER) {
            is_joined |= pieces.join(from, to, "relationship_column_count");
        }
    }
    is_joined
}
