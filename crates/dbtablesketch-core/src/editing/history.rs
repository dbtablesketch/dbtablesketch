//! The undo and redo stacks (`09-core-interface.md`, History; `history.ts` in the TypeScript
//! core). One entry per `apply` batch, or per run of batches with the same `merge_key`. An entry
//! holds changes as data. Undo takes them back and keeps what it did in their place, which is what
//! redo takes back, and so on: both are the same turn.

#[cfg(feature = "live")]
mod live_steps;

use std::collections::{HashMap, HashSet};

use super::changes::Change;
use super::revert::RevertMode;
use crate::code_mode::{StepDirection, StepText, TextStep};
use crate::model::Id;
use crate::session::HistoryStatus;

#[cfg(feature = "live")]
pub(crate) use live_steps::{OwnPart, OwnTurn};

/// One undo step as the user sees it: a batch, or batches merged by their `merge_key`.
#[derive(Debug)]
pub struct HistoryEntry {
    /// The label the Edit menu shows ("Undo Add column").
    pub label: String,
    /// Consecutive batches with the same key merge into one entry.
    pub merge_key: Option<String>,
    /// What the next turn takes back, oldest first: the step itself while it can be undone, what
    /// the undo did while it can be made again.
    pub changes: Vec<Change>,
    /// Whether the entry goes back in part when somebody else changed something of it.
    pub mode: RevertMode,
    /// The ids the entry changed, for the `changed` event of its undo and redo.
    pub touched: Vec<Id>,
    /// Whether the entry changed the schema, not only the layout.
    pub schema_changed: bool,
    /// Whether the entry is an edit of the DBML text, whose issues do not keep its answer waiting.
    pub is_code_step: bool,
    /// What the entry changed in the DBML text, oldest first.
    pub texts: Vec<StepText>,
    /// How many batches of others the document had when `changes` were made. The history sets it.
    pub other_batch_count: usize,
    /// Tells the entry from the others; 0 until the history numbers it.
    #[cfg(feature = "live")]
    pub number: u64,
}

/// The most undo steps kept; the oldest goes first.
const LARGEST_UNDO_DEPTH: usize = 500;

/// The undo and redo stacks.
#[derive(Debug, Default)]
pub struct History {
    undo_entries: Vec<HistoryEntry>,
    redo_entries: Vec<HistoryEntry>,
    /// Who else changed an object last, by its id.
    others: HashMap<Id, Id>,
    /// Who made the last batch that is no entry of these stacks.
    last_other: Option<Id>,
    /// How many of those there were.
    other_batch_count: usize,
    /// The number given to an entry last.
    #[cfg(feature = "live")]
    last_number: u64,
}

impl History {
    /// Empty stacks.
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds an applied batch; it merges into the last entry when both carry the same merge key.
    pub fn record(&mut self, mut entry: HistoryEntry) {
        self.redo_entries.clear();
        entry.other_batch_count = self.other_batch_count;
        if let Some(last) = self.undo_entries.last_mut()
            && entry.merge_key.is_some()
            && last.merge_key == entry.merge_key
        {
            // The count stays: a batch of somebody else can stand between the two.
            last.changes.extend(entry.changes);
            if entry.mode == RevertMode::Whole {
                last.mode = entry.mode;
            }
            last.texts.extend(entry.texts);
            let mut seen: HashSet<Id> = last.touched.iter().cloned().collect();
            for id in entry.touched {
                if seen.insert(id.clone()) {
                    last.touched.push(id);
                }
            }
            last.schema_changed |= entry.schema_changed;
            return;
        }
        #[cfg(feature = "live")]
        {
            entry.number = self.next_number();
        }
        self.undo_entries.push(entry);
        if self.undo_entries.len() > LARGEST_UNDO_DEPTH {
            self.undo_entries.remove(0);
        }
    }

    /// Remembers whose batch, which is no entry of these stacks, touched the objects.
    pub(crate) fn note_other(&mut self, user_id: &str, touched: &[Id]) {
        let touched = touched.iter().cloned();
        self.others
            .extend(touched.map(|id| (id, user_id.to_string())));
        self.last_other = Some(user_id.to_string());
        self.other_batch_count += 1;
    }

