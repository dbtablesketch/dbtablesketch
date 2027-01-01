//! What a merge has to ask (PG-19.3): one field with two new values, an object that one side deleted
//! and the other changed, or changes that break a rule together. The app makes the sentences; here are
//! the ids, names and values.

use serde_json::Value;

use super::differences::{Differences, is_same};
use super::pieces::{Piece, PieceObject, Pieces};
use super::three_documents::{MINE, NO_VALUE, OTHER, SIDE_NAMES};
use crate::tools::{id_of, json_object};

/// A question with the number of its group.
pub(super) struct Conflict {
    pub(super) group: usize,
    pub(super) answer: Value,
}

/// One conflict for each group, in the document's order.
pub(super) fn conflicts_of(pieces: &Pieces<'_>) -> Vec<Conflict> {
    let mut groups: Vec<(usize, Vec<&Piece<'_>>)> = Vec::new();
    for piece in &pieces.list {
        let Some(group) = piece.group else {
            continue;
        };
        match groups.iter_mut().find(|(known, _)| *known == group) {
            Some((_, members)) => members.push(piece),
            None => groups.push((group, vec![piece])),
        }
    }
    let conflicts = groups.into_iter().map(|(group, members)| Conflict {
        group,
        answer: describe(&members),
    });
    conflicts.collect()
}

/// The piece that the question is about: a deleted table or else another deleted object, or else a
/// field with two values. None when the changes only break a rule together.
fn main_piece<'pieces, 'document>(
    members: &[&'pieces Piece<'document>],
) -> Option<&'pieces Piece<'document>> {
    let find = |is_it: &dyn Fn(&Piece<'_>) -> bool| members.iter().copied().find(|one| is_it(one));
    let is_deleted = |piece: &Piece<'_>| piece.is_asked && piece.is_deletion();
    find(&|piece| is_deleted(piece) && piece.object.kind == "table")
        .or_else(|| find(&is_deleted))
        .or_else(|| find(&|piece| piece.is_asked))
}

fn describe(members: &[&Piece<'_>]) -> Value {
    let main = main_piece(members);
    let rule = members.iter().find_map(|piece| piece.rule);
    let (key, object) = match main {
        Some(piece) => (piece.key.clone(), piece.object),
        None => {
            // Two primary keys are a question about their table.
            let table = PieceObject {
                kind: "table",
                object: members[0].object.table,
                table: &NO_VALUE,
            };
            let key = format!("table {} {}", id_of(table.object), rule.unwrap_or_default());
            (key, table)
        }
    };
    let mut conflict = json_object(&[
        ("key", &key.into()),
        ("kind", &object.kind.into()),
        ("id", &object.object["id"]),
        ("name", &object.object["name"]),
        ("table_name", &object.table["name"]),
        ("field", &NO_VALUE),
        ("row", &NO_VALUE),
        ("before", &NO_VALUE),
        ("mine", &NO_VALUE),
        ("other", &NO_VALUE),
        ("deleted_by", &NO_VALUE),
        ("rule", &rule.into()),
        ("also", &changes_of(members, main)),
    ]);
    if let Some(piece) = main {
        if let Some(field) = &piece.field {
            conflict["field"] = field.as_str().into();
            conflict["row"] = piece.row.into();
            for (name, value) in ["before", "mine", "other"].into_iter().zip(piece.sides) {
                conflict[name] = value.clone();
            }
        } else {
            conflict["deleted_by"] = SIDE_NAMES[deleting_side(piece)].into();
        }
    }
    conflict
}

fn deleting_side(piece: &Piece<'_>) -> usize {
    MINE + OTHER - piece.holding_side()
}

/// What both sides did that goes with the choice, without what the question says already.
fn changes_of(members: &[&Piece<'_>], main: Option<&Piece<'_>>) -> Value {
    let mut changes = Differences::default();
    for piece in members {
        let is_main = main.is_some_and(|main| main.key == piece.key);
        let (kind, object) = (piece.object.kind, piece.object.object);
        let holder = piece.holding_side();
        if let Some(field) = &piece.field {
            for side in [MINE, OTHER] {
                if !is_main && !is_same(piece.sides[side], piece.sides[0]) {
                    changes.by = SIDE_NAMES[side];
                    changes.add("changed", kind, object, vec![field.as_str().into()]);
                }
            }
        } else if piece.is_addition() {
            changes.by = SIDE_NAMES[holder];
            changes.add("added", kind, object, Vec::new());
        } else {
            // That a relationship went with its table or its column needs no word.
            if !is_main && kind != "relationship" {
                changes.by = SIDE_NAMES[deleting_side(piece)];
                changes.add("removed", kind, object, Vec::new());
            }
            changes.by = SIDE_NAMES[holder];
            changes.compare_objects(kind, piece.sides[0], piece.sides[holder]);
        }
    }
    Value::Array(changes.found)
}
