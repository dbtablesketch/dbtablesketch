//! Whether a text that is not the open document's has errors: the one that a merge would take over
//! (PG-19.8). Asking changes neither the open text nor what the reader knows of it.

use super::CodeSession;
use crate::code_mode::{CodeReadingAnswer, CodeReadingRequest, OutsideCodeReading};
use crate::model::Dialect;
use crate::protocol::CoreFailure;

/// The last text that somebody asked about.
#[derive(Debug)]
pub(super) struct OtherText {
    text: String,
    dialect: Dialect,
    /// The reading that was given out for it.
    reading_id: Option<u64>,
    /// `None` until it was read.
    has_errors: Option<bool>,
}

impl CodeSession {
    /// Whether `text` has errors. `None` while it is read: the request being handled then waits, and is
    /// handled again after it. A text that nobody can read counts as one without errors, since a merge
    /// waits for no reader that does not load.
    pub(crate) fn has_errors_in_other(&mut self, text: &str, dialect: Dialect) -> Option<bool> {
        if self.is_waiting_over {
            return Some(false);
        }
        let asked = self.other_text.take();
        let asked = asked.filter(|asked| asked.text == text && asked.dialect == dialect);
        let asked = asked.unwrap_or_else(|| OtherText {
            text: text.to_owned(),
            dialect,
            reading_id: None,
            has_errors: None,
        });
        let has_errors = asked.has_errors;
        self.other_text = Some(asked);
        self.is_request_held = has_errors.is_none();
        has_errors
    }

    /// Whether a request waits to know about another text.
    pub(super) fn waits_for_other_text(&self) -> bool {
        let asked = self.other_text.as_ref();
        asked.is_some_and(|asked| asked.has_errors.is_none())
    }

    /// Whether another text has to be read and was not given out yet.
    pub(super) fn needs_other_reading(&self) -> bool {
        let is_given_out = |asked: &OtherText| asked.reading_id.is_some();
        self.waits_for_other_text() && !self.other_text.as_ref().is_some_and(is_given_out)
    }

    /// The reading of the other text, given out once. Laying a text out tells whether it has errors, and
    /// the reader keeps what it read of the open one.
    pub(in crate::code_mode) fn next_other_reading(&mut self) -> Option<OutsideCodeReading> {
        if !self.needs_other_reading() {
            return None;
        }
        let reading_id = self.next_reading_id();
        let asked = self.other_text.as_mut()?;
        asked.reading_id = Some(reading_id);
        Some(OutsideCodeReading {
            request: CodeReadingRequest::to_format(reading_id, asked.dialect),
            text: asked.text.clone(),
            schema_json: None,
        })
    }

    /// Takes the answer about the other text; false for the answer of any other reading.
    pub(super) fn receive_other_answer(
        &mut self,
        reading_id: u64,
        answer: &Result<CodeReadingAnswer, CoreFailure>,
    ) -> bool {
        let Some(asked) = &mut self.other_text else {
            return false;
        };
        if asked.reading_id != Some(reading_id) || asked.has_errors.is_some() {
            return false;
        }
        asked.has_errors = Some(matches!(answer, Ok(CodeReadingAnswer::HasErrors)));
        true
    }
}