    /// Whether somebody else changed the document since the changes of `entry` were made. If not,
    /// it still is as they left it: the steps after them went back before.
    pub(crate) fn has_others_since(&self, entry: &HistoryEntry) -> bool {
        self.other_batch_count > entry.other_batch_count
    }

    /// Who else changed the document last.
    pub(crate) fn last_other(&self) -> Option<&Id> {
        self.last_other.as_ref()
    }

    /// Who else changed one of the objects last, the first that somebody did.
    pub(crate) fn other_of<'id>(&self, ids: impl IntoIterator<Item = &'id Id>) -> Option<&Id> {
        ids.into_iter().find_map(|id| self.others.get(id))
    }

    fn entries_to(&mut self, direction: StepDirection) -> &mut Vec<HistoryEntry> {
        match direction {
            StepDirection::Undo => &mut self.undo_entries,
            StepDirection::Redo => &mut self.redo_entries,
        }
    }

    /// Takes the entry to undo or to redo off its stack; the caller takes its changes back, puts
    /// what that did in their place and hands it to `turned`.
    pub(crate) fn take_next(&mut self, direction: StepDirection) -> Option<HistoryEntry> {
        self.entries_to(direction).pop()
    }

    /// Puts the entry that went in `direction` on the other stack.
    pub(crate) fn turned(&mut self, mut entry: HistoryEntry, direction: StepDirection) {
        // It never merges with the next batch: the user stepped through history.
        entry.merge_key = None;
        entry.other_batch_count = self.other_batch_count;
        let opposite = match direction {
            StepDirection::Undo => StepDirection::Redo,
            StepDirection::Redo => StepDirection::Undo,
        };
        self.entries_to(opposite).push(entry);
    }

    /// The last applied batch changes the DBML text too; its edit comes later under `number`.
    pub(crate) fn add_text(&mut self, number: u64) {
        if let Some(last) = self.undo_entries.last_mut() {
            last.texts.push(StepText { number, step: None });
        }
    }

    /// Gives the change `number` its edit of the DBML text, wherever its entry is by now.
    pub(crate) fn set_text(&mut self, number: u64, step: &TextStep) {
        let entries = self.undo_entries.iter_mut().chain(&mut self.redo_entries);
        let mut texts = entries.rev().flat_map(|entry| &mut entry.texts);
        if let Some(text) = texts.find(|text| text.number == number) {
            text.step = Some(step.clone());
        }
    }

    /// Forgets every step, as a new session does.
    pub fn clear(&mut self) {
        self.undo_entries.clear();
        self.redo_entries.clear();
        self.others.clear();
        self.last_other = None;
        self.other_batch_count = 0;
    }

    /// What undo and redo would do now, for the `history` event.
    pub fn status(&self) -> HistoryStatus {
        let next_undo = self.undo_entries.last();
        let next_redo = self.redo_entries.last();
        HistoryStatus {
            can_undo: next_undo.is_some(),
            can_redo: next_redo.is_some(),
            undo_label: next_undo.map(|entry| entry.label.clone()),
            redo_label: next_redo.map(|entry| entry.label.clone()),
            #[cfg(feature = "live")]
            undo_step: next_undo.map(|entry| entry.number),
            #[cfg(feature = "live")]
            redo_step: next_redo.map(|entry| entry.number),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::editing::changes::{DiagramChange, DiagramValue};

    fn entry(label: &str, merge_key: Option<&str>, touched: &[&str]) -> HistoryEntry {
        HistoryEntry {
            label: label.to_string(),
            merge_key: merge_key.map(str::to_string),
            changes: vec![name_change()],
            mode: RevertMode::Fields,
            touched: touched.iter().map(|id| id.to_string()).collect(),
            schema_changed: false,
            is_code_step: false,
            texts: Vec::new(),
            other_batch_count: 0,
            #[cfg(feature = "live")]
            number: 0,
        }
    }

    fn name_change() -> Change {
        Change::Diagram(DiagramChange {
            before: DiagramValue::Name("Shop".to_string()),
            after: DiagramValue::Name("Blog".to_string()),
        })
    }

    #[test]
    fn batches_with_the_same_merge_key_merge_and_keep_touched_ids_once() {
        let mut history = History::new();
        history.record(entry("Nudge", Some("nudge"), &["t-1"]));
        history.record(entry("Nudge again", Some("nudge"), &["t-1", "t-2"]));
        let merged = history.take_next(StepDirection::Undo).expect("one entry");
        assert_eq!(merged.label, "Nudge");
        assert_eq!(merged.changes.len(), 2);
        assert_eq!(merged.touched, ["t-1", "t-2"]);
        assert!(history.take_next(StepDirection::Undo).is_none());
    }

    #[test]
    fn batches_without_a_merge_key_never_merge() {
        let mut history = History::new();
        history.record(entry("First", None, &[]));
        history.record(entry("Second", None, &[]));
        assert_eq!(history.status().undo_label.as_deref(), Some("Second"));
        history.take_next(StepDirection::Undo);
        assert_eq!(history.status().undo_label.as_deref(), Some("First"));
    }

    #[test]
    fn a_redone_entry_does_not_merge_with_the_next_batch() {
        let mut history = History::new();
        history.record(entry("Nudge", Some("nudge"), &[]));
        for direction in [StepDirection::Undo, StepDirection::Redo] {
            let entry = history.take_next(direction).expect("an entry");
            history.turned(entry, direction);
        }
        history.record(entry("Nudge", Some("nudge"), &[]));
        history.take_next(StepDirection::Undo);
        assert!(history.status().can_undo, "the redone entry stayed apart");
    }

    #[test]
    fn an_entry_knows_whether_somebody_else_came_after_it() {
        let mut history = History::new();
        history.note_other("omar", &["t-1".to_string()]);
        history.record(entry("Nudge", Some("nudge"), &["t-1"]));
        let first = history.take_next(StepDirection::Undo).expect("an entry");
        assert!(!history.has_others_since(&first), "Omar came before it");
        history.turned(first, StepDirection::Undo);
        history.note_other("sara", &[]);
        let undone = history.take_next(StepDirection::Redo).expect("an entry");
        assert!(history.has_others_since(&undone));
        assert_eq!(history.last_other().map(String::as_str), Some("sara"));

        history.record(entry("Move", Some("move"), &[]));
        history.note_other("omar", &[]);
        history.record(entry("Move", Some("move"), &[]));
        let merged = history.take_next(StepDirection::Undo).expect("an entry");
        assert!(history.has_others_since(&merged), "he came in between");
    }

    #[cfg(feature = "live")]
    #[test]
    fn a_step_keeps_its_number_and_no_later_one_gets_it() {
        let mut history = History::new();
        let steps = |history: &History| {
            let status = history.status();
            (status.undo_step, status.redo_step)
        };
        // Both have the same label, as two suggestions of the assistant do.
        history.record(entry("Apply", None, &[]));
        history.record(entry("Apply", None, &[]));
        assert_eq!(steps(&history), (Some(2), None));
        let undone = history.take_next(StepDirection::Undo).expect("an entry");
        history.turned(undone, StepDirection::Undo);
        assert_eq!(steps(&history), (Some(1), Some(2)));
        let redone = history.take_next(StepDirection::Redo).expect("an entry");
        history.turned(redone, StepDirection::Redo);
        assert_eq!(steps(&history), (Some(2), None));

        history.take_next(StepDirection::Undo);
        history.record(entry("Nudge", Some("nudge"), &[]));
        history.record(entry("Nudge", Some("nudge"), &[]));
        assert_eq!(steps(&history), (Some(3), None), "one step, never used");
        // Another document does not begin at 1 again.
        history.clear();
        assert_eq!(steps(&history), (None, None));
        history.record(entry("First", None, &[]));
        assert_eq!(steps(&history), (Some(4), None));
    }

    #[test]
    fn keeps_at_most_the_largest_undo_depth() {
        let mut history = History::new();
        for step in 0..=LARGEST_UNDO_DEPTH {
            history.record(entry(&format!("Step {step}"), None, &[]));
        }
        let mut count = 0;
        let mut oldest = String::new();
        while let Some(entry) = history.take_next(StepDirection::Undo) {
            count += 1;
            oldest = entry.label;
        }
        assert_eq!(count, LARGEST_UNDO_DEPTH);
        assert_eq!(oldest, "Step 1");
    }
}
