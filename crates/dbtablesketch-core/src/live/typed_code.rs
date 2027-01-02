//! Typed code in a live document (D26, Code): the server moves it behind what others did, reads it
//! and makes it a change of the schema, or refuses it with who is the reason. Everybody else makes
//! the change that the server made ([`TypedChange`]) and reads nothing.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

#[cfg(feature = "dbml-import")]
use super::moved_code::{CannotMove, EarlierCode, MovedCode};
use super::written_fields::NameChange;
#[cfg(feature = "dbml-import")]
use super::written_fields::WrittenName;
use crate::code_mode::{DocumentChange, LayoutChange, SchemaChange, place_new_objects};
#[cfg(feature = "dbml-import")]
use crate::dbml::{ParsedText, WrittenObject, parse, place_at};
use crate::editing::{Change, ChangeRecorder};
use crate::geometry::ViewOptions;
use crate::model::{Diagram, Id};
use crate::protocol::{DbmlDiagnostic, TextChange};

/// A batch of the sender's own that the server had not confirmed when they typed the code. The text
/// they typed it in has it already.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OwnWaiting {
    /// The batch's id.
    pub batch_id: Id,
    /// How it changed the sender's text; `None` when the diagram keeps none.
    pub code_changes: Option<Vec<TextChange>>,
}

/// An object that is new in typed code, with the id it has in the sender's document: later batches
/// of the sender name it by that. The server can meet the new objects in another order, or only some
/// of them, so it finds the id by what the text calls the object.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreatedObject {
    /// The id.
    pub id: Id,
    /// The object's kind.
    pub kind: String,
    /// Its name; for a part of a table behind the table's name and a dot, and for an object without
    /// a name what it is made of.
    pub name: String,
}

/// Typed code to put into the document, on the server.
#[cfg(feature = "dbml-import")]
#[derive(Debug, Clone, Copy)]
pub struct TypedBatch<'batch> {
    /// What was typed, placed in the text of the `base_revision` with `own_waiting` made.
    pub code_changes: &'batch [TextChange],
    /// The sender's batches that were on their way when they typed it, oldest first.
    pub own_waiting: &'batch [OwnWaiting],
    /// The new objects, in the order the sender's reader met them.
    pub created_objects: &'batch [CreatedObject],
    /// For an undo or a redo of typed code, `{ mode, changes }` as `changes.revert` has them: what the
    /// step changed. The text decides, and this gives back what no text says.
    pub reverts: Option<&'batch Value>,
    /// Every batch after the `base_revision`, the sender's own too, in the order they ran.
    pub earlier: &'batch [EarlierCode<'batch>],
    /// The time of the change, which becomes `meta.updated_at` in every copy.
    pub updated_at: &'batch str,
}

/// Typed code that the server took, to run on another copy.
#[derive(Debug, Clone, Copy)]
pub struct CodeBatch<'batch> {
    /// What it changed in the document.
    pub schema_change: &'batch TypedChange,
    /// The edits of the text; of the one an editor shows when the document keeps none.
    pub code_changes: &'batch [TextChange],
    /// The ids of the new objects.
    pub created_ids: &'batch [Id],
    /// The new `meta.updated_at`.
    pub updated_at: &'batch str,
    /// For the first code of a document without a text, the one that `code_changes` are placed in, as
    /// [`super::RunBatch::first_text`] had it. Without it the document writes that text itself, which
    /// another version of the writer can do in another way.
    pub first_text: Option<&'batch str>,
}

/// What typed code changed in the document beside its text, the `schema_change` of a `batch`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct TypedChange {
    /// The database objects.
    #[serde(skip_serializing_if = "SchemaChange::is_empty")]
    pub schema: SchemaChange,
    /// The diagram's new name.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// The diagram's new description.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    /// The places of what came and went, and the lines that turned around.
    #[serde(skip_serializing_if = "LayoutChange::is_empty")]
    pub layout: LayoutChange,
}

impl TypedChange {
    /// Changes `document` and gives what changed, oldest first.
    pub(super) fn record(&self, document: &mut Diagram) -> Vec<Change> {
        let mut recorder = ChangeRecorder::new();
        self.record_objects(document, &mut recorder);
        self.layout.clone().record(document, &mut recorder);
        recorder.into_changes()
    }

    fn record_objects(&self, document: &mut Diagram, recorder: &mut ChangeRecorder) {
        let change = DocumentChange {
            schema: self.schema.clone(),
            name: self.name.clone(),
            description: self.description.clone(),
        };
        change.record(document, recorder);
    }

