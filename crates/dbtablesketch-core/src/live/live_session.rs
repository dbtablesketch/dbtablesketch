//! The editor's half of live editing (D26, The order): the open document is the server's with this
//! person's own batches on top that the server has not confirmed. They run at once. When a batch of
//! somebody else comes in, they are taken back, the other one runs and they run again, so without
//! them the document always is the server's, byte for byte.
//!
//! Every batch runs through [`run_batch`], as on the server, and an undo runs as the
//! `changes.revert` that is sent: another way to the same end could differ from what the others get.
//! The DBML text beside it is in `live_code_session.rs`, typed code and its undo in `own_code.rs`.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use super::live_code_session::{
    LayerTexts, TextBefore, TextLayer, Unsent, difference_without, move_layer, put_text,
    remove_text, show_text, take_text, text_or_shown,
};
use super::live_document::{changes_do_not_fit, run_batch};
use super::own_code::{TypedCode, send_code_again, turn_own_code};
use super::same_moment::{EarlierBatch, ReplacedValue, find_reason};
use super::told_objects::{
    DeletedObjects, NamedObject, ObjectNames, ReplacedChange, describe_replaced, written_text,
};
use super::typed_code::TypedChange;
use super::written_fields::WrittenFields;
use crate::code_mode::{
    ChangeSource, CodeSession, REWRITTEN_MESSAGE, StepDirection, StepText, TextEdit,
    tell_rewritten, touched_ids,
};
use crate::core::CoreEnvironment;
use crate::editing::{
    AppliedStep, BatchResult, Change, DocumentObject, HistoryEntry, ObjectChange, OwnPart, OwnTurn,
    RevertMode, is_lock_alone, pass_over, require_operations, require_runnable, require_unlocked,
    revert_changes, turn_back, undo_all, without_lock, write_changes,
};
use crate::file_format::write_compact_json;
use crate::model::{Diagram, Id};
use crate::operations::ChangeTracker;
use crate::protocol::{CoreFailure, ErrorCode, TextChange};
use crate::session::CoreState;

/// The open document as a live one.
#[derive(Debug)]
pub struct LiveSession {
    /// The revision of the last batch from the server.
    pub(super) revision: u64,
    /// The time of that batch.
    updated_at: String,
    /// Whether the person's level lets them change the diagram.
    can_edit: bool,
    /// Whether own batches go out as they are made. If not, they wait for the next `live.start`.
    pub(super) is_connected: bool,
    /// Own batches that the server has not confirmed, oldest first. The document has them all.
    pub(super) waiting: Vec<WaitingBatch>,
    /// Batches that the server makes for this tab and that have not come yet.
    expected: Vec<ExpectedBatch>,
    /// Whether the server's diagram keeps a DBML text.
    pub(super) keeps_text: bool,
    /// Whether that text says something else than the diagram, so it takes no code before it is
    /// written again.
    pub(super) is_text_behind: bool,
    /// What `live.waiting` told last.
    told: LiveWaiting,
    /// What others did since the first waiting batch was made, in the server's order.
    earlier: Vec<EarlierBatch>,
    /// What those batches deleted, by the names it had.
    deleted: Vec<DeletedObjects>,
}

impl LiveSession {
    /// Whether the person's level lets them change the diagram.
    pub(super) fn can_edit(&self) -> bool {
        self.can_edit
    }

    /// Whether nothing waits here: no batch and no typed code.
    pub(crate) fn has_everything_sent(&self, code: &CodeSession) -> bool {
        self.waiting.is_empty() && code.unsent_code().is_empty()
    }
}

/// A batch that the server makes for this tab, such as an applied proposal (PR-04.4).
#[derive(Debug)]
struct ExpectedBatch {
    batch_id: Id,
    /// The label of the undo step it becomes.
    label: String,
}

/// The `live.waiting` event.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
struct LiveWaiting {
    /// The own batches that the server has not confirmed.
    count: usize,
    /// Whether typed code stays here: it has errors, or the server refused it.
    has_unsent_code: bool,
}

/// An own batch, which was sent or will be.
#[derive(Debug)]
pub(super) struct WaitingBatch {
    pub(super) batch_id: Id,
    /// The last revision received when it was made.
    pub(super) base_revision: u64,
    pub(super) content: BatchContent,
    /// The time it was made here, until the server gives its own.
    updated_at: String,
    label: String,
    step: OwnStep,
    /// What its undo step has of the DBML text, while the step is out of the history.
    step_texts: Vec<StepText>,
    pub(super) run: LastRun,
    pub(super) text: TextLayer,
}

/// What a batch sends.
#[derive(Debug)]
pub(super) enum BatchContent {
    Operations {
        operations: Vec<Value>,
        /// The ids for its new objects. A run that needs more adds them.
        created_ids: Vec<Id>,
    },
    Code(Box<TypedCode>),
}

/// What a batch did to the undo history.
#[derive(Debug)]
pub(super) enum OwnStep {
    /// Nothing: it is no step.
    Nothing,
    Applied {
        part: OwnPart,
        merge_key: Option<String>,
        mode: RevertMode,
        /// Whether it is an edit of the DBML text.
        is_code: bool,
    },
    Turned(OwnTurn),
}

/// What the last run of a batch did to the document as it is now.
#[derive(Debug, Default, PartialEq)]
pub(super) struct LastRun {
    pub(super) changes: Vec<Change>,
    pub(super) touched: Vec<Id>,
    pub(super) is_schema_changed: bool,
    pub(super) created_ids: Vec<Id>,
}

impl From<BatchResult> for LastRun {
    fn from(result: BatchResult) -> Self {
        Self {
            touched: result.change.touched().to_vec(),
            is_schema_changed: result.change.is_schema_changed(),
            changes: result.undo_steps,
            created_ids: result.created_ids,
        }
    }
}

impl LastRun {
    /// Whether no text says anything of what it changed.
    pub(super) fn is_beside_text(&self) -> bool {
        self.changes.iter().all(Change::is_beside_text)
    }

    fn add_to(&self, change: &mut ChangeTracker) {
        change.touch(self.touched.iter().map(String::as_str));
        if self.is_schema_changed {
            change.mark_schema_changed();
        }
    }
}

/// An own batch that the document does not have any more, as `live.receive` answers it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct NotApplied {
    /// The batch.
    pub batch_id: Id,
    /// The label of its step.
    pub label: String,
    /// The core's error code, or one of the server's.
    pub code: Value,
    /// One sentence for people, with names in the place of ids; that of `not_found` has the id.
    pub message: String,
    /// The details of the failure, with `user_id` when somebody else's change is the reason.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Map<String, Value>>,
    /// Whether it was typed code, which stays in the text and is sent once more is typed.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub is_code_kept: bool,
    /// `undo` or `redo` when it was one of the step with the label.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub turned: Option<&'static str>,
    /// What somebody else deleted that it needs.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub deleted: Option<NamedObject>,
    /// The longest text that the person wrote in it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub written_text: Option<String>,
}

