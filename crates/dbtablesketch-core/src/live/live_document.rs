//! The document that everybody edits, as the server has it: batches run on it one after the other.

use std::borrow::Cow;
use std::collections::HashSet;

use serde_json::{Map, Value, json};

#[cfg(feature = "dbml-import")]
use super::live_code::{Beside, LiveCode, TypedReading};
#[cfg(feature = "dbml-import")]
use super::moved_code::{MovedCode, move_code};
#[cfg(feature = "dbml-import")]
use super::typed_code::TypedBatch;
use super::typed_code::{CodeBatch, CodeConflict, TypedChange};
use super::written_fields::WrittenFields;
use crate::code_mode::{TextEdit, shown_text};
use crate::document_lookup::ids_in_table;
#[cfg(feature = "dbml-import")]
use crate::document_lookup::{collect_object_ids, require_unused_ids};
use crate::editing::{
    AfterOperation, BatchResult, Change, growth_of, is_lock, json_bytes, require_operations,
    require_runnable, require_unlocked, run_live_operations, undo_all,
};
use crate::file_format::write_compact_json;
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode, TextChange};

/// A batch to run.
#[derive(Debug, Clone, Copy)]
pub struct LiveBatch<'batch> {
    /// The operations, a list as `apply` takes it.
    pub operations: &'batch Value,
    /// The ids the batch made where it ran first, in order.
    pub created_ids: &'batch [Id],
    /// The time of the change, which becomes `meta.updated_at` in every copy.
    pub updated_at: &'batch str,
    /// How the DBML text changed where the batch ran first, placed in the text that the operations
    /// leave (they change it only with the whole document). `None` where it runs first.
    pub code_changes: Option<&'batch [TextChange]>,
}

/// What a batch that ran did. Its ids and its time go to every other copy.
#[derive(Debug, Clone, PartialEq)]
pub struct RunBatch {
    /// The document's revision after the batch.
    pub revision: u64,
    /// The ids the batch really used, in order.
    pub created_ids: Vec<Id>,
    /// The new `meta.updated_at`.
    pub updated_at: String,
    /// What the batch wrote.
    pub written: WrittenFields,
    /// How the DBML text followed, as [`LiveBatch::code_changes`]; empty when it says the same as
    /// before, and `None` when the document has no text.
    pub code_changes: Option<Vec<TextChange>>,
    /// What typed code changed beside the text; `None` for a batch of operations.
    pub schema_change: Option<TypedChange>,
    /// Whether the whole text was written again from the diagram, so its comments are gone (CM-03.7).
    /// Only the document that let the text follow knows; everybody else is told.
    pub is_code_written_again: bool,
    /// For the first code of a document without a text, the text that `code_changes` are placed in.
    /// Kept with the batch ([`CodeBatch::first_text`]).
    pub first_text: Option<String>,
}

/// Why a batch changed nothing.
#[derive(Debug, Clone, PartialEq)]
pub enum BatchFailure {
    /// One of its operations cannot run.
    Core(CoreFailure),
    /// It would make the document longer than it may be.
    DocumentTooLarge,
    /// Its code does not fit the text of now.
    CodeConflict(Box<CodeConflict>),
}

impl From<CoreFailure> for BatchFailure {
    fn from(failure: CoreFailure) -> Self {
        Self::Core(failure)
    }
}

/// How long the document is as [`LiveDocument::to_json`] writes it.
#[derive(Debug, Clone, Copy)]
struct DocumentSize {
    /// Its bytes, or a few more: each batch adds what its changes tell ([`growth_of`]).
    bytes: i64,
    /// Whether nothing was added since the document was written to count them.
    is_exact: bool,
}

impl DocumentSize {
    fn measure(diagram: &Diagram) -> Self {
        Self {
            bytes: json_bytes(diagram),
            is_exact: true,
        }
    }
}

/// How much longer a batch makes the document, and how much it may.
struct Growth {
    bytes: i64,
    /// `None` when nobody asks, so nothing is counted.
    most_bytes: Option<i64>,
    is_too_large: bool,
}

impl Growth {
    fn unlimited() -> Self {
        Self {
            bytes: 0,
            most_bytes: None,
            is_too_large: false,
        }
    }