    /// [`TypedChange::record`] of a change without its layout, which it gets here: new
    /// objects go beside those they belong to, as if one person had typed the code alone. Code that
    /// changes no object, such as a comment, changes no place either.
    pub(super) fn record_with_places(&mut self, document: &mut Diagram) -> Vec<Change> {
        if self.schema.is_empty() {
            return self.record(document);
        }
        self.layout = LayoutChange::following(&self.schema, &document.schema, &document.layout);
        let mut recorder = ChangeRecorder::new();
        self.record_objects(document, &mut recorder);
        place_new_objects(document, ViewOptions::default(), None, &mut self.layout);
        self.layout.clone().record(document, &mut recorder);
        recorder.into_changes()
    }

    /// The change that makes `before` into `after`, as far as code says it.
    #[cfg(feature = "dbml-import")]
    pub(super) fn between(before: &Diagram, after: &Diagram) -> Self {
        let other = |before: &String, after: &String| (before != after).then(|| after.clone());
        Self {
            schema: SchemaChange::between(&before.schema, &after.schema),
            name: other(&before.name, &after.name),
            description: other(&before.description, &after.description),
            layout: LayoutChange::between(&before.layout, &after.layout),
        }
    }
}

/// Who changed what typed code needed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ConflictReason {
    /// Who; none once their account is deleted.
    pub user_id: Option<Id>,
    /// The object they changed; none when no name says which.
    pub object: Option<ConflictObject>,
}

/// The object that is the reason of a conflict, and what happened to it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ConflictObject {
    /// Its id, which nothing has any more once it is deleted.
    pub id: Id,
    /// Its kind: `schema`, `enum`, `table`, `column` or `group`.
    pub kind: String,
    /// Its name, the one that the code names it by.
    pub name: String,
    /// The name of the table that a column is in.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub table: Option<String>,
    /// What they did to it.
    pub change: NameChange,
}

/// Typed code that does not fit the text of now, `code_conflict` on the wire. Nothing changed.
#[derive(Debug, Clone, PartialEq)]
pub struct CodeConflict {
    /// One sentence for people.
    pub message: &'static str,
    /// The errors that the text would have, with the code where it was moved to.
    pub diagnostics: Vec<DbmlDiagnostic>,
    /// Whose change is the reason; none when the code had the errors before.
    pub reason: Option<ConflictReason>,
    /// Whether only the place of the code could not be told: moved by the editor behind the batches
    /// it has got since, it can be sent again.
    pub can_be_sent_again: bool,
}

impl CodeConflict {
    /// The `details` of the `refused` message.
    pub fn details(&self) -> Map<String, Value> {
        let mut details = Map::new();
        details.insert("diagnostics".to_owned(), json!(self.diagnostics));
        if self.can_be_sent_again {
            details.insert("can_be_sent_again".to_owned(), json!(true));
        }
        if let Some(reason) = &self.reason {
            if let Some(user_id) = &reason.user_id {
                details.insert("user_id".to_owned(), json!(user_id));
            }
            if let Some(object) = &reason.object {
                details.insert("object".to_owned(), json!(object));
            }
        }
        details
    }
}