/// The server's `batch` message, without what only the editor's own code reads.
#[derive(Debug, Deserialize)]
pub(super) struct ReceivedBatch {
    revision: u64,
    batch_id: Id,
    user_id: Option<Id>,
    operations: Option<Value>,
    schema_change: Option<TypedChange>,
    code_changes: Option<Vec<TextChange>>,
    /// Whether the whole text was written again, without its comments (CM-03.7).
    #[serde(default)]
    is_code_written_again: bool,
    #[serde(default)]
    created_ids: Vec<Id>,
    updated_at: String,
    #[serde(default)]
    replaced: Vec<ReplacedValue>,
}

impl ReceivedBatch {
    /// Whether it does nothing but lock or unlock the diagram, which no undo step is about.
    fn is_lock_alone(&self) -> bool {
        let operations = self.operations.as_ref().and_then(Value::as_array);
        operations.is_some_and(|operations| is_lock_alone(operations))
    }
}

/// The server's `refused` message.
#[derive(Debug, Deserialize)]
pub(super) struct RefusedBatch {
    batch_id: Id,
    code: Value,
    message: String,
    details: Option<Map<String, Value>>,
}

impl WaitingBatch {
    /// The batch as it goes to the server.
    pub(super) fn message(&self) -> Value {
        let mut message = match &self.content {
            BatchContent::Operations {
                operations,
                created_ids,
            } => json!({ "created_ids": created_ids, "operations": operations }),
            BatchContent::Code(code) => code.fields(),
        };
        message["type"] = json!("batch");
        message["batch_id"] = json!(self.batch_id);
        message["base_revision"] = json!(self.base_revision);
        json!({ "message": message })
    }

    /// The batch with what a notice about it says, so that it can be sent and told of without this
    /// document.
    fn kept(&self) -> Value {
        let mut kept = self.message();
        kept["label"] = json!(self.label);
        if let Some(turned) = self.turned() {
            kept["turned"] = json!(turned);
        }
        if let Some(written_text) = self.written_text() {
            kept["written_text"] = json!(written_text);
        }
        kept
    }

    /// `undo` or `redo` when it is one of the step with the label.
    fn turned(&self) -> Option<&'static str> {
        match &self.step {
            OwnStep::Turned(turn) => Some(match turn.direction {
                StepDirection::Undo => "undo",
                StepDirection::Redo => "redo",
            }),
            _ => None,
        }
    }

    /// The longest text that the person wrote in it.
    fn written_text(&self) -> Option<String> {
        match &self.content {
            BatchContent::Operations { operations, .. } => written_text(operations),
            BatchContent::Code(_) => None,
        }
    }

    /// Whether a batch from the server did what this one did here, in the same document.
    fn is_confirmed_by(&self, received: &ReceivedBatch) -> bool {
        match &self.content {
            BatchContent::Operations { .. } => {
                received.operations.is_some() && self.run.created_ids == received.created_ids
            }
            BatchContent::Code(code) => {
                code.change.is_some() && code.change == received.schema_change
            }
        }
    }

    /// Whether it puts a document without a text in the place of the one there is.
    fn removes_text(&self) -> bool {
        self.text.edit_of_new_text.is_none()
            && matches!(&self.content, BatchContent::Operations { operations, .. }
                if replaces_document(operations))
    }

    /// Whether it does nothing but lock or unlock the diagram.
    fn is_lock_alone(&self) -> bool {
        matches!(&self.content, BatchContent::Operations { operations, .. } if is_lock_alone(operations))
    }

    /// Whether it only lets the server write the text again.
    fn is_rewriting(&self) -> bool {
        matches!(
            (&self.step, &self.content),
            (OwnStep::Nothing, BatchContent::Operations { .. })
        ) && !self.is_lock_alone()
    }

    /// The batch as one that is not in the document, for this reason.
    fn not_applied(
        self,
        code: Value,
        message: String,
        details: Option<Map<String, Value>>,
    ) -> NotApplied {
        let (turned, written_text) = (self.turned(), self.written_text());
        NotApplied {
            batch_id: self.batch_id,
            label: self.label,
            code,
            message,
            details,
            is_code_kept: false,
            turned,
            deleted: None,
            written_text,
        }
    }

    /// Puts what the batch did when it ran again in the undo history.
    fn record_again(&mut self, state: &mut CoreState) {
        match &mut self.step {
            OwnStep::Nothing => {}
            OwnStep::Applied {
                part,
                merge_key,
                mode,
                is_code,
            } => {
                let mut entry = new_entry(&self.label, merge_key.clone(), *mode, &self.run);
                entry.is_code_step = *is_code;
                entry.texts = std::mem::take(&mut self.step_texts);
                *part = state.history.record_again(entry, part.number);
            }
            OwnStep::Turned(turn) => {
                let entry = state.history.take_numbered(turn.number, turn.direction);
                if let Some(entry) = entry {
                    let changes = self.run.changes.clone();
                    *turn = state.history.turn_own(entry, turn.direction, changes);
                }
            }
        }
    }

    /// Takes the step out of the history after its batch was taken back and will not run again. An
    /// undo that was not applied is passed over, as one that finds nothing to take back.
    fn forget_step(&mut self, state: &mut CoreState) {
        if let OwnStep::Turned(turn) = &self.step {
            state.history.take_numbered(turn.number, turn.direction);
        }
        for text in self.step_texts.drain(..) {
            forget_code_step(state, &text);
        }
    }
}

/// The step is in no history any more, and its characters are as any others.
pub(super) fn forget_code_step(state: &mut CoreState, text: &StepText) {
    if let Some(step) = &text.step {
        state.code.forget_code_step(step, &mut state.history);
    }
}

pub(super) fn new_entry(
    label: &str,
    merge_key: Option<String>,
    mode: RevertMode,
    run: &LastRun,
) -> HistoryEntry {
    HistoryEntry {
        label: label.to_string(),
        merge_key,
        changes: without_lock(run.changes.clone()),
        mode,
        touched: run.touched.clone(),
        schema_changed: run.is_schema_changed,
        is_code_step: false,
        texts: Vec::new(),
        other_batch_count: 0,
        number: 0,
    }
}

