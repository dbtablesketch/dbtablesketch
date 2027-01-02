//! Moves typed code behind what others did to the text since (RT-06.3), by places alone: the text
//! that the person typed in is not needed, only how each batch after it changed the text.
//!
//! What was typed is never dropped. Of two inserts at one place the earlier one stands first. What
//! somebody typed into a place that another deleted stays there when it can stand by itself, as
//! whole lines. The same change made twice counts once. Where both put other text in the place of
//! the same text, or anything else would be lost or run together, the code cannot be moved.

#[cfg(feature = "dbml-import")]
use std::collections::HashMap;

#[cfg(feature = "dbml-import")]
use super::same_moment::EarlierBatch;
#[cfg(feature = "dbml-import")]
use super::typed_code::OwnWaiting;
use crate::protocol::TextChange;

#[cfg(feature = "dbml-import")]
/// A batch that ran after the typed code's `base_revision`, with what it did to the text.
#[derive(Debug, Clone, Copy)]
pub struct EarlierCode<'batch> {
    /// The batch's id.
    pub batch_id: &'batch str,
    /// Who made it and what it wrote.
    pub batch: &'batch EarlierBatch,
    /// How it changed the text; `None` when the diagram had none.
    pub code_changes: Option<&'batch [TextChange]>,
}

/// Text replaced by other text, with its places in UTF-16 units.
#[derive(Debug, Clone, PartialEq, Eq)]
struct PlacedChange {
    from: usize,
    to: usize,
    /// The new text; `None` when only its length is known.
    insert: Option<String>,
    insert_length: usize,
    /// Whether it stands where somebody deleted what was around it.
    is_left_alone: bool,
}

impl PlacedChange {
    fn is_insert(&self) -> bool {
        self.from == self.to
    }

    /// Whether all of this stands before `other`, which is made behind it. Of two inserts at one
    /// place this one does only when `is_first`.
    fn is_before(&self, other: &Self, is_first: bool) -> bool {
        self.to < other.from
            || (self.to == other.from && (is_first || !self.is_insert() || !other.is_insert()))
    }

    fn contains(&self, other: &Self) -> bool {
        self.from <= other.from && other.to <= self.to
    }

    fn is_the_same_as(&self, other: &Self) -> bool {
        (self.from, self.to) == (other.from, other.to)
            && self.insert.is_some()
            && self.insert == other.insert
    }
}

/// A part of the text, from its first unit to the one behind it.
type Span = (usize, usize);

#[cfg(feature = "dbml-import")]
/// Why code cannot be moved.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum CannotMove {
    /// Its changes are not in text order or overlap.
    IsNoEdit,
    /// It meets what the batch at this place of the list did.
    Meets(usize),
    /// Nobody can tell where it belongs: the text changed without edits by the batch at this place,
    /// or a batch it stands behind was refused.
    HasNoPlace(Option<usize>),
}

/// An edit behind another one of the same text.
struct Behind {
    changes: Vec<PlacedChange>,
    /// Text of the other edit that stands where this one deletes what is around it.
    left_alone: Vec<Span>,
    /// Whether both changed one place.
    has_met: bool,
}

fn units(text: &str) -> usize {
    text.chars().map(char::len_utf16).sum()
}

/// The changes with their places; `None` when they are not in text order or overlap.
fn placed(changes: &[TextChange]) -> Option<Vec<PlacedChange>> {
    let mut placed: Vec<PlacedChange> = Vec::with_capacity(changes.len());
    let mut last = 0;
    for change in changes {
        let (from, to) = (
            usize::try_from(change.from).ok()?,
            usize::try_from(change.to).ok()?,
        );
        if from < last || to < from {
            return None;
        }
        last = to;
        if from < to || !change.insert.is_empty() {
            placed.push(PlacedChange {
                from,
                to,
                insert: Some(change.insert.clone()),
                insert_length: units(&change.insert),
                is_left_alone: false,
            });
        }
    }
    Some(placed)
}