#[cfg(feature = "dbml-import")]
impl CodeConflict {
    /// The code cannot be moved to where it belongs; `None` when it is no edit at all.
    pub(super) fn of_moving(cannot: CannotMove, earlier: &[EarlierCode<'_>]) -> Option<Self> {
        let (batch, can_be_sent_again, message) = match cannot {
            CannotMove::IsNoEdit => return None,
            CannotMove::Meets(batch) => (
                Some(batch),
                false,
                "Somebody else changed the same code at the same moment",
            ),
            CannotMove::HasNoPlace(batch) => (
                batch,
                true,
                "The code was typed in a text that the server does not have",
            ),
        };
        Some(Self {
            message,
            diagnostics: Vec::new(),
            reason: batch
                .and_then(|batch| earlier.get(batch))
                .map(reason_beside),
            can_be_sent_again,
        })
    }

    /// The code was moved, but would run together with other text.
    pub(super) fn of_joined_text(moved: &MovedCode, earlier: &[EarlierCode<'_>]) -> Self {
        Self {
            message: "Somebody else deleted the code around it at the same moment",
            diagnostics: Vec::new(),
            reason: last_met(moved, earlier),
            can_be_sent_again: false,
        }
    }

    /// `text`, with the code moved into it, has `errors`.
    pub(super) fn of_errors(
        text: &str,
        errors: Vec<DbmlDiagnostic>,
        moved: &MovedCode,
        earlier: &[EarlierCode<'_>],
    ) -> Self {
        Self {
            message: "The code has errors",
            reason: find_reason_of_errors(text, &errors, moved, earlier),
            diagnostics: errors,
            can_be_sent_again: false,
        }
    }
}

/// The last batch that changed a place the code changes too.
#[cfg(feature = "dbml-import")]
fn last_met(moved: &MovedCode, earlier: &[EarlierCode<'_>]) -> Option<ConflictReason> {
    let last = moved.met.iter().max()?;
    earlier.get(*last).map(reason_beside)
}

/// The reason when a batch changed the same place: what it deleted, or else anything it named.
#[cfg(feature = "dbml-import")]
fn reason_beside(earlier: &EarlierCode<'_>) -> ConflictReason {
    let names = &earlier.batch.written.names;
    let deleted = names.iter().find(|one| one.change == NameChange::Deleted);
    reason_of(earlier, deleted.or(names.last()))
}

#[cfg(feature = "dbml-import")]
fn reason_of(earlier: &EarlierCode<'_>, name: Option<&WrittenName>) -> ConflictReason {
    ConflictReason {
        user_id: earlier.batch.user_id.clone(),
        object: name.map(|name| ConflictObject {
            id: name.id.clone(),
            kind: name.kind.clone(),
            name: name.name.clone(),
            table: name.table.clone(),
            change: name.change,
        }),
    }
}

/// The last batch whose change of a name is what one of the errors is about, else the last that
/// changed the same place. None when nobody has to do with the errors.
#[cfg(feature = "dbml-import")]
fn find_reason_of_errors(
    text: &str,
    errors: &[DbmlDiagnostic],
    moved: &MovedCode,
    earlier: &[EarlierCode<'_>],
) -> Option<ConflictReason> {
    if earlier
        .iter()
        .all(|earlier| earlier.batch.written.names.is_empty())
    {
        return last_met(moved, earlier);
    }
    let parsed = parse(text);
    // While the grammar is broken no error is about a name.
    if parsed.problems.is_empty() {
        for error in errors {
            let Some(place) = ErrorPlace::find(text, &parsed, error) else {
                continue;
            };
            for earlier in earlier.iter().rev() {
                let names = earlier.batch.written.names.iter().rev();
                let mut named = names.filter(|name| place.is_about(name));
                if let Some(name) = named.next() {
                    return Some(reason_of(earlier, Some(name)));
                }
            }
        }
    }
    last_met(moved, earlier)
}

/// What an error stands on.
#[cfg(feature = "dbml-import")]
struct ErrorPlace<'text> {
    /// The text that it marks.
    marked: &'text str,
    /// The line it starts in.
    line: &'text str,
    /// The table whose block it is in.
    table: Option<String>,
}

#[cfg(feature = "dbml-import")]
impl<'text> ErrorPlace<'text> {
    fn find(text: &'text str, parsed: &ParsedText, error: &DbmlDiagnostic) -> Option<Self> {
        let from = crate::code_mode::byte_offset(text, error.from)?;
        let to = crate::code_mode::byte_offset(text, error.to)?;
        let line_start = text[..from].rfind('\n').map_or(0, |line_end| line_end + 1);
        let line = text[line_start..].lines().next().unwrap_or_default();
        let table = match place_at(parsed, from)?.object {
            Some(WrittenObject::Table(mut parts)) => parts.pop(),
            _ => None,
        };
        Some(Self {
            marked: text.get(from..to)?,
            line,
            table,
        })
    }

    fn is_about(&self, name: &WrittenName) -> bool {
        // Many tables have a column of one name.
        let is_in_table = name
            .table
            .as_ref()
            .is_none_or(|table| self.table.as_ref() == Some(table) || has_word(self.line, table));
        is_in_table && has_word(self.marked, &name.name)
    }
}

/// Whether `text` has `word` with no letter, digit or underscore beside it.
#[cfg(feature = "dbml-import")]
fn has_word(text: &str, word: &str) -> bool {
    let is_part = |character: char| character.is_alphanumeric() || character == '_';
    !word.is_empty()
        && text.match_indices(word).any(|(from, _)| {
            let before = text[..from].chars().next_back();
            let after = text[from + word.len()..].chars().next();
            !before.is_some_and(is_part) && !after.is_some_and(is_part)
        })
}
