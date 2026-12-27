//! The text of a live document (D26, Code): what others and the server change in it comes between
//! the undo steps, as a comment typed without a step does, so the steps still find their place.

use super::{CodeSession, StepDirection, StepText, TextStep};
use crate::code_mode::DiagramChange;
use crate::code_mode::TextEdit;
use crate::code_mode::text_sync::PendingText;
use crate::editing::History;
use crate::model::{Diagram, Id};

/// An edit of a step and what was edited beside it since, both of the text `before`.
#[derive(Debug)]
pub(crate) struct TurnedStep {
    /// The text that both belong to.
    pub(crate) before: String,
    /// What takes the step back, or makes it again.
    pub(crate) edit: TextEdit,
    /// What others and the canvas changed since.
    pub(crate) since: TextEdit,
}

impl TextStep {
    /// Takes in the step before this one, which is no step any more: its edit now is one that was
    /// made between two steps.
    fn take_in(&mut self, gone: &Self) {
        self.edit_before = gone.edit_before.then(&gone.edit).then(&self.edit_before);
        self.text_before = gone.text_before;
    }
}

impl CodeSession {
    /// The session of a document that becomes a live one. Requests of the one before are cancelled.
    pub(crate) fn next_live_session(&mut self) -> Self {
        // Steps made before name texts by numbers that must not come again.
        let text = self.last_text + 1;
        Self {
            is_live: true,
            base_text: text,
            last_text: text,
            ..self.next_session()
        }
    }

    /// The typed code that no batch has yet.
    pub(crate) fn unsent_code(&self) -> TextEdit {
        self.unread_edit()
    }

    /// Puts the typed code that no batch has where it belongs now.
    pub(crate) fn set_unsent_code(&mut self, edit: TextEdit) {
        if self.started_reading.is_some() {
            // It counts the edits there were.
            self.abandon_reading();
        }
        self.later_edits = if edit.is_empty() {
            Vec::new()
        } else {
            vec![edit]
        };
    }

    /// The first `edit_count` edits that no batch has, as one.
    pub(crate) fn first_unsent(&self, edit_count: usize) -> TextEdit {
        let edits = self.later_edits.iter().take(edit_count);
        edits.fold(TextEdit::default(), |all, edit| all.then(edit))
    }

    /// Makes an undo step of the first `edit_count` edits.
    pub(crate) fn take_code_step(&mut self, edit_count: usize) -> StepText {
        let step = self.take_step(edit_count);
        StepText {
            number: self.next_step_number(),
            step: Some(step),
        }
    }

    /// Takes the first `edit_count` edits as ones that are no step.
    pub(crate) fn take_code_without_step(&mut self, edit_count: usize) {
        self.settle_edits(edit_count);
    }

    /// Notes an edit of the text, without the code that no batch has, that is no step.
    pub(crate) fn note_edit_beside_steps(&mut self, edit: &TextEdit) {
        if !edit.is_empty() {
            self.settled_edit = self.settled_edit.then(edit);
        }
    }

    /// The edit that turns `step`, and what came since; `None` when the text is not the one after
    /// it. `text` is the text of now without the code that no batch has.
    pub(crate) fn find_turned_step(
        &self,
        step: &TextStep,
        direction: StepDirection,
        text: &str,
    ) -> Option<TurnedStep> {
        let base = self.settled_edit.taken_back().apply(text);
        let is_undo = direction == StepDirection::Undo;
        let awaited_text = if is_undo {
            step.text_after
        } else {
            step.text_before
        };
        if self.base_text != awaited_text {
            return None;
        }
        Some(if is_undo {
            TurnedStep {
                before: base,
                edit: step.edit.taken_back(),
                since: self.settled_edit.clone(),
            }
        } else {
            TurnedStep {
                before: step.edit_before.apply(&base),
                edit: step.edit.clone(),
                since: step.edit_before.taken_back().then(&self.settled_edit),
            }
        })
    }

    /// Notes that the last edit beside the steps turned `step`.
    pub(crate) fn note_turned_step(&mut self, step: &TextStep, direction: StepDirection) {
        let settled = std::mem::take(&mut self.settled_edit);
        (self.base_text, self.settled_edit) = match direction {
            StepDirection::Undo => (
                step.text_before,
                step.edit_before.then(&step.edit).then(&settled),
            ),
            StepDirection::Redo => (
                step.text_after,
                (step.edit.taken_back())
                    .then(&step.edit_before.taken_back())
                    .then(&settled),
            ),
        };
    }

    /// Notes that `step` is in no history any more, while the text stays as it is.
    pub(crate) fn forget_code_step(&mut self, step: &TextStep, history: &mut History) {
        if self.base_text == step.text_after {
            self.settled_edit = step.edit_before.then(&step.edit).then(&self.settled_edit);
            self.base_text = step.text_before;
            return;
        }
        let mut steps = history.text_steps_mut();
        if let Some(next) = steps.find(|next| next.text_before == step.text_after) {
            next.take_in(step);
        }
    }

    /// Another text took the place of the whole one, so no step finds its place in it.
    pub(crate) fn forget_code_steps(&mut self) {
        self.start_from_new_text();
        self.settled_edit = TextEdit::default();
    }

    /// Notes a change of the document that its text has too, or gets from the server.
    pub(crate) fn note_live_change(
        &mut self,
        diagram: &Diagram,
        touched: &[Id],
        is_schema_changed: bool,
    ) {
        self.is_paused = false;
        if self.started_reading.is_some() {
            self.abandon_reading();
        }
        if !self.knows_document() || touched.is_empty() {
            return;
        }
        let change = self.change_since_known(diagram, touched, is_schema_changed);
        if let (Some(change), Some(_)) = (change, self.known_reading) {
            self.known_changes.push(change);
        }
    }

    /// Drops the changes that the reader was to make edits of: the server does.
    pub(crate) fn drop_pending_changes(&mut self) {
        if self.pending.is_empty() {
            return;
        }
        self.pending.clear();
        self.new_steps.clear();
        self.base_schema = None;
        self.abandon_reading();
    }

    /// Lets the reader make the text say what the diagram has, by comparing the two: nobody else
    /// tells how the text follows while there is no connection.
    pub(crate) fn compare_with_document(&mut self) {
        self.drop_pending_changes();
        self.abandon_reading();
        self.is_checked = true;
        self.is_paused = false;
        self.pending = vec![PendingText::Write {
            change: DiagramChange::default(),
            number: None,
        }];
    }

    /// Whether the text of now was read.
    pub(crate) fn is_read(&self) -> bool {
        self.diagnostics.is_some()
    }

    /// Lets the text be read once more, since the typed code in it can be sent now or cannot any more.
    pub(crate) fn read_again(&mut self) {
        if !self.later_edits.is_empty() {
            self.diagnostics = None;
            self.is_paused = false;
        }
    }

    /// Whether the reader has changes left to make edits of.
    pub(crate) fn has_pending_changes(&self) -> bool {
        !self.pending.is_empty()
    }

    /// Notes that the document has what the last reading found.
    pub(crate) fn note_read_document(&mut self, diagram: &Diagram) {
        self.remember_document(diagram);
    }
}