#[cfg(feature = "dbml-import")]
/// The edit that takes `changes` back, without the text it brings back.
fn taken_back(changes: &[PlacedChange]) -> Vec<PlacedChange> {
    let (mut inserted, mut removed) = (0, 0);
    let turn = |change: &PlacedChange| {
        let from = change.from + inserted - removed;
        inserted += change.insert_length;
        removed += change.to - change.from;
        PlacedChange {
            from,
            to: from + change.insert_length,
            insert: None,
            insert_length: change.to - change.from,
            is_left_alone: false,
        }
    };
    changes.iter().map(turn).collect()
}

/// `edit` as it is once `other`, an edit of the same text, was made. Of two inserts at one place the
/// one of `other` stands first when `is_other_first`. `None` when text would be lost.
fn behind(edit: &[PlacedChange], other: &[PlacedChange], is_other_first: bool) -> Option<Behind> {
    let mut behind = Behind {
        changes: Vec::with_capacity(edit.len()),
        left_alone: Vec::new(),
        has_met: false,
    };
    // How much `other` added in front of the place reached, and how much it took away there.
    let (mut added, mut removed) = (0, 0);
    let mut others = other;
    for change in edit {
        while let [first, rest @ ..] = others {
            if !first.is_before(change, is_other_first) {
                break;
            }
            behind.has_met |= first.is_insert() && change.is_insert() && first.to == change.from;
            added += first.insert_length;
            removed += first.to - first.from;
            others = rest;
        }
        let met = others.iter().take_while(|other| other.from < change.to);
        let met: Vec<&PlacedChange> = met.collect();
        if met.iter().any(|other| other.is_the_same_as(change)) {
            behind.has_met = true;
            continue;
        }
        let has_text = change.insert_length > 0;
        let mut is_left_alone = change.is_left_alone;
        // What `other` leaves of the text that this change takes away.
        let mut parts: Vec<Span> = Vec::new();
        let mut add_part = |from: usize, to: usize| match parts.last_mut() {
            _ if from == to => {}
            Some(last) if last.1 == from => last.1 = to,
            _ => parts.push((from, to)),
        };
        let (mut added_here, mut removed_here) = (added, removed);
        let mut reached = change.from;
        for other in &met {
            behind.has_met = true;
            match (has_text, other.insert_length > 0) {
                (true, true) => return None,
                (true, false) if change.contains(other) => {}
                (true, false) if other.contains(change) => is_left_alone = true,
                (false, true) if other.contains(change) => {}
                (false, true) if change.contains(other) => {
                    let from = other.from + added_here - removed_here;
                    behind.left_alone.push((from, from + other.insert_length));
                }
                (false, false) => {}
                _ => return None,
            }
            if other.from > reached {
                add_part(
                    reached + added_here - removed_here,
                    other.from + added_here - removed_here,
                );
            }
            added_here += other.insert_length;
            removed_here += other.to - other.from;
            reached = reached.max(other.to);
        }
        if reached < change.to {
            add_part(
                reached + added_here - removed_here,
                change.to + added_here - removed_here,
            );
        }
        if has_text && parts.is_empty() {
            let first = met.first().map_or(change.from, |other| other.from);
            let place = change.from.min(first) + added - removed;
            parts.push((place, place));
        }
        for (number, (from, to)) in parts.into_iter().enumerate() {
            // The text goes with the first part, and one with text has no other.
            let is_first = number == 0;
            behind.changes.push(PlacedChange {
                from,
                to,
                insert: match is_first {
                    true => change.insert.clone(),
                    false => Some(String::new()),
                },
                insert_length: if is_first { change.insert_length } else { 0 },
                is_left_alone,
            });
        }
    }
    Some(behind)
}

/// The place behind `changes` of `place`, which none of them takes away.
fn place_behind(place: usize, changes: &[PlacedChange]) -> usize {
    let before = changes.iter().take_while(|change| change.to <= place);
    let (added, removed) = before.fold((0, 0), |(added, removed), change| {
        (
            added + change.insert_length,
            removed + change.to - change.from,
        )
    });
    place + added - removed
}