    /// Adds what `count` gives, and fails once that is too much.
    fn add(&mut self, count: impl FnOnce() -> i64) -> Result<(), CoreFailure> {
        let Some(most_bytes) = self.most_bytes else {
            return Ok(());
        };
        self.bytes = self.bytes.saturating_add(count());
        self.is_too_large = self.bytes > most_bytes;
        if self.is_too_large {
            return Err(CoreFailure::new(
                ErrorCode::Unsupported,
                "The document would be too large",
            ));
        }
        Ok(())
    }
}

/// A diagram with the number of batches it has had.
#[derive(Debug, Clone)]
pub struct LiveDocument {
    diagram: Diagram,
    revision: u64,
    /// Known once a batch ran within a limit ([`LiveDocument::run_within`]).
    size: Option<DocumentSize>,
    /// Lets the text follow ([`LiveDocument::follow_code`]).
    #[cfg(feature = "dbml-import")]
    code: Option<LiveCode>,
}

impl LiveDocument {
    /// The diagram as it was at `revision`.
    pub fn new(diagram: Diagram, revision: u64) -> Self {
        Self {
            diagram,
            revision,
            size: None,
            #[cfg(feature = "dbml-import")]
            code: None,
        }
    }

    /// Lets the DBML text follow each batch from here on: the server does this, everybody else gets
    /// the edits with the batch. Reads the text, which takes long on a large one and which the first
    /// batch would otherwise wait for. A document without a text goes on as before.
    #[cfg(feature = "dbml-import")]
    pub fn follow_code(&mut self, make_id: &mut dyn FnMut() -> Id) -> Result<(), CoreFailure> {
        let code = self.code.get_or_insert_default();
        code.open(&self.diagram, make_id)
    }

    /// [`LiveDocument::follow_code`], but the text is read only once a batch needs it.
    #[cfg(feature = "dbml-import")]
    pub fn follow_code_when_needed(&mut self) {
        self.code.get_or_insert_default();
    }

    /// Whether the text was read since it changed in another way than by following, so that the next
    /// batch of operations need not read it as a whole first.
    #[cfg(feature = "dbml-import")]
    pub fn is_code_read(&self) -> bool {
        self.code.as_ref().is_some_and(LiveCode::is_read)
    }

    /// The diagram as it is now.
    pub fn diagram(&self) -> &Diagram {
        &self.diagram
    }

    /// The revision of the last batch.
    pub fn revision(&self) -> u64 {
        self.revision
    }

    /// Counts how long the document is, unless that is known. Whoever opens it does this before the
    /// first batch, which would otherwise wait for it in [`LiveDocument::run_within`].
    pub fn measure(&mut self) {
        let diagram = &self.diagram;
        self.size
            .get_or_insert_with(|| DocumentSize::measure(diagram));
    }

    /// The document as it is stored and compared: compact JSON.
    pub fn to_json(&self) -> String {
        write_compact_json(&self.diagram)
    }