pub(super) fn no_live_document() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::InvalidRequest,
        "The open diagram is not live: send live.start first",
    )
}

/// Refuses a change by somebody whose level does not let them change the diagram. Without a live
/// document everybody can.
pub(crate) fn require_edit_access(state: &CoreState) -> Result<(), CoreFailure> {
    if state.live.as_ref().is_some_and(|live| !live.can_edit) {
        return Err(CoreFailure::new(
            ErrorCode::Unsupported,
            "You can view this diagram but not change it",
        ));
    }
    Ok(())
}

/// Makes the open document, which is the server's at `revision`, a live one. After
/// [`stop`] it goes on where it was: the waiting batches are sent again, each with the id it has, so
/// the server knows those it got. While it is connected only the level is new.
pub(super) fn start(
    state: &mut CoreState,
    revision: u64,
    can_edit: bool,
) -> Result<(), CoreFailure> {
    let open = state.require_document()?;
    let (updated_at, has_text) = (
        open.diagram.meta.updated_at.clone(),
        open.diagram.dbml_text.is_some(),
    );
    if let Some(live) = &mut state.live {
        if can_edit && !live.can_edit {
            state.code.read_again();
        }
        if !live.is_connected && live.revision != revision {
            return Err(CoreFailure::with_details(
                ErrorCode::Conflict,
                "The open diagram is at another revision",
                Map::from_iter([("revision".to_string(), json!(live.revision))]),
            ));
        }
        live.can_edit = can_edit;
        if !live.is_connected {
            live.is_connected = true;
            // From here on the server tells how the text follows.
            state.code.drop_pending_changes();
            let messages: Vec<Value> = live.waiting.iter().map(WaitingBatch::message).collect();
            for message in &messages {
                state.emit("live.send", message);
            }
            note_who_follows(state);
        }
        return Ok(());
    }
    if has_text {
        // The reader changes a text that does not say what the diagram has, which nobody else gets.
        state.code = state.code.next_live_session();
    }
    state.code.is_live = true;
    state.live = Some(LiveSession {
        revision,
        updated_at,
        can_edit,
        is_connected: true,
        waiting: Vec::new(),
        expected: Vec::new(),
        keeps_text: has_text,
        is_text_behind: false,
        told: LiveWaiting::default(),
        earlier: Vec::new(),
        deleted: Vec::new(),
    });
    state.mark_saved();
    Ok(())
}

/// Sends nothing any more. The document and what waits stay.
pub(super) fn stop(state: &mut CoreState) {
    let Some(live) = &mut state.live else {
        return;
    };
    let was_connected = std::mem::replace(&mut live.is_connected, false);
    let mut waiting = live.waiting.iter();
    if was_connected && waiting.any(|batch| !batch.text.is_settled) {
        state.code.compare_with_document();
    }
    note_who_follows(state);
}

/// Makes the batch with this id an own undo step with the label once it comes, or no longer without a
/// label. One that never comes changes nothing.
pub(super) fn expect_own(
    state: &mut CoreState,
    batch_id: &str,
    label: Option<&str>,
) -> Result<(), CoreFailure> {
    let live = state.live.as_mut().ok_or_else(no_live_document)?;
    live.expected.retain(|batch| batch.batch_id != batch_id);
    if let Some(label) = label {
        live.expected.push(ExpectedBatch {
            batch_id: batch_id.to_string(),
            label: label.to_string(),
        });
    }
    Ok(())
}

/// The label for the batch, when it is one that was expected. It is not expected any more.
fn take_expected(state: &mut CoreState, batch_id: &str) -> Option<String> {
    let expected = &mut state.live.as_mut()?.expected;
    let position = expected
        .iter()
        .position(|batch| batch.batch_id == batch_id)?;
    Some(expected.remove(position).label)
}

/// Every own batch that the server has not confirmed, oldest first, as a recovery draft keeps it.
pub(super) fn read_waiting(state: &CoreState) -> Vec<Value> {
    let waiting = state.live.iter().flat_map(|live| &live.waiting);
    waiting.map(WaitingBatch::kept).collect()
}

/// The typed code that no batch has yet, for the recovery draft: the text it was typed in and its
/// changes of that text. None without any.
pub(super) fn read_unsent_code(state: &CoreState) -> Option<Value> {
    let unsent = state.code.unsent_code();
    if state.live.is_none() || unsent.is_empty() {
        return None;
    }
    let shown = state.open.as_ref()?.diagram.dbml_text.as_ref()?;
    let text = unsent.taken_back().apply(shown);
    let changes = unsent.to_changes(&text);
    Some(json!({ "text": text, "changes": changes }))
}

/// Lets nothing be read while the server is to tell how the text follows a change.
fn note_who_follows(state: &mut CoreState) {
    let is_waiting = state.live.as_ref().is_some_and(|live| {
        live.is_connected && live.waiting.iter().any(|batch| !batch.text.is_settled)
    });
    state.code.is_waiting_for_server = is_waiting;
}

/// Runs operations of this person's and lets the text follow: the server's edits do that, or the
/// reader while there is no connection. Gives what the batch does to the text until then.
fn run_own_with_text(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    operations: &[Value],
) -> Result<(BatchResult, TextLayer), CoreFailure> {
    let is_connected = state.live.as_ref().is_some_and(|live| live.is_connected);
    if !is_connected {
        state.prepare_text_for_change();
    }
    let mut before = take_text(state);
    let kept_text = state.live.as_ref().is_some_and(|live| {
        let last = live.waiting.last();
        last.map_or(live.keeps_text, |batch| batch.text.keeps_text)
    });
    put_text(state, kept_text.then(|| before.top().to_owned()));
    let result = run_own(state, environment, operations, &[]);
    let result = match result {
        Ok(result) => result,
        Err(failure) => {
            put_text(state, before.shown);
            return Err(failure);
        }
    };
    let document = &state.require_document()?.diagram;
    let keeps_text = document.dbml_text.is_some();
    let layer = if replaces_document(operations) {
        // It takes the place of everything, typed code too.
        let text = document.dbml_text.clone();
        let text_before = before.levels.last().cloned().flatten();
        let removed_text = text_before.filter(|_| kept_text && !keeps_text);
        let edit = TextEdit::between(before.top(), text.as_deref().unwrap_or_default());
        if !before.unsent.is_empty() {
            state.code.set_unsent_code(TextEdit::default());
            before.unsent = TextEdit::default();
            if let Some(top) = before.levels.last_mut() {
                top.clone_from(&before.shown);
            }
        }
        show_text(state, before, None, Unsent::Moves);
        state.code.forget_code_steps();
        TextLayer {
            edit: if keeps_text {
                edit
            } else {
                TextEdit::default()
            },
            keeps_text,
            is_settled: !keeps_text,
            edit_of_new_text: keeps_text.then(TextEdit::default),
            removed_text,
        }
    } else {
        let is_beside_text = result.undo_steps.iter().all(Change::is_beside_text);
        show_text(
            state,
            before,
            keeps_text.then(TextEdit::default),
            Unsent::Moves,
        );
        TextLayer {
            keeps_text,
            is_settled: !keeps_text || is_beside_text,
            ..TextLayer::default()
        }
    };
    Ok((result, layer))
}