/// What `changes` leave of `span`. Text that they put across one of its ends does not belong to it.
#[cfg(feature = "dbml-import")]
fn span_behind(span: Span, changes: &[PlacedChange]) -> Span {
    let (mut start, mut end) = (None, None);
    let (mut added, mut removed) = (0, 0);
    for change in changes {
        let place = change.from + added - removed;
        if start.is_none() && change.to > span.0 {
            start = Some(match change.from < span.0 {
                true => place + change.insert_length,
                false => span.0 + added - removed,
            });
        }
        let is_behind_the_end = change.is_insert() && change.from == span.1;
        if end.is_none() && (change.to > span.1 || is_behind_the_end) {
            end = Some(match change.from < span.1 {
                true => place,
                false => span.1 + added - removed,
            });
        }
        added += change.insert_length;
        removed += change.to - change.from;
    }
    let start = start.unwrap_or_else(|| span.0 + added - removed);
    let end = end.unwrap_or_else(|| span.1 + added - removed);
    (start, end.max(start))
}

/// Typed code where it belongs in the text of now.
#[derive(Debug, Default)]
pub(super) struct MovedCode {
    /// Its changes of that text.
    pub changes: Vec<TextChange>,
    /// The batches that changed the same places, by their place in the list.
    #[cfg_attr(not(feature = "dbml-import"), expect(dead_code))]
    pub met: Vec<usize>,
    /// What stands in the text after the changes where the text around it was deleted.
    left_alone: Vec<Span>,
}

impl MovedCode {
    /// Whether the text that was left alone stands as whole lines in `text`, the text after the
    /// changes. Else it would run together with text that nobody typed it beside.
    pub(super) fn stands_alone(&self, text: &str) -> bool {
        if self.left_alone.is_empty() {
            return true;
        }
        let units: Vec<u16> = text.encode_utf16().collect();
        let line_end = u16::from(b'\n');
        let is_line_end = |place: usize| units.get(place).is_none_or(|unit| *unit == line_end);
        self.left_alone.iter().all(|&(from, to)| {
            if from == to {
                return true;
            }
            let starts_a_line = from == 0 || is_line_end(from - 1);
            let ends_a_line = to >= units.len() || is_line_end(to - 1);
            (starts_a_line && ends_a_line) || (is_line_end(from) && is_line_end(to))
        })
    }
}

#[cfg(feature = "dbml-import")]
/// Another's edit on the way to where the typed code stands.
struct OtherEdit {
    batch: usize,
    changes: Vec<PlacedChange>,
}

