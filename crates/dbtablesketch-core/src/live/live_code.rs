//! The DBML text of a live document, which follows each batch of operations (RT-06.6): the reader of
//! code mode makes the batch edits of the text, and everybody else gets those with the batch.
//!
//! What is kept here only saves reading the same text twice. It says nothing that the document does
//! not, so it can be dropped at any time ([`LiveCode::forget`]) and is made again when it is needed.

use std::collections::{HashMap, VecDeque};

use super::created_objects::name_created_objects;
use super::typed_code::{CreatedObject, TypedChange};
use crate::code_mode::{
    CodeReader, CodeReading, CodeReadingAnswer, CodeReadingRequest, CodeWriting, DiagramChange,
    KnownDocument, TextEdit, says_the_same,
};
use crate::dbml::write_dbml_as;
use crate::model::{CodeRelationships, Diagram, Id};
use crate::operations::ChangeTracker;
use crate::protocol::{CoreFailure, DbmlDiagnostic, DbmlSeverity, ErrorCode};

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

/// What typed code says.
pub(super) enum TypedReading {
    /// What it changes, without the places on the canvas, and the ids of what is new.
    Changes(Box<TypedChange>, Vec<Id>),
    /// It has these errors.
    HasErrors(Vec<DbmlDiagnostic>),
}

/// The reader of one document's text.
#[derive(Debug, Default)]
pub(super) struct LiveCode {
    reader: CodeReader,
    state: TextState,
    /// The document as the reader knows it.
    known_document: KnownDocument,
    last_reading_id: u64,
    /// Whether the last batch wrote the whole text again.
    pub(super) is_written_again: bool,
}