pub(super) fn replaces_document(operations: &[Value]) -> bool {
    let mut operations = operations.iter();
    operations.any(|operation| operation["op"] == "document.replace")
}

/// Runs operations of this person's on the document as it is.
fn run_own(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    operations: &[Value],
    created_ids: &[Id],
) -> Result<BatchResult, CoreFailure> {
    let document = state.require_editable_document_mut("apply")?;
    require_runnable(document, operations)?;
    run_batch(
        document,
        operations,
        &mut || environment.new_id(),
        created_ids,
        &mut |_, _| Ok(()),
    )
}

/// Runs the operations as one undo step and sends them. An import goes back whole or not at all; it
/// runs from the operations as they are sent, and its DBML text is not kept (D3 of the live-server
/// plan).
pub(crate) fn apply_own_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    label: &str,
    merge_key: Option<String>,
    operations: &[Value],
    is_whole: bool,
) -> Result<AppliedStep, CoreFailure> {
    require_edit_access(state)?;
    let (result, text) = run_own_with_text(state, environment, operations)?;
    let dialect_change = result.change.dialect_change().cloned();
    let run = LastRun::from(result);
    let created_ids = run.created_ids.clone();
    let mode = if is_whole || run.changes.iter().any(Change::needs_whole_step) {
        RevertMode::Whole
    } else {
        RevertMode::Fields
    };
    let step = if is_lock_alone(operations) {
        OwnStep::Nothing
    } else {
        let entry = new_entry(label, merge_key.clone(), mode, &run);
        OwnStep::Applied {
            part: state.history.record_own(entry),
            merge_key,
            mode,
            is_code: false,
        }
    };
    let own = OwnBatch {
        label: label.to_string(),
        content: BatchContent::Operations {
            operations: operations.to_vec(),
            created_ids: run.created_ids.clone(),
        },
        step,
        run,
        text,
    };
    let issues_changed = wait_for_server(state, environment, own)?;
    Ok(AppliedStep {
        created_ids,
        issues_changed,
        dialect_change,
    })
}

/// Undoes or redoes `entry`, which was taken off its stack, with a batch of its own. One that finds
/// nothing to take back is passed over, as on a document that is not live.
pub(crate) fn turn_own_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    entry: HistoryEntry,
    direction: StepDirection,
) -> Result<Value, CoreFailure> {
    let entry = match turn_own_code(state, environment, entry, direction) {
        Ok(answer) => return answer,
        Err(entry) => *entry,
    };
    let has_others = state.history.has_others_since(&entry);
    let is_of_whole_document = entry.changes.iter().any(Change::is_of_whole_document);
    let operation = turning_operation(&state.require_document()?.diagram, &entry, has_others);
    let turned = operation.and_then(|operation| {
        let operations = vec![operation];
        let (result, text) = run_own_with_text(state, environment, &operations)?;
        Ok((operations, result, text))
    });
    let (operations, result, text) = match turned {
        Ok(turned) => turned,
        Err(failure) => return Err(pass_over(state, failure, &entry, is_of_whole_document)),
    };
    let mut result = result;
    result
        .change
        .touch(entry.touched.iter().map(String::as_str));
    if entry.schema_changed {
        result.change.mark_schema_changed();
    }
    let run = LastRun::from(result);
    let not_restored = relationships_left_away(&state.require_document()?.diagram, &entry.changes);
    let label = entry.label.clone();
    let turn = state
        .history
        .turn_own(entry, direction, run.changes.clone());
    let own = OwnBatch {
        label,
        content: BatchContent::Operations {
            operations,
            created_ids: run.created_ids.clone(),
        },
        step: OwnStep::Turned(turn),
        run,
        text,
    };
    wait_for_server(state, environment, own)?;
    let mut answer = json!({ "revision": state.revision });
    if !not_restored.is_empty() {
        answer["not_restored"] = json!(not_restored);
    }
    Ok(answer)
}

/// The operation that takes the changes of `entry` back. No change says what a document was that
/// another took the place of, so the one before it is sent whole, and only while nobody else changed
/// anything.
fn turning_operation(
    document: &Diagram,
    entry: &HistoryEntry,
    has_others: bool,
) -> Result<Value, CoreFailure> {
    if let Some(changes) = write_changes(document, &entry.changes) {
        let mode = match entry.mode {
            RevertMode::Fields => "fields",
            RevertMode::Whole => "whole",
        };
        return Ok(json!({ "op": "changes.revert", "mode": mode, "changes": changes }));
    }
    if has_others {
        return Err(CoreFailure::with_details(
            ErrorCode::Conflict,
            "Somebody else has changed this since",
            Map::from_iter([("id".to_string(), json!(document.id))]),
        ));
    }
    let mut earlier = document.clone();
    turn_back(&mut earlier, entry.changes.clone());
    Ok(json!({ "op": "document.replace", "json": write_compact_json(&earlier) }))
}

/// The relationships that `changes` deleted and that did not come back with them, as `undo` answers
/// them.
pub(super) fn relationships_left_away(document: &Diagram, changes: &[Change]) -> Vec<Value> {
    let deleted = changes.iter().filter_map(|change| match change {
        Change::Object(ObjectChange {
            before: Some(DocumentObject::Relationship(relationship)),
            after: None,
            ..
        }) => Some(relationship),
        _ => None,
    });
    let mut deleted = deleted.peekable();
    if deleted.peek().is_none() {
        return Vec::new();
    }
    let relationships = document.schema.relationships.iter();
    let existing: HashSet<&Id> = relationships.map(|relationship| &relationship.id).collect();
    deleted
        .filter(|relationship| !existing.contains(&relationship.id))
        .map(|relationship| json!({ "id": relationship.id, "name": relationship.name }))
        .collect()
}

/// An own batch that ran just now.
pub(super) struct OwnBatch {
    pub(super) label: String,
    pub(super) content: BatchContent,
    pub(super) step: OwnStep,
    pub(super) run: LastRun,
    /// What it does to the text, which has it already.
    pub(super) text: TextLayer,
}

