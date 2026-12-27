//! The DBML text of a live document, which follows each batch of operations (RT-06.6): the reader of
//! code mode makes the batch edits of the text, and everybody else gets those with the batch.
//!
//! What is kept here only saves reading the same text twice. It says nothing that the document does
//! not, so it can be dropped at any time ([`LiveCode::forget`]) and is made again when it is needed.

use crate::code_mode::{
    CodeReader, CodeReadingAnswer, CodeReadingRequest, CodeWriting, DiagramChange, KnownDocument,
    TextEdit,
};
use crate::dbml::write_dbml_as;
use crate::model::{CodeRelationships, Diagram, Id};
use crate::operations::ChangeTracker;
use crate::protocol::{CoreFailure, ErrorCode};

/// What is known of the text beside its diagram.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
enum TextState {
    /// It was not read yet.
    #[default]
    Unread,
    /// It says what the diagram has, or as much of it as a text can.
    Follows,
    /// It says something else, so the next batch writes it again (CM-03.7).
    IsBehind,
    /// It has a mistake that somebody typed, and stays until code without one comes (D4 of the
    /// live-code plan).
    HasErrors,
}

/// The reader of one document's text.
#[derive(Debug, Default)]
pub(super) struct LiveCode {
    reader: CodeReader,
    state: TextState,
    /// The document as the reader knows it.
    known_document: KnownDocument,
    last_reading_id: u64,
}

/// A copy reads its text itself once it needs to.
impl Clone for LiveCode {
    fn clone(&self) -> Self {
        Self::default()
    }
}

impl LiveCode {
    /// Forgets what was read: the document or its text changed in another way than by
    /// [`LiveCode::follow`], or not after all.
    pub(super) fn forget(&mut self) {
        *self = Self::default();
    }

    /// Reads the text and compares it with the document, unless that is done. A document without a
    /// text has nothing to read.
    pub(super) fn open(
        &mut self,
        diagram: &Diagram,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<(), CoreFailure> {
        if self.state != TextState::Unread || diagram.dbml_text.is_none() {
            return Ok(());
        }
        self.known_document.see(diagram);
        self.start_reader(diagram);
        self.state = match self.write(diagram, Vec::new(), true, make_id)? {
            CodeReadingAnswer::Written(_) => TextState::Follows,
            answer => {
                // Some diagrams are more than any text without a mistake says, such as one with two
                // tables of one name. The text they have after a batch is one that following the
                // diagram leaves as it is.
                self.start_reader(diagram);
                let nothing = vec![DiagramChange::default()];
                let followed = self.write(diagram, nothing, false, make_id)?;
                let is_as_followed = matches!(
                    &followed,
                    CodeReadingAnswer::Written(written)
                        if written.edits.iter().all(TextEdit::is_empty)
                );
                match answer {
                    _ if is_as_followed => TextState::Follows,
                    CodeReadingAnswer::DoesNotMatch => TextState::IsBehind,
                    _ => TextState::HasErrors,
                }
            }
        };
        if self.state != TextState::Follows {
            self.reader = CodeReader::new();
        }
        Ok(())
    }

    /// The edit that makes the text follow a batch, which `change` tells of. `diagram` is the
    /// document after it, still with the text before it, and [`LiveCode::open`] was called before
    /// the batch.
    pub(super) fn follow(
        &mut self,
        diagram: &Diagram,
        change: &ChangeTracker,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<TextEdit, CoreFailure> {
        let code_relationships = self.known_document.code_relationships();
        match self.state {
            TextState::Unread => Err(unexpected_answer()),
            TextState::HasErrors => Ok(TextEdit::default()),
            TextState::IsBehind => Ok(self.write_again(diagram)),
            TextState::Follows => {
                let change = self.known_document.change_since(
                    diagram,
                    change.touched(),
                    change.is_schema_changed(),
                );
                let Some(change) = change else {
                    return Ok(TextEdit::default());
                };
                let changes = vec![change];
                match self.write_with(diagram, changes, false, code_relationships, make_id)? {
                    CodeReadingAnswer::Written(written) => {
                        let mut edits = written.edits.into_iter();
                        edits.next().ok_or_else(unexpected_answer)
                    }
                    // The text says something in a way that nothing in it can be changed alone.
                    CodeReadingAnswer::CannotWrite => Ok(self.write_again(diagram)),
                    _ => Err(unexpected_answer()),
                }
            }
        }
    }

    /// The edit that brings the text of a document that took the place of the one before in line
    /// with it.
    pub(super) fn follow_new_document(
        &mut self,
        diagram: &Diagram,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<TextEdit, CoreFailure> {
        self.forget();
        self.open(diagram, make_id)?;
        if self.state == TextState::IsBehind {
            return Ok(self.write_again(diagram));
        }
        Ok(TextEdit::default())
    }

    /// Writes the whole text again from the diagram, without its comments.
    fn write_again(&mut self, diagram: &Diagram) -> TextEdit {
        self.forget();
        let code_relationships = diagram.settings.code_relationships;
        let written = write_dbml_as(&diagram.schema, code_relationships);
        TextEdit::between(text_of(diagram), &written)
    }

    /// Gives the reader the document as what the text says.
    fn start_reader(&mut self, diagram: &Diagram) {
        self.last_reading_id += 1;
        self.reader.know_diagram(self.last_reading_id, diagram);
    }

    fn write(
        &mut self,
        diagram: &Diagram,
        changes: Vec<DiagramChange>,
        is_first_look: bool,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<CodeReadingAnswer, CoreFailure> {
        let code_relationships = diagram.settings.code_relationships;
        self.write_with(diagram, changes, is_first_look, code_relationships, make_id)
    }

    /// Lets the reader make `changes` edits of the text, whose new relationships go where
    /// `code_relationships` says.
    fn write_with(
        &mut self,
        diagram: &Diagram,
        changes: Vec<DiagramChange>,
        is_first_look: bool,
        code_relationships: CodeRelationships,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<CodeReadingAnswer, CoreFailure> {
        let previous_reading_id = Some(self.last_reading_id);
        self.last_reading_id += 1;
        let request = CodeReadingRequest {
            reading_id: self.last_reading_id,
            previous_reading_id,
            known_changes: Vec::new(),
            writing: Some(CodeWriting {
                changes,
                is_first_look,
                code_relationships,
            }),
            is_formatting: false,
            finding: None,
            dialect: diagram.dialect,
            name: diagram.name.clone(),
            description: diagram.description.clone(),
        };
        self.reader.read(request, text_of(diagram), None, make_id)
    }
}

fn text_of(diagram: &Diagram) -> &str {
    diagram.dbml_text.as_deref().unwrap_or_default()
}

fn unexpected_answer() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::Internal,
        "The code could not follow the change of the diagram",
    )
}
