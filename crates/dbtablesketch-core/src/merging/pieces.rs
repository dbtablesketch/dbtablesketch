//! The pieces of a merge: everything that `mine` and the other do not have alike, each taken whole from
//! one of them. Pieces that fit only together have one group, and with it one choice.

use serde_json::{Map, Value};

use super::differences::is_same;
use super::three_documents::{MINE, OTHER, Sides};
use crate::tools::{LAYOUT_FIELDS, id_of};

/// The object a piece is about.
#[derive(Clone, Copy)]
pub(super) struct PieceObject<'document> {
    /// Its kind; `diagram` for the diagram itself.
    pub(super) kind: &'static str,
    /// The object as `mine` has it, or as the other has it when `mine` does not.
    pub(super) object: &'document Value,
    /// The table it is in, null when it is in none.
    pub(super) table: &'document Value,
}

/// A field that the sides do not have alike, or an object that only one of them has.
pub(super) struct Piece<'document> {
    /// The same for the same three documents.
    pub(super) key: String,
    pub(super) object: PieceObject<'document>,
    /// None when it is the object itself.
    pub(super) field: Option<String>,
    /// The row of a cell of the sample data.
    pub(super) row: Option<usize>,
    /// The values of the field or the object itself, null where there is none.
    pub(super) sides: Sides<'document>,
    /// The side it is taken from.
    pub(super) side: usize,
    /// Whether the two sides contradict each other in it.
    pub(super) is_asked: bool,
    /// The pieces that stand and fall with it have the same number. None when nobody is asked.
    pub(super) group: Option<usize>,
    /// The code of the rule that made it part of its group.
    pub(super) rule: Option<&'static str>,
}

impl Piece<'_> {
    /// Whether one side deleted the object.
    pub(super) fn is_deletion(&self) -> bool {
        self.field.is_none() && !self.sides[0].is_null()
    }

    /// Whether one side added the object.
    pub(super) fn is_addition(&self) -> bool {
        self.field.is_none() && self.sides[0].is_null()
    }

    /// The side that has the object, when only one has.
    pub(super) fn holding_side(&self) -> usize {
        if self.sides[MINE].is_null() {
            OTHER
        } else {
            MINE
        }
    }
}

/// The side that a value is taken from without a question, or none when both changed it to two
/// values.
pub(super) fn plain_side([base, mine, other]: Sides<'_>) -> Option<usize> {
    if is_same(other, base) || is_same(other, mine) {
        Some(MINE)
    } else if is_same(mine, base) {
        Some(OTHER)
    } else {
        None
    }
}

/// Every piece, in the order of the document.
#[derive(Default)]
pub(super) struct Pieces<'document> {
    pub(super) list: Vec<Piece<'document>>,
    /// Where each piece stands in the list, by key.
    positions: Map<String, Value>,
}

impl<'document> Pieces<'document> {
    /// The value that the merge has in the field. Looks never ask.
    pub(super) fn take_field(
        &mut self,
        object: &PieceObject<'document>,
        field: &str,
        row: Option<usize>,
        sides: Sides<'document>,
    ) -> Value {
        let plain_side = plain_side(sides);
        let is_look = LAYOUT_FIELDS.contains(&field) || field == "settings.default_table_color";
        let side = if is_look || is_same(sides[MINE], sides[OTHER]) {
            plain_side.unwrap_or(MINE)
        } else {
            self.side_of(object, Some(field), row, sides, || plain_side)
        };
        sides[side].clone()
    }

    /// The side that a piece is taken from. The first walk through the documents makes the pieces,
    /// and `plain_side` says which side each has when nobody is asked.
    pub(super) fn side_of(
        &mut self,
        object: &PieceObject<'document>,
        field: Option<&str>,
        row: Option<usize>,
        sides: Sides<'document>,
        plain_side: impl FnOnce() -> Option<usize>,
    ) -> usize {
        let mut key = format!(
            "{} {} {}",
            object.kind,
            id_of(object.object),
            field.unwrap_or("deleted")
        );
        if let Some(row) = row {
            key = format!("{key} {row}");
        }
        if let Some(position) = self.position_of(&key) {
            return self.list[position].side;
        }
        let position = self.list.len();
        let plain_side = plain_side();
        let side = plain_side.unwrap_or(MINE);
        self.positions.insert(key.clone(), position.into());
        self.list.push(Piece {
            key,
            object: *object,
            field: field.map(str::to_string),
            row,
            sides,
            side,
            is_asked: plain_side.is_none(),
            group: plain_side.is_none().then_some(position),
            rule: None,
        });
        side
    }

    pub(super) fn position_of(&self, key: &str) -> Option<usize> {
        let position = self.positions.get(key)?.as_u64()?;
        Some(position as usize)
    }

    /// Gives two pieces one choice, and tells whether they had none or two. The group of a piece has
    /// the number of one that was in it from the start, so no two groups have the same.
    pub(super) fn join(&mut self, one: usize, two: usize, rule: &'static str) -> bool {
        let (group_of_one, group_of_two) = (self.list[one].group, self.list[two].group);
        if group_of_one.is_some() && group_of_one == group_of_two {
            return false;
        }
        let group = group_of_one.unwrap_or(one);
        for (position, piece) in self.list.iter_mut().enumerate() {
            let is_in_two =
                position == two || (group_of_two.is_some() && piece.group == group_of_two);
            if position == one || is_in_two {
                piece.group = Some(group);
            }
        }
        self.list[one].rule.get_or_insert(rule);
        true
    }
}