/// Puts the batch behind the waiting ones, announces its change and sends it. Gives whether the
/// issues changed.
pub(super) fn wait_for_server(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    own: OwnBatch,
) -> Result<bool, CoreFailure> {
    let mut change = ChangeTracker::new();
    own.run.add_to(&mut change);
    let live = state.live.as_mut().ok_or_else(no_live_document)?;
    let is_typed = matches!(&own.content, BatchContent::Code(code) if code.reverts.is_none());
    let is_code = matches!(&own.content, BatchContent::Code(_));
    let is_replaced = own.text.edit_of_new_text.is_some();
    let batch = WaitingBatch {
        batch_id: environment.new_id(),
        base_revision: live.revision,
        content: own.content,
        updated_at: environment.now_text(),
        label: own.label,
        step: own.step,
        step_texts: Vec::new(),
        run: own.run,
        text: own.text,
    };
    let is_connected = live.is_connected;
    let is_settled = batch.text.is_settled;
    let message = is_connected.then(|| batch.message());
    live.waiting.push(batch);
    let (touched, is_schema_changed) = (change.touched(), change.is_schema_changed());
    if has_text(state) {
        if is_replaced && !is_connected {
            state.code.compare_with_document();
        } else if !is_connected && !is_settled {
            // Nobody but the reader can tell how the text follows.
            let source = ChangeSource::History(Vec::new(), StepDirection::Redo);
            state.document_changed(touched, is_schema_changed, source);
        } else if !is_typed && let Some(open) = &state.open {
            let code = &mut state.code;
            code.note_live_change(&open.diagram, touched, is_schema_changed);
        }
    }
    announce(state, &change);
    if let Some(message) = message {
        state.emit("live.send", &message);
    }
    if is_code {
        // The answer to typed code does not wait for them.
        return Ok(false);
    }
    Ok(state.announce_issues())
}

fn has_text(state: &CoreState) -> bool {
    let open = state.open.as_ref();
    open.is_some_and(|open| open.diagram.dbml_text.is_some())
}

/// Announces what changed: one `changed` for all of it, and what waits when that is new. The document
/// gets the time of its last batch.
fn announce(state: &mut CoreState, change: &ChangeTracker) {
    let is_saved = {
        let (Some(live), Some(open)) = (&mut state.live, &mut state.open) else {
            return;
        };
        let last = live.waiting.last();
        let updated_at = last.map_or(&live.updated_at, |batch| &batch.updated_at);
        open.diagram.meta.updated_at.clone_from(updated_at);
        // What the oldest waiting batch was made on top of is the reason for nothing any more.
        let known_revision = live
            .waiting
            .first()
            .map_or(u64::MAX, |batch| batch.base_revision);
        live.earlier.retain(|batch| batch.revision > known_revision);
        live.deleted.retain(|batch| batch.revision > known_revision);
        live.has_everything_sent(&state.code)
    };
    note_who_follows(state);
    let touched = change.touched();
    let is_schema_changed = change.is_schema_changed();
    if !touched.is_empty() && !has_text(state) {
        // The text an editor shows is written from the diagram, so no step has edits of it.
        let source = ChangeSource::History(Vec::new(), StepDirection::Redo);
        state.document_changed(touched, is_schema_changed, source);
    }
    state.commit_live_change(touched, is_schema_changed, is_saved);
    tell_waiting(state);
}

/// Tells how much waits, when that is something else than before. While typed code was not read, nobody
/// knows whether it stays here.
pub(crate) fn tell_waiting(state: &mut CoreState) {
    let open = state.open.as_ref();
    let is_locked = open.is_some_and(|open| open.diagram.settings.locked);
    let Some(live) = &mut state.live else {
        return;
    };
    let code = &state.code;
    let has_unsent_code = !code.unsent_code().is_empty()
        && (code.is_code_held
            || is_locked
            || code.has_errors()
            || (!code.is_read() && live.told.has_unsent_code));
    let waiting = LiveWaiting {
        count: live.waiting.len(),
        has_unsent_code,
    };
    if waiting != live.told {
        live.told = waiting;
        state.emit("live.waiting", &waiting);
    }
}

/// Takes the waiting batches from `position` on out of the document and the history, newest first.
fn take_back_from(state: &mut CoreState, position: usize) -> Vec<WaitingBatch> {
    let (Some(live), Some(open)) = (&mut state.live, &mut state.open) else {
        return Vec::new();
    };
    let mut taken = live.waiting.split_off(position);
    for batch in taken.iter_mut().rev() {
        let changes = batch.run.changes.clone();
        match &mut batch.content {
            BatchContent::Operations { .. } => undo_all(changes, &mut open.diagram),
            BatchContent::Code(code) => code.taken_back = turn_back(&mut open.diagram, changes),
        }
        match &mut batch.step {
            OwnStep::Nothing => {}
            OwnStep::Applied { part, .. } => {
                batch.step_texts = state.history.texts_of(part.number);
                state.history.take_part_back(*part);
            }
            OwnStep::Turned(turn) => {
                batch.step_texts = state.history.texts_of(turn.number);
                state.history.take_turn_back(turn);
            }
        }
    }
    taken
}

/// Runs a batch again that was taken back.
fn run_taken(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    batch: &WaitingBatch,
) -> Result<LastRun, CoreFailure> {
    match &batch.content {
        BatchContent::Operations {
            operations,
            created_ids,
        } => run_own(state, environment, operations, created_ids).map(LastRun::from),
        BatchContent::Code(code) => {
            let document = state.require_editable_document_mut("dbml.edit")?;
            require_unlocked(document)?;
            // Only the server knows what the code says beside the changes of others. Until it tells,
            // what still fits is there.
            let made = revert_changes(document, &code.taken_back, RevertMode::Fields);
            Ok(LastRun {
                changes: made.map_or_else(|_| Vec::new(), |(_, changes)| changes),
                touched: batch.run.touched.clone(),
                is_schema_changed: batch.run.is_schema_changed,
                created_ids: batch.run.created_ids.clone(),
            })
        }
    }
}

/// A waiting batch on its way back onto the server's document.
enum Taken {
    /// It goes on waiting.
    Waits(Box<WaitingBatch>),
    /// It waits no longer, and only its text is still to be taken out of those behind it.
    IsGone(TextLayer),
}

/// What [`run_again`] did.
struct RanAgain {
    not_applied: Vec<NotApplied>,
    /// How the text without the unsent code changed; `None` when only comparing tells.
    difference: Option<TextEdit>,
}