    /// Runs the batch all or nothing. `make_id` is asked for ids once those of the batch are used up.
    /// After a failure the document is byte for byte what it was.
    ///
    /// On a document with a DBML text the batch needs its `code_changes`, or a text that follows
    /// ([`LiveDocument::follow_code`]), else it is `unsupported`, so that the text never stands
    /// beside a schema it does not describe. Another document in place of this one brings its own.
    pub fn run(
        &mut self,
        batch: LiveBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<RunBatch, CoreFailure> {
        self.require_unlocked_for(batch)?;
        // A batch without a limit is not measured.
        self.size = None;
        self.run_checked(batch, make_id, &mut Growth::unlimited())
    }

    /// [`LiveDocument::run`], but a batch after which the document would be longer than `most_bytes`
    /// fails. One that makes it no longer than it is runs in any case, so that somebody can make a
    /// document smaller that is too long already.
    ///
    /// The size is added up from the changes. The document is written to count it only before the
    /// first batch when nobody did ([`LiveDocument::measure`]), and when a batch seems to be too much.
    pub fn run_within(
        &mut self,
        batch: LiveBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
        most_bytes: usize,
    ) -> Result<RunBatch, BatchFailure> {
        self.require_unlocked_for(batch)?;
        self.grow_within(batch.updated_at, most_bytes, |document, growth| {
            Ok(document.run_checked(batch, make_id, growth)?)
        })
    }

    /// Refuses a batch that a locked diagram does not take (DM-12.6), before anything is made ready.
    fn require_unlocked_for(&self, batch: LiveBatch<'_>) -> Result<(), CoreFailure> {
        let operations = require_operations(Some(batch.operations), "batch")?;
        require_runnable(&self.diagram, operations)
    }

    /// Runs a batch that counts what it adds, again when the size was not known well enough.
    fn grow_within(
        &mut self,
        updated_at: &str,
        most_bytes: usize,
        mut run: impl FnMut(&mut Self, &mut Growth) -> Result<RunBatch, BatchFailure>,
    ) -> Result<RunBatch, BatchFailure> {
        let most_bytes = i64::try_from(most_bytes).unwrap_or(i64::MAX);
        loop {
            let diagram = &self.diagram;
            let size = *self
                .size
                .get_or_insert_with(|| DocumentSize::measure(diagram));
            let mut growth = Growth {
                bytes: json_bytes(updated_at) - json_bytes(&diagram.meta.updated_at),
                most_bytes: Some((most_bytes - size.bytes).max(0)),
                is_too_large: false,
            };
            match run(self, &mut growth) {
                Ok(run) => {
                    self.size = Some(DocumentSize {
                        bytes: size.bytes + growth.bytes,
                        is_exact: false,
                    });
                    return Ok(run);
                }
                Err(_) if growth.is_too_large && !size.is_exact => self.size = None,
                Err(_) if growth.is_too_large => return Err(BatchFailure::DocumentTooLarge),
                Err(failure) => return Err(failure),
            }
        }
    }

    /// Puts typed code into the text and makes it a change of the schema, or changes nothing: the
    /// code is moved behind the batches after its `base_revision` and read. Code that does not fit
    /// any more, or has errors, is a [`BatchFailure::CodeConflict`]. The size counts as in
    /// [`LiveDocument::run_within`], and the text has to follow ([`LiveDocument::follow_code`]).
    ///
    /// The first code of a document without a text is placed in the one that an editor shows for it.
    #[cfg(feature = "dbml-import")]
    pub fn run_typed(
        &mut self,
        batch: TypedBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
        most_bytes: usize,
    ) -> Result<RunBatch, BatchFailure> {
        require_unlocked(&self.diagram)?;
        self.grow_within(batch.updated_at, most_bytes, |document, growth| {
            document.run_typed_checked(batch, make_id, growth)
        })
    }

    #[cfg(feature = "dbml-import")]
    fn run_typed_checked(
        &mut self,
        batch: TypedBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
        growth: &mut Growth,
    ) -> Result<RunBatch, BatchFailure> {
        let conflict = |conflict| BatchFailure::CodeConflict(Box::new(conflict));
        let moved =
            move_code(batch.code_changes, batch.own_waiting, batch.earlier).map_err(|cannot| {
                CodeConflict::of_moving(cannot, batch.earlier)
                    .map_or_else(|| changes_do_not_fit().into(), conflict)
            })?;
        if !batch.created_objects.is_empty() {
            // One that the document has would take the place of that object.
            let ids = batch.created_objects.iter().map(|object| &*object.id);
            require_unused_ids(&self.diagram, ids)?;
        }
        let mut code = self.code.take().ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::Unsupported,
                "Nothing here can read the DBML code",
            )
        })?;
        let reading = self.read_typed_checked(&mut code, batch, &moved, make_id);
        self.code = Some(code);
        let (text, mut schema_change, created_ids) = reading?;
        let is_first_code = self.diagram.dbml_text.is_none();
        let first_text = is_first_code.then(|| shown_text(&self.diagram));
        let changes = if schema_change.layout.is_empty() {
            schema_change.record_with_places(&mut self.diagram)
        } else {
            // An undo brings its places.
            schema_change.record(&mut self.diagram)
        };
        let batch = CodeBatch {
            schema_change: &schema_change,
            code_changes: &moved.changes,
            created_ids: &created_ids,
            updated_at: batch.updated_at,
            first_text: first_text.as_deref(),
        };
        let run = self.finish_code(changes, text, batch, growth)?;
        if let Some(code) = &mut self.code {
            code.take_in(&self.diagram);
        }
        Ok(run)
    }

    /// Reads the text with the typed code in it: gives that text, what it changes and the ids of
    /// what is new.
    #[cfg(feature = "dbml-import")]
    fn read_typed_checked(
        &self,
        code: &mut LiveCode,
        batch: TypedBatch<'_>,
        moved: &MovedCode,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<(String, TypedChange, Vec<Id>), BatchFailure> {
        let conflict = |conflict| BatchFailure::CodeConflict(Box::new(conflict));
        code.open(&self.diagram, make_id)?;
        let reverted = match batch.reverts {
            Some(reverts) => self.reverted(reverts, make_id)?,
            None => None,
        };
        let (text, edit) = self.edit_of_code(&moved.changes, None)?;
        let text = edit.apply(&text);
        if !moved.stands_alone(&text) {
            let joined = CodeConflict::of_joined_text(moved, batch.earlier);
            return Err(conflict(joined));
        }
        let known = match &reverted {
            Some(reverted) => Beside::Another(reverted),
            None => Beside::Document(&self.diagram),
        };
        match code.read_typed(known, &text, batch.created_objects, make_id) {
            Ok(TypedReading::Changes(mut schema_change, created_ids)) => {
                let Some(mut reverted) = reverted else {
                    return Ok((text, *schema_change, created_ids));
                };
                schema_change.record_with_places(&mut reverted);
                let change = TypedChange::between(&self.diagram, &reverted);
                let created_ids = new_ids(&self.diagram, &reverted);
                Ok((text, change, created_ids))
            }
            Ok(TypedReading::HasErrors(errors)) => {
                let errors = CodeConflict::of_errors(&text, errors, moved, batch.earlier);
                Err(conflict(errors))
            }
            Err(failure) => {
                // What it read so far may be neither the text before nor the one after.
                code.forget();
                Err(failure.into())
            }
        }
    }

    /// The document as it would be with the changes of an undo taken back. The text of an undo is read
    /// beside it, so what comes back has the id, the place and everything else that no text says.
    /// `None` when nothing of them can go back.
    #[cfg(feature = "dbml-import")]
    fn reverted(
        &self,
        reverts: &Value,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<Option<Diagram>, CoreFailure> {
        let operation = json!({ "op": "changes.revert", "mode": reverts["mode"],
            "changes": reverts["changes"] });
        let mut document = self.diagram.clone();
        match run_operations_once(
            &mut document,
            &[operation],
            make_id,
            &[],
            &mut |_, _| Ok(()),
        ) {
            Ok(_) => Ok(Some(document)),
            Err(failure) if failure.code == ErrorCode::Conflict => Ok(None),
            Err(failure) => Err(failure),
        }
    }

    /// Runs typed code that the server took: the change it made of it, and the edits of the text.
    /// After a failure the document is byte for byte what it was.
    pub fn run_code(&mut self, batch: CodeBatch<'_>) -> Result<RunBatch, CoreFailure> {
        require_unlocked(&self.diagram)?;
        self.size = None;
        let (text, edit) = self.edit_of_code(batch.code_changes, batch.first_text)?;
        let text = edit.apply(&text);
        let changes = batch.schema_change.record(&mut self.diagram);
        self.forget_code();
        self.finish_code(changes, text, batch, &mut Growth::unlimited())
    }

    /// The text that typed code is placed in, and the edit its changes make. `first_text` is that of
    /// a document without one, which is written here when nobody kept it.
    fn edit_of_code<'text>(
        &'text self,
        changes: &[TextChange],
        first_text: Option<&'text str>,
    ) -> Result<(Cow<'text, str>, TextEdit), CoreFailure> {
        let text = match self.diagram.dbml_text.as_deref().or(first_text) {
            Some(text) => Cow::Borrowed(text),
            None => Cow::Owned(shown_text(&self.diagram)),
        };
        let edit = TextEdit::from_changes(&text, changes).ok_or_else(changes_do_not_fit)?;
        Ok((text, edit))
    }

    /// Checks what typed code changed and keeps its text, or takes `changes` back.
    fn finish_code(
        &mut self,
        changes: Vec<Change>,
        text: String,
        batch: CodeBatch<'_>,
        growth: &mut Growth,
    ) -> Result<RunBatch, CoreFailure> {
        let checked = require_ids_once(&self.diagram, batch.created_ids).and_then(|()| {
            growth.add(|| {
                let text_before = json_bytes(&self.diagram.dbml_text);
                growth_of(&changes, &self.diagram) + json_bytes(&text) - text_before
            })
        });
        if let Err(failure) = checked {
            undo_all(changes, &mut self.diagram);
            self.forget_code();
            return Err(failure);
        }
        self.diagram.dbml_text = Some(text);
        self.diagram.meta.updated_at = batch.updated_at.to_string();
        self.revision += 1;
        Ok(RunBatch {
            revision: self.revision,
            created_ids: batch.created_ids.to_vec(),
            updated_at: batch.updated_at.to_string(),
            written: WrittenFields::of_typed_code(&self.diagram, &changes),
            code_changes: Some(batch.code_changes.to_vec()),
            schema_change: Some(batch.schema_change.clone()),
            is_code_written_again: false,
            first_text: batch.first_text.map(str::to_owned),
        })
    }

    fn run_checked(
        &mut self,
        batch: LiveBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
        growth: &mut Growth,
    ) -> Result<RunBatch, CoreFailure> {
        let operations = require_operations(Some(batch.operations), "batch")?;
        if !is_replace_alone(operations) {
            self.prepare_code(batch, make_id)?;
        }
        let result = run_batch(
            &mut self.diagram,
            operations,
            make_id,
            batch.created_ids,
            // After each operation, since a few bytes can copy a large table again and again.
            &mut |document, changes| growth.add(|| growth_of(changes, document)),
        )?;
        let code_changes = match self.change_code(batch, operations, &result, make_id, growth) {
            Ok(code_changes) => code_changes,
            Err(failure) => {
                undo_all(result.undo_steps, &mut self.diagram);
                self.forget_code();
                return Err(failure);
            }
        };
        self.diagram.meta.updated_at = batch.updated_at.to_string();
        self.revision += 1;
        Ok(RunBatch {
            revision: self.revision,
            created_ids: result.created_ids,
            updated_at: batch.updated_at.to_string(),
            written: WrittenFields::of(&self.diagram, operations, &result.undo_steps),
            code_changes,
            schema_change: None,
            is_code_written_again: self.take_written_again(),
            first_text: None,
        })
    }

    /// Gets ready for a batch that changes the document: a text has to be able to follow it.
    fn prepare_code(
        &mut self,
        batch: LiveBatch<'_>,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<(), CoreFailure> {
        if self.diagram.dbml_text.is_none() || batch.code_changes.is_some() {
            return Ok(());
        }
        #[cfg(feature = "dbml-import")]
        if let Some(code) = &mut self.code {
            return code.open(&self.diagram, make_id);
        }
        // Only the reader makes ids.
        let _ = make_id;
        Err(CoreFailure::new(
            ErrorCode::Unsupported,
            "The batch does not say how the DBML code changed",
        ))
    }

    /// Changes the text as the operations changed the document, last of all, so after a failure only
    /// the operations are to be taken back.
    fn change_code(
        &mut self,
        batch: LiveBatch<'_>,
        operations: &[Value],
        result: &BatchResult,
        make_id: &mut dyn FnMut() -> Id,
        growth: &mut Growth,
    ) -> Result<Option<Vec<TextChange>>, CoreFailure> {
        let Some(text) = &self.diagram.dbml_text else {
            self.forget_code();
            return match batch.code_changes {
                None | Some([]) => Ok(None),
                Some(_) => Err(CoreFailure::new(
                    ErrorCode::InvalidOp,
                    "The batch changes the DBML code of a diagram without any",
                )),
            };
        };
        let edit = if let Some(changes) = batch.code_changes {
            TextEdit::from_changes(text, changes).ok_or_else(changes_do_not_fit)?
        } else {
            self.follow_operations(operations, result, make_id)?
        };
        growth.add(|| edit.json_growth())?;
        let Some(text) = &mut self.diagram.dbml_text else {
            return Ok(None);
        };
        let code_changes = match batch.code_changes {
            Some(changes) => changes.to_vec(),
            None => edit.to_changes(text),
        };
        if !edit.is_empty() {
            *text = edit.apply(text);
        }
        if batch.code_changes.is_some() {
            // The reader did not see the change.
            self.forget_code();
        }
        Ok(Some(code_changes))
    }

    /// The edit of the text for operations that ran where nobody ran them before.
    fn follow_operations(
        &mut self,
        operations: &[Value],
        result: &BatchResult,
        make_id: &mut dyn FnMut() -> Id,
    ) -> Result<TextEdit, CoreFailure> {
        let is_replace_alone = is_replace_alone(operations);
        #[cfg(feature = "dbml-import")]
        if let Some(code) = &mut self.code {
            return if is_replace_alone {
                code.follow_new_document(&self.diagram, make_id)
            } else {
                code.follow(&self.diagram, &result.change, make_id)
            };
        }
        // Without a reader only another document gets here, with its text as it is.
        let _ = (result, make_id, is_replace_alone);
        Ok(TextEdit::default())
    }

    /// How many batches the text followed without being read as a whole, since it was opened.
    #[cfg(all(test, feature = "dbml-import"))]
    pub(super) fn short_way_count(&self) -> usize {
        self.code.as_ref().map_or(0, LiveCode::short_way_count)
    }

    /// Whether the last batch wrote the whole text again.
    fn take_written_again(&mut self) -> bool {
        #[cfg(feature = "dbml-import")]
        if let Some(code) = &mut self.code {
            return std::mem::take(&mut code.is_written_again);
        }
        false
    }

    /// The document changed in a way that the reader of its text did not see.
    fn forget_code(&mut self) {
        #[cfg(feature = "dbml-import")]
        if let Some(code) = &mut self.code {
            code.forget();
        }
    }
}

