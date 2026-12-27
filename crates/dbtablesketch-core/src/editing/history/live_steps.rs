//! The steps of a live document whose batches wait for the server (D26, The order). When a batch of
//! somebody else comes in first, the waiting ones are taken back and run again on another document,
//! so what their steps changed is not the same any more. The waiting batches are always the last
//! things that happened to this history, so it goes back the way it came, newest first.

use super::{History, HistoryEntry, LARGEST_UNDO_DEPTH};
use crate::code_mode::{StepDirection, StepText, TextStep};
use crate::editing::Change;
use crate::model::Id;

/// Where the history has the changes of an own batch: in the entry `number`, from the change at
/// `start` on, since batches with one merge key share an entry.
#[derive(Debug, Clone, Copy)]
pub(crate) struct OwnPart {
    pub(crate) number: u64,
    start: usize,
}

/// An undo or a redo of the entry `number`, and what the entry was before it.
#[derive(Debug)]
pub(crate) struct OwnTurn {
    pub(crate) number: u64,
    pub(crate) direction: StepDirection,
    /// None when the entry is gone: its own batch was not applied.
    before: Option<EntryBefore>,
}

#[derive(Debug)]
struct EntryBefore {
    changes: Vec<Change>,
    merge_key: Option<String>,
    other_batch_count: usize,
}

fn opposite(direction: StepDirection) -> StepDirection {
    match direction {
        StepDirection::Undo => StepDirection::Redo,
        StepDirection::Redo => StepDirection::Undo,
    }
}

impl History {
    fn next_number(&mut self) -> u64 {
        self.last_number += 1;
        self.last_number
    }

    /// [`History::record`] that tells where the changes are.
    pub(crate) fn record_own(&mut self, entry: HistoryEntry) -> OwnPart {
        let change_count = entry.changes.len();
        let number = self.next_number();
        self.record(entry);
        let last = self.undo_entries.last_mut();
        let last = last.expect("the entry was recorded just now");
        if last.number == 0 {
            last.number = number;
        }
        OwnPart {
            number: last.number,
            start: last.changes.len() - change_count,
        }
    }

    /// Records the changes that a waiting batch made when it ran again: in the entry `number` when
    /// other batches of it are there, else as that entry.
    pub(crate) fn record_again(&mut self, mut entry: HistoryEntry, number: u64) -> OwnPart {
        let last = self.undo_entries.last();
        if last.is_some_and(|last| last.number == number) {
            return self.record_own(entry);
        }
        self.redo_entries.clear();
        entry.number = number;
        entry.other_batch_count = self.other_batch_count;
        self.undo_entries.push(entry);
        if self.undo_entries.len() > LARGEST_UNDO_DEPTH {
            self.undo_entries.remove(0);
        }
        OwnPart { number, start: 0 }
    }

    /// What the entry `number`, on either stack, changed in the DBML text.
    pub(crate) fn texts_of(&self, number: u64) -> Vec<StepText> {
        let mut entries = self.undo_entries.iter().chain(&self.redo_entries);
        let entry = entries.find(|entry| entry.number == number);
        entry.map_or_else(Vec::new, |entry| entry.texts.clone())
    }

    /// The edits of the DBML text of every entry.
    pub(crate) fn text_steps_mut(&mut self) -> impl Iterator<Item = &mut TextStep> {
        let entries = self.undo_entries.iter_mut().chain(&mut self.redo_entries);
        let texts = entries.flat_map(|entry| &mut entry.texts);
        texts.filter_map(|text| text.step.as_mut())
    }

    /// Takes the changes of a waiting batch out of the history.
    pub(crate) fn take_part_back(&mut self, part: OwnPart) {
        let mut entries = self.undo_entries.iter();
        let Some(position) = entries.rposition(|entry| entry.number == part.number) else {
            return;
        };
        if part.start == 0 {
            self.undo_entries.remove(position);
        } else {
            self.undo_entries[position].changes.truncate(part.start);
        }
    }

    /// [`History::turned`] for an entry whose undo or redo made `changes`; it can be taken back.
    pub(crate) fn turn_own(
        &mut self,
        mut entry: HistoryEntry,
        direction: StepDirection,
        changes: Vec<Change>,
    ) -> OwnTurn {
        if entry.number == 0 {
            entry.number = self.next_number();
        }
        let turn = OwnTurn {
            number: entry.number,
            direction,
            before: Some(EntryBefore {
                changes: std::mem::replace(&mut entry.changes, changes),
                merge_key: entry.merge_key.clone(),
                other_batch_count: entry.other_batch_count,
            }),
        };
        self.turned(entry, direction);
        turn
    }

    /// Puts the entry back on the stack it was on, as it was before the turn.
    pub(crate) fn take_turn_back(&mut self, turn: &mut OwnTurn) {
        let Some(before) = turn.before.take() else {
            return;
        };
        let Some(mut entry) = self.take_numbered(turn.number, opposite(turn.direction)) else {
            return;
        };
        entry.changes = before.changes;
        entry.merge_key = before.merge_key;
        entry.other_batch_count = before.other_batch_count;
        self.entries_to(turn.direction).push(entry);
    }

    /// Takes the entry off the stack that `direction` takes the next one from.
    pub(crate) fn take_numbered(
        &mut self,
        number: u64,
        direction: StepDirection,
    ) -> Option<HistoryEntry> {
        let entries = self.entries_to(direction);
        let position = entries.iter().rposition(|entry| entry.number == number)?;
        Some(entries.remove(position))
    }

    /// [`History::note_other`] for a batch from the server, whose person can have no account any
    /// more. Then nobody is named for these objects.
    pub(crate) fn note_received(&mut self, user_id: Option<&Id>, touched: &[Id]) {
        if let Some(user_id) = user_id {
            self.note_other(user_id, touched);
            return;
        }
        for id in touched {
            self.others.remove(id);
        }
        self.last_other = None;
        self.other_batch_count += 1;
    }
}