/// Puts the batches back that were taken out, and gives those that cannot run any more. Adds to
/// `change` what one of them does otherwise than before. The document has the text in front of the
/// first, which `difference` made of the one there was. With `is_in_document` their changes never left
/// the document, and only the text behind them is made.
fn run_again(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    taken: Vec<Taken>,
    levels: &[Option<String>],
    mut difference: Option<TextEdit>,
    is_in_document: bool,
    change: &mut ChangeTracker,
) -> RanAgain {
    let mut not_applied = Vec::new();
    for (place, taken) in taken.into_iter().enumerate() {
        let mut batch = match taken {
            Taken::Waits(batch) => *batch,
            Taken::IsGone(layer) => {
                difference = difference_without(difference, &layer);
                continue;
            }
        };
        let old = levels.get(place).and_then(Option::as_deref);
        let old_after = levels.get(place + 1).and_then(Option::as_deref);
        let makes_text =
            batch.text.edit_of_new_text.is_some() || matches!(batch.content, BatchContent::Code(_));
        let new = makes_text.then(|| match (is_in_document && !has_text(state), old) {
            (true, Some(old)) => old.to_owned(),
            _ => text_or_shown(state),
        });
        let removes_text = batch.removes_text();
        let front = state.open.as_ref().filter(|_| removes_text);
        let front = front.and_then(|open| open.diagram.dbml_text.clone());
        if !is_in_document {
            let run = match run_taken(state, environment, &batch) {
                Ok(run) => run,
                Err(failure) => {
                    batch.run.add_to(change);
                    batch.forget_step(state);
                    difference = difference_without(difference, &batch.text);
                    // Nobody made the change that only lets the server write a text again.
                    if !batch.is_rewriting() {
                        not_applied.push(explain(state, batch, failure));
                    }
                    continue;
                }
            };
            take_in_run(&mut batch, run, change);
            batch.record_again(state);
        }
        if removes_text {
            remove_text(state, &mut batch, front);
            difference = None;
        } else {
            let texts = LayerTexts {
                old,
                old_after,
                new,
            };
            difference = move_layer(state, &mut batch, texts, difference);
        }
        if let Some(live) = &mut state.live {
            live.waiting.push(batch);
        }
    }
    RanAgain {
        not_applied,
        difference,
    }
}

/// Notes what a batch did when it ran again.
fn take_in_run(batch: &mut WaitingBatch, mut run: LastRun, change: &mut ChangeTracker) {
    if run.changes == batch.run.changes && run.created_ids == batch.run.created_ids {
        // An undo touches what its step did too, which the operation does not know.
        run.touched = std::mem::take(&mut batch.run.touched);
        run.is_schema_changed = batch.run.is_schema_changed;
    } else {
        batch.run.add_to(change);
        run.add_to(change);
        if let BatchContent::Code(code) = &mut batch.content {
            // The document does not have all of what was read any more, also when the server reads
            // the same again after a batch that takes the reason back.
            code.change = None;
        }
    }
    if let BatchContent::Operations { created_ids, .. } = &mut batch.content
        && run.created_ids.len() > created_ids.len()
    {
        created_ids.clone_from(&run.created_ids);
    }
    batch.run = run;
}

/// Says why the batch is gone, and whose change was the reason. Another tab of the same person
/// counts as somebody else, since the core does not know who works here.
fn explain(state: &CoreState, batch: WaitingBatch, failure: CoreFailure) -> NotApplied {
    let live = state.live.as_ref();
    let earlier = live.map_or(&[][..], |live| &live.earlier);
    let reason = find_reason(&failure, "", batch.base_revision, earlier);
    let is_missing = failure.code == ErrorCode::NotFound;
    // Code that a lock came before is not in the text any more, so what was typed is told.
    let typed_text = match &batch.content {
        BatchContent::Code(code) if failure.code == ErrorCode::Locked => code.typed_text(),
        _ => batch.written_text(),
    };
    let missing_id = failure
        .details
        .as_ref()
        .and_then(|details| details.get("id"));
    let missing_id = missing_id.and_then(Value::as_str).filter(|_| is_missing);
    let deleted = reason.zip(missing_id).and_then(|(reason, id)| {
        let mut deleted = live?.deleted.iter();
        let deleted = deleted.find(|deleted| deleted.revision == reason.revision)?;
        deleted.find(id).cloned()
    });
    let user_id = reason.and_then(|reason| reason.user_id.clone());
    let mut details = failure.details;
    if let Some(user_id) = user_id {
        let details = details.get_or_insert_with(Map::new);
        details.insert("user_id".to_string(), json!(user_id));
    }
    // "This diagram is locked." names nothing, and a diagram's id can be the word "diagram".
    let message = if is_missing || failure.code == ErrorCode::Locked {
        failure.message
    } else {
        with_names(state, failure.message)
    };
    NotApplied {
        deleted,
        written_text: typed_text,
        ..batch.not_applied(json!(failure.code), message, details)
    }
}

/// The message with the names of the document's objects in the place of their ids.
fn with_names(state: &CoreState, message: String) -> String {
    match &state.open {
        Some(open) => ObjectNames::of(&open.diagram).put_in(&message),
        None => message,
    }
}

/// What `live.receive` answers.
#[derive(Debug, Default, Serialize)]
pub(super) struct Received {
    /// The server's revision that the document has now.
    revision: u64,
    /// Own batches that are gone with this message.
    not_applied: Vec<NotApplied>,
    /// Whether the batch is an own one, which is confirmed with it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    is_own: bool,
    /// The number of the undo step that an expected batch became.
    #[serde(skip_serializing_if = "Option::is_none")]
    own_step: Option<u64>,
    /// The values of `replaced` in the message, in words.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    replaced: Vec<ReplacedChange>,
}

impl Received {
    fn nothing(revision: u64) -> Self {
        Self {
            revision,
            ..Self::default()
        }
    }
}