pub(super) fn changes_do_not_fit() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::InvalidOp,
        "The changes of the DBML code do not fit its text",
    )
}

fn replaces_document(operation: &Value) -> bool {
    operation["op"] == "document.replace"
}

/// Whether another document takes the place of this one and nothing else happens, but that it may be
/// locked with it.
fn is_replace_alone(operations: &[Value]) -> bool {
    let operations = match operations {
        [replacing, lock] if is_lock(lock) => std::slice::from_ref(replacing),
        operations => operations,
    };
    matches!(operations, [operation] if replaces_document(operation))
}

/// The ids that `after` has and `before` does not, in an order of their own.
#[cfg(feature = "dbml-import")]
fn new_ids(before: &Diagram, after: &Diagram) -> Vec<Id> {
    let known = collect_object_ids(before);
    let ids = collect_object_ids(after).into_keys();
    let mut ids: Vec<Id> = ids
        .filter(|id| !known.contains_key(id))
        .map(str::to_owned)
        .collect();
    ids.sort_unstable();
    ids
}

/// Runs a batch on the live document of an editor and on the server's: what one of them did otherwise
/// would leave the copies unequal. Its time and its text are for the caller to set.
/// Another document in place of one with a text, or with one, needs a batch of its own.
pub(super) fn run_batch(
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    created_ids: &[Id],
    after_operation: AfterOperation<'_>,
) -> Result<BatchResult, CoreFailure> {
    let has_text = document.dbml_text.is_some();
    let result = run_operations_once(document, operations, make_id, created_ids, after_operation)?;
    let is_beside_others =
        !is_replace_alone(operations) && operations.iter().any(replaces_document);
    if is_beside_others && (has_text || document.dbml_text.is_some()) {
        undo_all(result.undo_steps, document);
        return Err(replaced_beside_others());
    }
    Ok(result)
}