/// What typed code is read beside.
#[derive(Debug, Clone, Copy)]
pub(super) enum Beside<'diagram> {
    /// The document itself, which the reader may know already.
    Document(&'diagram Diagram),
    /// The document with the changes of an undo taken back.
    Another(&'diagram Diagram),
}

/// A copy reads its text itself once it needs to.
impl Clone for LiveCode {
    fn clone(&self) -> Self {
        Self::default()
    }
}

impl LiveCode {
    /// How many batches of operations the text followed without being read as a whole, since it was
    /// opened.
    #[cfg(test)]
    pub(super) fn short_way_count(&self) -> usize {
        self.reader.short_way_count
    }

    /// Whether [`LiveCode::open`] has nothing to read any more.
    pub(super) fn is_read(&self) -> bool {
        self.state != TextState::Unread
    }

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
                        self.is_written_again = written.is_written_again;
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

    /// Reads `text`, the text of the document with typed code in it, beside `known`. What is new gets the id it has in
    /// `created_objects`, and one from `make_id` when it is not there. [`LiveCode::open`] was called
    /// before; [`LiveCode::take_in`] follows once the document changed.
    pub(super) fn read_typed(
        &mut self,
        known: Beside<'_>,
        text: &str,
        created_objects: &[CreatedObject],
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<TypedReading, CoreFailure> {
        let (diagram, is_another) = match known {
            Beside::Document(diagram) => (diagram, false),
            Beside::Another(diagram) => (diagram, true),
        };
        if self.state == TextState::IsBehind {
            // Taking the code would take back what the diagram has and the text does not.
            return Err(CoreFailure::new(
                ErrorCode::Conflict,
                "The code does not say what the diagram has. It is written again with the next change of the diagram",
            ));
        }
        let sent_ids = created_objects.iter().map(|object| Some(&object.id));
        let sent_ids: Vec<Option<&Id>> = sent_ids.collect();
        let mut is_beside_diagram = is_another || self.state != TextState::Follows;
        let (mut reading, mut ids) =
            self.read_with_ids(diagram, text, is_beside_diagram, &sent_ids, make_id)?;
        let is_new = !reading.change.is_empty();
        let names = name_created_objects(&reading.change, diagram, &ids);
        // Most often both readers met the same new objects in the same order.
        let is_same_order = created_objects.is_empty()
            || (names.len() == ids.len()
                && names.len() <= created_objects.len()
                && names
                    .iter()
                    .zip(created_objects)
                    .all(|(one, sent)| one == sent));
        if is_new && !is_same_order {
            is_beside_diagram = true;
            let sent_ids = ids_by_name(&ids, &names, created_objects);
            (reading, ids) = self.read_with_ids(diagram, text, true, &sent_ids, make_id)?;
        }
        let CodeReading {
            diagnostics,
            mut change,
            name,
            description,
            created_ids: _,
        } = reading;
        let has_error = |found: &DbmlDiagnostic| found.severity == DbmlSeverity::Error;
        if diagnostics.iter().any(has_error) {
            if is_another {
                // The reader knows a document that there will not be.
                self.forget();
            } else if is_beside_diagram {
                self.reader = CodeReader::new();
            }
            let errors = diagnostics.into_iter().filter(has_error);
            return Ok(TypedReading::HasErrors(errors.collect()));
        }
        // A diagram can hold what no text says, which a reading beside it would take away.
        if is_beside_diagram && !change.is_empty() && says_the_same(diagram, &change, false) {
            change = Default::default();
            ids.clear();
            self.start_reader(diagram);
        }
        let change = TypedChange {
            schema: change,
            name: name.filter(|name| *name != diagram.name),
            description: description.filter(|text| *text != diagram.description),
            layout: Default::default(),
        };
        Ok(TypedReading::Changes(Box::new(change), ids))
    }

    /// Notes that the document has what [`LiveCode::read_typed`] read.
    pub(super) fn take_in(&mut self, diagram: &Diagram) {
        self.known_document.see(diagram);
        self.state = TextState::Follows;
        self.reader.tidy();
    }

    /// Reads `text` beside what the reader knows, or beside the diagram. The new objects get
    /// `sent_ids` in the order they are met; gives all of their ids.
    fn read_with_ids(
        &mut self,
        diagram: &Diagram,
        text: &str,
        is_beside_diagram: bool,
        sent_ids: &[Option<&Id>],
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<(CodeReading, Vec<Id>), CoreFailure> {
        if is_beside_diagram {
            self.start_reader(diagram);
        }
        let mut ids: Vec<Id> = Vec::new();
        let mut next_id = || {
            let sent = sent_ids.get(ids.len()).copied().flatten();
            let id = sent.cloned().unwrap_or_else(&mut *make_id);
            ids.push(id.clone());
            id
        };
        let request = self.next_request(diagram, None);
        match self.reader.read(request, text, None, &mut next_id)? {
            CodeReadingAnswer::Read(reading) => Ok((*reading, ids)),
            _ => Err(unexpected_answer()),
        }
    }

    /// Writes the whole text again from the diagram, without its comments.
    fn write_again(&mut self, diagram: &Diagram) -> TextEdit {
        self.forget();
        self.is_written_again = true;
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
        let writing = CodeWriting {
            changes,
            is_first_look,
            code_relationships,
        };
        let request = self.next_request(diagram, Some(writing));
        self.reader.read(request, text_of(diagram), None, make_id)
    }

    /// A request behind the last one.
    fn next_request(
        &mut self,
        diagram: &Diagram,
        writing: Option<CodeWriting>,
    ) -> CodeReadingRequest {
        let previous_reading_id = Some(self.last_reading_id);
        self.last_reading_id += 1;
        CodeReadingRequest {
            reading_id: self.last_reading_id,
            previous_reading_id,
            known_changes: Vec::new(),
            writing,
            is_formatting: false,
            finding: None,
            dialect: diagram.dialect,
            name: diagram.name.clone(),
            description: diagram.description.clone(),
        }
    }
}

/// For each of `ids`, which `names` tells of, the id that `created_objects` has for the object of
/// its name. Of several with one name the first goes first.
fn ids_by_name<'sent>(
    ids: &[Id],
    names: &[CreatedObject],
    created_objects: &'sent [CreatedObject],
) -> Vec<Option<&'sent Id>> {
    let mut sent: HashMap<(&str, &str), VecDeque<&Id>> = HashMap::new();
    for object in created_objects {
        let same_name = sent.entry((&object.kind, &object.name)).or_default();
        same_name.push_back(&object.id);
    }
    let names: HashMap<&Id, &CreatedObject> = names.iter().map(|one| (&one.id, one)).collect();
    let sent_id = |id| {
        let name = names.get(id)?;
        sent.get_mut(&(&*name.kind, &*name.name))?.pop_front()
    };
    ids.iter().map(sent_id).collect()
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