/// Takes in a batch in the server's order. A failure means that the document cannot follow the
/// server any more and has to be loaded again; it stays as it was.
pub(super) fn receive_batch(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    received: ReceivedBatch,
) -> Result<Received, CoreFailure> {
    let live = state.live.as_mut().ok_or_else(no_live_document)?;
    if received.revision <= live.revision {
        // The answer to a batch that was sent twice.
        return Ok(Received::nothing(live.revision));
    }
    if received.revision != live.revision + 1 {
        return Err(CoreFailure::with_details(
            ErrorCode::Conflict,
            "A batch before this one is missing",
            Map::from_iter([("revision".to_string(), json!(live.revision))]),
        ));
    }
    if received.operations.is_some() == received.schema_change.is_some() {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "A batch has either operations or the change that code made",
        ));
    }
    state.require_editable_document("live.receive")?;
    let mut change = ChangeTracker::new();
    let mut answer = run_received(state, environment, &received, &mut change)?;
    answer.revision = received.revision;
    if has_text(state)
        && let Some(open) = &state.open
    {
        let (touched, is_schema_changed) = (change.touched(), change.is_schema_changed());
        let code = &mut state.code;
        if !touched.is_empty() {
            code.note_live_change(&open.diagram, touched, is_schema_changed);
        }
    }
    if let Some(live) = &mut state.live {
        live.revision = received.revision;
        live.updated_at = received.updated_at;
        if received.operations.is_some() && received.code_changes.is_some() {
            // The first batch of operations writes a text that was behind again.
            if std::mem::replace(&mut live.is_text_behind, false) {
                state.code.read_again();
            }
        }
    }
    announce(state, &change);
    if received.is_code_written_again {
        tell_rewritten(state, REWRITTEN_MESSAGE);
    }
    Ok(answer)
}

/// Makes the server's edits in the document's text, or in the one an editor shows for it when typed code
/// is the first (`first_text`). Gives the edit; none when the diagram keeps no text.
fn place_server_code(
    state: &mut CoreState,
    code_changes: Option<&[TextChange]>,
    first_text: Option<String>,
) -> Result<Option<TextEdit>, CoreFailure> {
    let document = state.require_editable_document_mut("live.receive")?;
    let Some(text) = document.dbml_text.as_ref().or(first_text.as_ref()) else {
        return match code_changes {
            None | Some([]) => Ok(None),
            Some(_) => Err(changes_do_not_fit()),
        };
    };
    let Some(code_changes) = code_changes else {
        return Err(CoreFailure::new(
            ErrorCode::Unsupported,
            "The batch does not say how the DBML code changed",
        ));
    };
    let edit = TextEdit::from_changes(text, code_changes).ok_or_else(changes_do_not_fit)?;
    document.dbml_text = Some(edit.apply(text));
    Ok(Some(edit))
}

/// Runs a batch of the server's on its document.
fn run_servers_batch(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    received: &ReceivedBatch,
) -> Result<(LastRun, WrittenFields, Option<TextEdit>), CoreFailure> {
    let code_changes = received.code_changes.as_deref();
    let (run, written, placed) = if let Some(operations) = &received.operations {
        let operations = require_operations(Some(operations), "live.receive")?;
        let run = run_own(state, environment, operations, &received.created_ids)?;
        let run = LastRun::from(run);
        let placed = place_server_code(state, code_changes, None);
        // Edits of another document say nothing of the text before it.
        let placed = placed.map(|edit| edit.filter(|_| !replaces_document(operations)));
        let document = &state.require_document()?.diagram;
        let written = WrittenFields::of(document, operations, &run.changes);
        (run, written, placed)
    } else {
        let nothing = TypedChange::default();
        let change = received.schema_change.as_ref().unwrap_or(&nothing);
        let first_text = text_or_shown(state);
        let document = state.require_editable_document_mut("live.receive")?;
        let mut run = LastRun {
            touched: touched_ids(&change.schema, &document.schema),
            is_schema_changed: change.schema.is_more_than_notes(),
            created_ids: received.created_ids.clone(),
            ..LastRun::default()
        };
        if change.name.is_some() || change.description.is_some() {
            run.touched.push(document.id.clone());
        }
        run.touched.extend(change.layout.ids().cloned());
        run.changes = change.record(document);
        let written = WrittenFields::of_typed_code(document, &run.changes);
        let placed = place_server_code(state, code_changes, Some(first_text));
        (run, written, placed)
    };
    match placed {
        Ok(edit) => Ok((run, written, edit)),
        Err(failure) => {
            let document = state.require_editable_document_mut("live.receive")?;
            undo_all(run.changes, document);
            Err(failure)
        }
    }
}

/// Runs a batch from the server on the server's document and the waiting ones again behind it. An own
/// one among them waits no longer and stays a step of this history.
fn run_received(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    received: &ReceivedBatch,
    change: &mut ChangeTracker,
) -> Result<Received, CoreFailure> {
    let live = state.live.as_ref().ok_or_else(no_live_document)?;
    let mut waiting = live.waiting.iter();
    let own_position = waiting.position(|batch| batch.batch_id == received.batch_id);
    let first = live.waiting.first();
    let is_in_document =
        own_position == Some(0) && first.is_some_and(|own| own.is_confirmed_by(received));
    let before = take_text(state);
    if is_in_document {
        // It ran on this very document already, with these ids.
        let live = state.live.as_ref().ok_or_else(no_live_document)?;
        let changes = &live.waiting[0].run.changes;
        let document = &state.require_document()?.diagram;
        let replaced = describe_replaced(document, changes, &received.replaced);
        let not_applied = take_in_confirmed(state, environment, received, before, change)?;
        return Ok(Received {
            not_applied,
            is_own: true,
            replaced,
            ..Received::default()
        });
    }
    let kept_text = before.levels[0].clone();
    let mut taken = take_back_from(state, 0);
    let is_text_kept = state.live.as_ref().is_some_and(|live| live.keeps_text);
    put_text(state, kept_text.filter(|_| is_text_kept));
    let (run, written, difference) = match run_servers_batch(state, environment, received) {
        Ok(ran) => ran,
        Err(failure) => {
            // On the document they ran on before, they all run.
            put_text(state, before.levels[0].clone().filter(|_| is_text_kept));
            let taken = taken.into_iter().map(Box::new).map(Taken::Waits).collect();
            let nothing = Some(TextEdit::default());
            let levels = &before.levels;
            run_again(state, environment, taken, levels, nothing, false, change);
            put_text(state, before.shown);
            return Err(CoreFailure::new(
                ErrorCode::Internal,
                format!(
                    "A batch of the server does not run here: {}",
                    failure.message
                ),
            ));
        }
    };
    if let Some(live) = &mut state.live {
        live.keeps_text = has_text_in(&state.open);
    }
    run.add_to(change);
    let document = &state.require_document()?.diagram;
    let replaced = describe_replaced(document, &run.changes, &received.replaced);
    let is_reason = own_position.is_none() && !taken.is_empty();
    let deleted = is_reason.then(|| DeletedObjects::of(document, received.revision, &run.changes));
    let mut gone = None;
    let mut own_step = None;
    if let Some(position) = own_position {
        let mut own = taken.remove(position);
        own.run.add_to(change);
        own.run = run;
        own.record_again(state);
        gone = Some((position, own.text));
    } else {
        if let (Some(deleted), Some(live)) = (deleted, &mut state.live) {
            live.deleted.push(deleted);
            live.earlier.push(EarlierBatch {
                revision: received.revision,
                user_id: received.user_id.clone(),
                written,
            });
        }
        if let Some(label) = take_expected(state, &received.batch_id) {
            // Somebody reviewed all of it, so no part of it goes back alone.
            let entry = new_entry(&label, None, RevertMode::Whole, &run);
            own_step = Some(state.history.record_own(entry).number);
        } else if !received.is_lock_alone() {
            let user_id = received.user_id.as_ref();
            state.history.note_received(user_id, &run.touched);
        }
    }
    let mut taken: Vec<Taken> = taken.into_iter().map(Box::new).map(Taken::Waits).collect();
    if let Some((position, layer)) = gone {
        taken.insert(position, Taken::IsGone(layer));
    }
    let levels = &before.levels;
    let ran = run_again(state, environment, taken, levels, difference, false, change);
    show_text(state, before, ran.difference, Unsent::Moves);
    Ok(Received {
        not_applied: ran.not_applied,
        is_own: own_position.is_some() || own_step.is_some(),
        own_step,
        replaced,
        ..Received::default()
    })
}