#[cfg(feature = "dbml-import")]
/// The edits by others that lie between the text the person typed in and the text of now, each
/// placed in the text behind the ones before it.
fn edits_between(
    own_waiting: &[OwnWaiting],
    earlier: &[EarlierCode<'_>],
) -> Result<Vec<OtherEdit>, CannotMove> {
    let own_waiting = own_waiting.iter();
    let mut own_waiting: HashMap<&str, &OwnWaiting> =
        own_waiting.map(|own| (&*own.batch_id, own)).collect();
    let mut others: Vec<OtherEdit> = Vec::new();
    for (batch, earlier) in earlier.iter().enumerate() {
        let written = &earlier.batch.written;
        let made = earlier.code_changes.map(placed);
        let made = match made {
            Some(None) => return Err(CannotMove::HasNoPlace(Some(batch))),
            Some(Some(made)) => Some(made),
            None => None,
        };
        let Some(own) = own_waiting.remove(earlier.batch_id) else {
            if written.is_whole_document {
                return Err(CannotMove::Meets(batch));
            }
            match made {
                Some(changes) => others.push(OtherEdit { batch, changes }),
                // The writer's text is another one now, and no edit says how.
                None if !written.is_only_layout() => {
                    return Err(CannotMove::HasNoPlace(Some(batch)));
                }
                None => {}
            }
            continue;
        };
        if written.is_whole_document {
            others.clear();
        }
        let (typed, made) = match (&own.code_changes, made) {
            (Some(typed), Some(made)) => (placed(typed).ok_or(CannotMove::IsNoEdit)?, made),
            (None, None) => continue,
            (None, Some(made)) if made.is_empty() && written.is_only_layout() => continue,
            _ => return Err(CannotMove::HasNoPlace(None)),
        };
        // Everything before it goes behind it, as it went behind everything before it.
        let mut moved = typed;
        for other in &mut others {
            let meets = CannotMove::Meets(other.batch);
            let own = behind(&moved, &other.changes, true).ok_or(meets)?;
            other.changes = behind(&other.changes, &moved, false).ok_or(meets)?.changes;
            moved = own.changes;
        }
        for change in &mut moved {
            change.is_left_alone = false;
        }
        if moved != made {
            // The server's reader made other edits of the same change.
            others.push(OtherEdit {
                batch,
                changes: taken_back(&moved),
            });
            others.push(OtherEdit {
                batch,
                changes: made,
            });
        }
    }
    if own_waiting.is_empty() {
        Ok(others)
    } else {
        // It was typed behind a batch that was refused.
        Err(CannotMove::HasNoPlace(None))
    }
}

#[cfg(feature = "dbml-import")]
/// Moves `code_changes`, placed in the text of the `base_revision` with `own_waiting` made, behind
/// the batches after it, which are `earlier` in the order they ran.
pub(super) fn move_code(
    code_changes: &[TextChange],
    own_waiting: &[OwnWaiting],
    earlier: &[EarlierCode<'_>],
) -> Result<MovedCode, CannotMove> {
    let mut moved = placed(code_changes).ok_or(CannotMove::IsNoEdit)?;
    let mut met = Vec::new();
    let mut left_alone: Vec<Span> = Vec::new();
    for other in edits_between(own_waiting, earlier)? {
        let next = behind(&moved, &other.changes, true).ok_or(CannotMove::Meets(other.batch))?;
        if next.has_met && !met.contains(&other.batch) {
            met.push(other.batch);
        }
        for span in &mut left_alone {
            *span = span_behind(*span, &other.changes);
        }
        left_alone.extend(next.left_alone);
        moved = next.changes;
    }
    finish_moving(moved, met, left_alone).ok_or(CannotMove::IsNoEdit)
}

/// The changes as they are sent, with what they leave alone. `None` when a place is too far away.
fn finish_moving(
    moved: Vec<PlacedChange>,
    met: Vec<usize>,
    mut left_alone: Vec<Span>,
) -> Option<MovedCode> {
    // From here on the places are those after the changes.
    for span in &mut left_alone {
        let from = place_behind(span.0, &moved);
        *span = (from, from + span.1 - span.0);
    }
    let mut place_moved = (0, 0);
    for change in &moved {
        let from = change.from + place_moved.0 - place_moved.1;
        if change.is_left_alone {
            left_alone.push((from, from + change.insert_length));
        }
        place_moved.0 += change.insert_length;
        place_moved.1 += change.to - change.from;
    }
    left_alone.sort_unstable();
    left_alone.dedup_by(|next, last| {
        // What stands beside each other stands together.
        let is_beside = next.0 <= last.1;
        if is_beside {
            last.1 = last.1.max(next.1);
        }
        is_beside
    });
    let as_change = |change: PlacedChange| {
        Some(TextChange {
            from: u32::try_from(change.from).ok()?,
            to: u32::try_from(change.to).ok()?,
            insert: change.insert.unwrap_or_default(),
        })
    };
    Some(MovedCode {
        changes: moved.into_iter().map(as_change).collect::<Option<_>>()?,
        met,
        left_alone,
    })
}

/// `edit` behind `earlier`, another edit of the same text, as the server moves typed code. `None` when
/// both put other text in one place.
pub(super) fn move_behind(edit: &[TextChange], earlier: &[TextChange]) -> Option<MovedCode> {
    let moved = behind(&placed(edit)?, &placed(earlier)?, true)?;
    let has_met = moved.has_met.then_some(0);
    finish_moving(
        moved.changes,
        has_met.into_iter().collect(),
        moved.left_alone,
    )
}

/// The edit `earlier` as it is behind `later`, so that both end at the text that [`move_behind`] gives.
pub(super) fn move_in_front(
    earlier: &[TextChange],
    later: &[TextChange],
) -> Option<Vec<TextChange>> {
    let (earlier, later) = (placed(earlier)?, placed(later)?);
    behind(&later, &earlier, true)?;
    let moved = behind(&earlier, &later, false)?;
    Some(finish_moving(moved.changes, Vec::new(), Vec::new())?.changes)
}

#[cfg(all(test, feature = "dbml-import"))]
mod tests {
    use super::*;
    use crate::code_mode::TextEdit;
    use crate::live::WrittenFields;
    use crate::live::simulated_network::Dice;

    fn change(from: u32, to: u32, insert: &str) -> TextChange {
        TextChange {
            from,
            to,
            insert: insert.to_string(),
        }
    }

    fn made(text: &str, changes: &[TextChange]) -> String {
        let edit = TextEdit::from_changes(text, changes).expect("the changes fit the text");
        edit.apply(text)
    }

    fn as_changes(placed: &[PlacedChange]) -> Vec<TextChange> {
        let as_change = |one: &PlacedChange| {
            let insert = one.insert.as_deref().expect("the text is known");
            change(one.from as u32, one.to as u32, insert)
        };
        placed.iter().map(as_change).collect()
    }

    /// The text when `second` is moved behind `first`; none when it cannot be, or would run into
    /// other text.
    fn both(text: &str, first: &[TextChange], second: &[TextChange]) -> Option<String> {
        let batch = EarlierBatch {
            revision: 1,
            user_id: None,
            written: WrittenFields::default(),
        };
        let earlier = [EarlierCode {
            batch_id: "first",
            batch: &batch,
            code_changes: Some(first),
        }];
        let moved = move_code(second, &[], &earlier).ok()?;
        let text = made(&made(text, first), &moved.changes);
        moved.stands_alone(&text).then_some(text)
    }

    #[test]
    fn two_inserts_at_one_place_stay_with_the_earlier_one_first() {
        let text = "é😀\n";
        let (first, second) = ([change(3, 3, "a")], [change(3, 3, "b")]);
        assert_eq!(both(text, &first, &second).as_deref(), Some("é😀ab\n"));
        assert_eq!(both(text, &second, &first).as_deref(), Some("é😀ba\n"));
        // At the edge of what the other replaced it stays on its side.
        let replaced = [change(1, 3, "xyz")];
        for (place, expected) in [(1, "éaxyz\n"), (3, "éxyza\n")] {
            let typed = [change(place, place, "a")];
            assert_eq!(both(text, &replaced, &typed).as_deref(), Some(expected));
            assert_eq!(both(text, &typed, &replaced).as_deref(), Some(expected));
        }
    }

    #[test]
    fn text_typed_where_another_deleted_stays_only_as_whole_lines() {
        let text = "one\ntwo\nthree\nfour\n";
        let deleted = [change(4, 14, "")];
        let line = [change(8, 8, "new\n")];
        for (first, second) in [(&deleted, &line), (&line, &deleted)] {
            assert_eq!(
                both(text, first, second).as_deref(),
                Some("one\nnew\nfour\n")
            );
        }
        // It would stand in front of "four".
        let word = [change(6, 6, "new")];
        assert_eq!(both(text, &deleted, &word), None);
        assert_eq!(both(text, &word, &deleted), None);
        // Two lines typed there stand together.
        let lines = [change(8, 8, "new"), change(8, 8, "er\n")];
        assert_eq!(
            both(text, &deleted, &lines).as_deref(),
            Some("one\nnewer\nfour\n")
        );
    }

    /// The text when `typed` is moved behind two batches; none when it would run into other text.
    fn behind_two(text: &str, batches: [&[TextChange]; 2], typed: &[TextChange]) -> Option<String> {
        let ran = [1, 2].map(|revision| EarlierBatch {
            revision,
            user_id: None,
            written: WrittenFields::default(),
        });
        let earlier = [0, 1].map(|place| EarlierCode {
            batch_id: ["first", "second"][place],
            batch: &ran[place],
            code_changes: Some(batches[place]),
        });
        let moved = move_code(typed, &[], &earlier).expect("it moves");
        let text = made(&made(&made(text, batches[0]), batches[1]), &moved.changes);
        moved.stands_alone(&text).then_some(text)
    }

    #[test]
    fn a_later_batch_can_take_away_an_end_of_the_text_that_was_left_alone() {
        // The code deletes the lines around the one that the first batch added.
        let typed = [change(4, 14, "")];
        let line = [change(8, 8, "new\n")];
        let lines = [change(8, 8, "new\ner\n")];
        let text = "one\ntwo\nthree\nx\n";
        // "ne" is left, which would stand in front of "x".
        let across_the_end = [change(10, 15, "")];
        assert_eq!(behind_two(text, [&line, &across_the_end], &typed), None);
        // A whole line is left.
        let second_line = [change(12, 18, "")];
        let long = "one\ntwo\nthree\nfour\n";
        assert_eq!(
            behind_two(long, [&lines, &second_line], &typed).as_deref(),
            Some("one\nnew\nfour\n")
        );
        // Across its start, and around all of it.
        let across_the_start = [change(6, 10, "")];
        assert_eq!(
            behind_two(long, [&line, &across_the_start], &typed).as_deref(),
            Some("one\nw\nfour\n")
        );
        let around = [change(6, 15, "")];
        assert_eq!(
            behind_two(long, [&line, &around], &typed).as_deref(),
            Some("one\nfour\n")
        );
    }

    #[test]
    fn what_both_replaced_is_refused_unless_they_did_the_same() {
        let text = "id int\n";
        let first = [change(3, 6, "bigint")];
        assert_eq!(both(text, &first, &[change(3, 6, "uuid")]), None);
        assert_eq!(both(text, &first, &[change(5, 7, "x")]), None);
        assert_eq!(both(text, &first, &[change(4, 4, "x")]), None);
        assert_eq!(both(text, &first, &first).as_deref(), Some("id bigint\n"));
        // Whoever replaced more than another deleted has written all that is to be there.
        let deleted = [change(4, 5, "")];
        assert_eq!(both(text, &first, &deleted).as_deref(), Some("id bigint\n"));
        assert_eq!(both(text, &deleted, &first).as_deref(), Some("id bigint\n"));
        // Two deleted a part each.
        let other = [change(0, 5, "")];
        assert_eq!(both(text, &deleted, &other).as_deref(), Some("t\n"));
    }

    #[test]
    fn changes_out_of_order_are_no_edit() {
        for changes in [
            vec![change(4, 5, ""), change(0, 1, "")],
            vec![change(0, 4, ""), change(3, 5, "")],
            vec![change(3, 1, "")],
        ] {
            let moved = move_code(&changes, &[], &[]);
            assert_eq!(moved.err(), Some(CannotMove::IsNoEdit));
        }
    }

    /// A few changes anywhere in a text of `length` units, all ASCII.
    fn random_changes(dice: &mut Dice, length: usize, word: &str) -> Vec<TextChange> {
        let mut changes = Vec::new();
        let mut from = 0;
        for number in 0..1 + dice.below(3) {
            from += dice.below(5);
            let to = from + dice.below(4);
            if to > length {
                break;
            }
            let insert = match dice.below(3) {
                0 => String::new(),
                _ => format!("{word}{number}"),
            };
            changes.push(change(from as u32, to as u32, &insert));
            from = to;
        }
        changes
    }

    #[test]
    fn both_orders_end_at_one_text_and_nothing_typed_is_lost() {
        let text = "0123456789abcdef";
        let (mut moved_count, mut refused_count) = (0, 0);
        for seed in 0..20_000 {
            let mut dice = Dice::new(seed);
            let first = random_changes(&mut dice, text.len(), "F");
            let second = random_changes(&mut dice, text.len(), "S");
            let (first, second) = (
                placed(&first).expect("an edit"),
                placed(&second).expect("an edit"),
            );
            let second_behind = behind(&second, &first, true);
            let first_behind = behind(&first, &second, false);
            let (Some(second_behind), Some(first_behind)) = (&second_behind, &first_behind) else {
                assert!(
                    second_behind.is_none() && first_behind.is_none(),
                    "seed {seed}: only one side refuses"
                );
                refused_count += 1;
                continue;
            };
            moved_count += 1;
            let after_first = made(text, &as_changes(&first));
            let after_second = made(text, &as_changes(&second));
            let ended = made(&after_first, &as_changes(&second_behind.changes));
            assert_eq!(
                ended,
                made(&after_second, &as_changes(&first_behind.changes)),
                "seed {seed}: {first:?} and {second:?}"
            );
            for typed in first.iter().chain(&second) {
                let typed = typed.insert.as_deref().expect("the text is known");
                assert!(ended.contains(typed), "seed {seed}: {typed} is in {ended}");
            }
        }
        assert!(moved_count > 5_000 && refused_count > 1_000);
    }

    #[test]
    fn code_typed_behind_ones_own_waiting_code_goes_where_that_went() {
        let text = "one\ntwo\n";
        let written = |revision| EarlierBatch {
            revision,
            user_id: None,
            written: WrittenFields::default(),
        };
        let (other_batch, own_batch) = (written(1), written(2));
        // Another typed a line on top and one in the middle, where this person typed too.
        let other = [change(0, 0, "top\n"), change(4, 4, "theirs\n")];
        let own = [change(4, 4, "mine\n")];
        let after_other = made(text, &other);
        let earlier_other = EarlierCode {
            batch_id: "other",
            batch: &other_batch,
            code_changes: Some(&other),
        };
        let own_moved = move_code(&own, &[], &[earlier_other]).expect("it moves");
        let after_both = made(&after_other, &own_moved.changes);
        assert_eq!(after_both, "top\none\ntheirs\nmine\ntwo\n");
        let waiting = |code_changes: &[TextChange]| {
            [OwnWaiting {
                batch_id: "own".to_string(),
                code_changes: Some(code_changes.to_vec()),
            }]
        };
        // Then the end of the own line.
        let next = [change(8, 8, " too")];
        let mut earlier = [earlier_other; 2];
        earlier[1] = EarlierCode {
            batch_id: "own",
            batch: &own_batch,
            code_changes: Some(&own_moved.changes),
        };
        let moved = move_code(&next, &waiting(&own), &earlier).expect("it moves behind both");
        assert_eq!(
            made(&after_both, &moved.changes),
            "top\none\ntheirs\nmine too\ntwo\n"
        );
        // The server made another edit of the own change than this person's editor.
        let server_made = [change(15, 15, "mine and more\n")];
        let after_both = made(&after_other, &server_made);
        let next = [change(12, 12, "!")];
        earlier[1].code_changes = Some(&server_made);
        let moved = move_code(&next, &waiting(&own), &earlier).expect("it moves");
        assert_eq!(
            made(&after_both, &moved.changes),
            "top\none\ntheirs\nmine and more\ntwo!\n"
        );
        // The own batch was refused, so nobody has the text that this was typed in.
        let refused = move_code(&next, &waiting(&own), &[earlier_other]);
        assert_eq!(refused.err(), Some(CannotMove::HasNoPlace(None)));
    }

    #[test]
    fn the_editors_two_halves_end_where_the_server_does() {
        let text = "0123456789abcdef";
        let mut moved_count = 0;
        for seed in 0..5_000 {
            let mut dice = Dice::new(seed);
            let earlier = random_changes(&mut dice, text.len(), "F");
            let later = random_changes(&mut dice, text.len(), "S");
            let (behind, in_front) = (
                move_behind(&later, &earlier),
                move_in_front(&earlier, &later),
            );
            let (Some(behind), Some(in_front)) = (&behind, &in_front) else {
                assert!(behind.is_none() && in_front.is_none(), "seed {seed}");
                continue;
            };
            moved_count += 1;
            assert_eq!(
                made(&made(text, &earlier), &behind.changes),
                made(&made(text, &later), in_front),
                "seed {seed}"
            );
        }
        assert!(moved_count > 1_000);
    }
}