fn replaced_beside_others() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::Unsupported,
        "Another document with DBML code needs a batch of its own",
    )
}

/// Runs the operations, all or nothing, and refuses ids that the document has.
fn run_operations_once(
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    created_ids: &[Id],
    after_operation: AfterOperation<'_>,
) -> Result<BatchResult, CoreFailure> {
    let result = run_live_operations(document, operations, make_id, created_ids, after_operation)?;
    if let Err(failure) = require_ids_once(document, &result.created_ids) {
        undo_all(result.undo_steps, document);
        return Err(failure);
    }
    Ok(result)
}

/// Fails with `conflict` when one of the ids a batch made names two objects now. The ids come from
/// a browser, so they may be ones the document has.
fn require_ids_once(document: &Diagram, created_ids: &[Id]) -> Result<(), CoreFailure> {
    if created_ids.is_empty() {
        return Ok(());
    }
    let created: HashSet<&str> = created_ids.iter().map(String::as_str).collect();
    let schema = &document.schema;
    let ids = std::iter::once(&document.id)
        .chain(schema.schemas.iter().map(|namespace| &namespace.id))
        .chain(schema.enums.iter().map(|named_enum| &named_enum.id))
        .chain(
            schema
                .relationships
                .iter()
                .map(|relationship| &relationship.id),
        )
        .chain(schema.groups.iter().map(|group| &group.id))
        .chain(schema.notes.iter().map(|note| &note.id))
        .map(String::as_str)
        .chain(schema.tables.iter().flat_map(ids_in_table));
    let mut seen = HashSet::new();
    for id in ids.filter(|id| created.contains(id)) {
        if !seen.insert(id) {
            return Err(CoreFailure::with_details(
                ErrorCode::Conflict,
                format!("An object with id {id} already exists"),
                Map::from_iter([("id".to_string(), json!(id))]),
            ));
        }
    }
    Ok(())
}