fn has_text_in(open: &Option<crate::session::OpenDocument>) -> bool {
    open.as_ref()
        .is_some_and(|open| open.diagram.dbml_text.is_some())
}

/// Takes in the answer to the first waiting batch when the document has what it did: only the server's
/// edits of the text can differ from those here.
fn take_in_confirmed(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    received: &ReceivedBatch,
    before: TextBefore,
    change: &mut ChangeTracker,
) -> Result<Vec<NotApplied>, CoreFailure> {
    let live = state.live.as_ref().ok_or_else(no_live_document)?;
    let layer = &live.waiting[0].text;
    let after = before.levels[1].as_deref().filter(|_| layer.keeps_text);
    let new_text = layer.edit_of_new_text.as_ref().zip(after);
    let new_text = new_text.map(|(edit, after)| edit.taken_back().apply(after));
    let is_replaced = layer.edit_of_new_text.is_some() || (live.keeps_text && !layer.keeps_text);
    if is_replaced {
        put_text(state, new_text);
    }
    let first_text = before.levels[0]
        .clone()
        .filter(|_| received.schema_change.is_some());
    let placed = place_server_code(state, received.code_changes.as_deref(), first_text);
    let placed = match placed {
        Ok(placed) => placed.filter(|_| !is_replaced),
        Err(failure) => {
            put_text(state, before.shown);
            return Err(failure);
        }
    };
    let keeps_text = has_text(state);
    let mut taken = Vec::new();
    if let Some(live) = &mut state.live {
        live.keeps_text = keeps_text;
        let mut waiting = live.waiting.drain(..);
        taken.extend(waiting.next().map(|batch| Taken::IsGone(batch.text)));
        taken.extend(waiting.map(Box::new).map(Taken::Waits));
    }
    let levels = &before.levels;
    let ran = run_again(state, environment, taken, levels, placed, true, change);
    show_text(state, before, ran.difference, Unsent::Moves);
    Ok(ran.not_applied)
}

/// Takes an own batch out that the server refused. One that is gone already, since it did not run
/// here either, was told of then. Typed code stays with the person, and is sent again at once when only
/// its place could not be told.
pub(super) fn receive_refusal(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    refused: RefusedBatch,
) -> Result<Received, CoreFailure> {
    let live = state.live.as_ref().ok_or_else(no_live_document)?;
    let revision = live.revision;
    let mut waiting = live.waiting.iter();
    let Some(position) = waiting.position(|batch| batch.batch_id == refused.batch_id) else {
        return Ok(Received::nothing(revision));
    };
    let details = refused.details.as_ref();
    let can_be_sent_again = details.and_then(|details| details.get("can_be_sent_again"));
    if can_be_sent_again == Some(&Value::Bool(true)) && send_code_again(state, position) {
        return Ok(Received::nothing(revision));
    }
    let mut change = ChangeTracker::new();
    let before = take_text(state);
    let mut taken = take_back_from(state, position);
    let mut batch = taken.remove(0);
    let keeps_text = state.live.as_ref().is_some_and(|live| match position {
        0 => live.keeps_text,
        _ => live.waiting[position - 1].text.keeps_text,
    });
    put_text(
        state,
        before.levels[position].clone().filter(|_| keeps_text),
    );
    batch.run.add_to(&mut change);
    batch.forget_step(state);
    let is_code_kept = matches!(&batch.content, BatchContent::Code(code) if code.reverts.is_none());
    let is_sent_by_nobody = matches!(batch.step, OwnStep::Nothing) && !batch.is_lock_alone();
    if is_code_kept || is_sent_by_nobody {
        state.code.is_code_held = true;
    }
    let mut details = refused.details;
    if let Some(details) = &mut details {
        // It was, as often as that could help.
        details.remove("can_be_sent_again");
    }
    if matches!(&batch.content, BatchContent::Code(code) if code.reverts.is_some())
        && let Some(user_id) = state.history.other_of(&batch.run.touched)
    {
        // The server does not know what this editor had seen of others when it took the code back.
        let details = details.get_or_insert_with(Map::new);
        let is_known = details.contains_key("user_id");
        if !is_known {
            details.insert("user_id".to_string(), json!(user_id));
        }
    }
    let layer = std::mem::take(&mut batch.text);
    let message = with_names(state, refused.message);
    let mut not_applied = vec![NotApplied {
        is_code_kept,
        ..batch.not_applied(refused.code, message, details)
    }];
    let gone = std::iter::once(Taken::IsGone(layer));
    let taken = gone
        .chain(taken.into_iter().map(Box::new).map(Taken::Waits))
        .collect();
    let levels = &before.levels[position..];
    let nothing = keeps_text.then(TextEdit::default);
    let ran = run_again(
        state,
        environment,
        taken,
        levels,
        nothing,
        false,
        &mut change,
    );
    not_applied.extend(ran.not_applied);
    let unsent = if is_code_kept {
        Unsent::TakesIn
    } else {
        Unsent::Moves
    };
    show_text(state, before, ran.difference, unsent);
    if has_text(state)
        && let Some(open) = &state.open
    {
        let (touched, is_schema_changed) = (change.touched(), change.is_schema_changed());
        let code = &mut state.code;
        code.note_live_change(&open.diagram, touched, is_schema_changed);
        // The errors in code that stays are to be marked.
        code.read_again();
    }
    announce(state, &change);
    Ok(Received {
        revision,
        not_applied,
        ..Received::default()
    })
}
