//! The editor's half of live editing (D26, The order): the open document is the server's with this
//! person's own batches on top that the server has not confirmed. They run at once. When a batch of
//! somebody else comes in, they are taken back, the other one runs and they run again, so without
//! them the document always is the server's, byte for byte.
//!
//! Every batch runs through [`run_batch`], as on the server, and an undo runs as the
//! `changes.revert` that is sent: another way to the same end could differ from what the others get.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use super::live_document::run_batch;
use super::same_moment::{EarlierBatch, find_reason};
use super::written_fields::WrittenFields;
use crate::code_mode::{ChangeSource, StepDirection};
use crate::core::CoreEnvironment;
use crate::editing::{
    AppliedStep, BatchResult, Change, DocumentObject, HistoryEntry, ObjectChange, OwnPart, OwnTurn,
    RevertMode, pass_over, require_operations, turn_back, undo_all, write_changes,
};
use crate::file_format::write_compact_json;
use crate::model::{Diagram, Id};
use crate::operations::ChangeTracker;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;

/// The open document as a live one.
#[derive(Debug)]
pub struct LiveSession {
    /// The revision of the last batch from the server.
    revision: u64,
    /// The time of that batch.
    updated_at: String,
    /// Whether the person's level lets them change the diagram.
    can_edit: bool,
    /// Whether own batches go out as they are made. If not, they wait for the next `live.start`.
    is_connected: bool,
    /// Own batches that the server has not confirmed, oldest first. The document has them all.
    waiting: Vec<WaitingBatch>,
    /// What others did since the first waiting batch was made, in the server's order.
    earlier: Vec<EarlierBatch>,
}

/// An own batch, which was sent or will be.
#[derive(Debug)]
struct WaitingBatch {
    batch_id: Id,
    /// The last revision received when it was made.
    base_revision: u64,
    operations: Vec<Value>,
    /// The ids for its new objects. A run that needs more adds them.
    created_ids: Vec<Id>,
    /// The time it was made here, until the server gives its own.
    updated_at: String,
    label: String,
    step: OwnStep,
    run: LastRun,
}

/// What a batch did to the undo history.
#[derive(Debug)]
enum OwnStep {
    Applied {
        part: OwnPart,
        merge_key: Option<String>,
        mode: RevertMode,
    },
    Turned(OwnTurn),
}

/// What the last run of a batch did to the document as it is now.
#[derive(Debug, PartialEq)]
struct LastRun {
    changes: Vec<Change>,
    touched: Vec<Id>,
    is_schema_changed: bool,
    created_ids: Vec<Id>,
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
    /// One sentence for people.
    pub message: String,
    /// The details of the failure, with `user_id` when somebody else's change is the reason.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Map<String, Value>>,
}

/// The server's `batch` message, without what only the editor's own code reads.
#[derive(Debug, Deserialize)]
pub(super) struct ReceivedBatch {
    revision: u64,
    batch_id: Id,
    user_id: Option<Id>,
    operations: Option<Value>,
    #[serde(default)]
    created_ids: Vec<Id>,
    updated_at: String,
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
    fn message(&self) -> Value {
        json!({ "message": {
            "type": "batch",
            "batch_id": self.batch_id,
            "base_revision": self.base_revision,
            "created_ids": self.created_ids,
            "operations": self.operations,
        } })
    }

    /// Puts what the batch did when it ran again in the undo history.
    fn record_again(&mut self, state: &mut CoreState) {
        match &mut self.step {
            OwnStep::Applied {
                part,
                merge_key,
                mode,
            } => {
                let entry = new_entry(&self.label, merge_key.clone(), *mode, &self.run);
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
    fn forget_step(&self, state: &mut CoreState) {
        if let OwnStep::Turned(turn) = &self.step {
            state.history.take_numbered(turn.number, turn.direction);
        }
    }
}

fn new_entry(
    label: &str,
    merge_key: Option<String>,
    mode: RevertMode,
    run: &LastRun,
) -> HistoryEntry {
    HistoryEntry {
        label: label.to_string(),
        merge_key,
        changes: run.changes.clone(),
        mode,
        touched: run.touched.clone(),
        schema_changed: run.is_schema_changed,
        is_code_step: false,
        texts: Vec::new(),
        other_batch_count: 0,
        number: 0,
    }
}

fn no_live_document() -> CoreFailure {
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
            let messages: Vec<Value> = live.waiting.iter().map(WaitingBatch::message).collect();
            for message in &messages {
                state.emit("live.send", message);
            }
        }
        return Ok(());
    }
    if has_text {
        // The reader changes a text that does not say what the diagram has, which nobody else gets.
        state.code = state.code.next_session();
    }
    state.live = Some(LiveSession {
        revision,
        updated_at,
        can_edit,
        is_connected: true,
        waiting: Vec::new(),
        earlier: Vec::new(),
    });
    state.mark_saved();
    Ok(())
}

/// Sends nothing any more. The document and what waits stay.
pub(super) fn stop(state: &mut CoreState) {
    if let Some(live) = &mut state.live {
        live.is_connected = false;
    }
}

/// Runs operations of this person's on the document as it is.
fn run_own(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    operations: &[Value],
    created_ids: &[Id],
) -> Result<BatchResult, CoreFailure> {
    let document = state.require_editable_document_mut("apply")?;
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
    is_import: bool,
) -> Result<AppliedStep, CoreFailure> {
    require_edit_access(state)?;
    let result = run_own(state, environment, operations, &[])?;
    let dialect_change = result.change.dialect_change().cloned();
    let run = LastRun::from(result);
    let created_ids = run.created_ids.clone();
    let mode = if is_import || run.changes.iter().any(Change::needs_whole_step) {
        RevertMode::Whole
    } else {
        RevertMode::Fields
    };
    let entry = new_entry(label, merge_key.clone(), mode, &run);
    let step = OwnStep::Applied {
        part: state.history.record_own(entry),
        merge_key,
        mode,
    };
    let own = OwnBatch {
        label: label.to_string(),
        operations: operations.to_vec(),
        step,
        run,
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
    let has_others = state.history.has_others_since(&entry);
    let is_of_whole_document = entry.changes.iter().any(Change::is_of_whole_document);
    let operation = turning_operation(&state.require_document()?.diagram, &entry, has_others);
    let turned = operation.and_then(|operation| {
        let operations = vec![operation];
        let result = run_own(state, environment, &operations, &[])?;
        Ok((operations, result))
    });
    let (operations, result) = match turned {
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
        operations,
        step: OwnStep::Turned(turn),
        run,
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
fn relationships_left_away(document: &Diagram, changes: &[Change]) -> Vec<Value> {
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
struct OwnBatch {
    label: String,
    operations: Vec<Value>,
    step: OwnStep,
    run: LastRun,
}

/// Puts the batch behind the waiting ones, announces its change and sends it. Gives whether the
/// issues changed.
fn wait_for_server(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    own: OwnBatch,
) -> Result<bool, CoreFailure> {
    let mut change = ChangeTracker::new();
    own.run.add_to(&mut change);
    let live = state.live.as_mut().ok_or_else(no_live_document)?;
    let batch = WaitingBatch {
        batch_id: environment.new_id(),
        base_revision: live.revision,
        operations: own.operations,
        created_ids: own.run.created_ids.clone(),
        updated_at: environment.now_text(),
        label: own.label,
        step: own.step,
        run: own.run,
    };
    let message = live.is_connected.then(|| batch.message());
    live.waiting.push(batch);
    let count_before = live.waiting.len() - 1;
    announce(state, &change, count_before);
    if let Some(message) = message {
        state.emit("live.send", &message);
    }
    Ok(state.announce_issues())
}

/// Announces what changed: one `changed` for all of it, and how many batches wait when that is not
/// `count_before`. The document gets the time of its last batch.
fn announce(state: &mut CoreState, change: &ChangeTracker, count_before: usize) {
    let (Some(live), Some(open)) = (&mut state.live, &mut state.open) else {
        return;
    };
    let last = live.waiting.last();
    let updated_at = last.map_or(&live.updated_at, |batch| &batch.updated_at);
    open.diagram.meta.updated_at.clone_from(updated_at);
    let has_text = open.diagram.dbml_text.is_some();
    let count = live.waiting.len();
    // What the oldest waiting batch was made on top of is the reason for nothing any more.
    let known_revision = live
        .waiting
        .first()
        .map_or(u64::MAX, |batch| batch.base_revision);
    live.earlier.retain(|batch| batch.revision > known_revision);
    let touched = change.touched();
    let is_schema_changed = change.is_schema_changed();
    if !touched.is_empty() {
        if has_text {
            // Another document brought it. The text is not edited here (D3 of the live-server plan).
            state.code = state.code.next_session();
        } else {
            // The text an editor shows is written from the diagram, so no step has edits of it.
            let source = ChangeSource::History(Vec::new(), StepDirection::Redo);
            state.document_changed(touched, is_schema_changed, source);
        }
    }
    state.commit_live_change(touched, is_schema_changed, count == 0);
    if count != count_before {
        state.emit("live.waiting", &json!({ "count": count }));
    }
}

/// Takes the waiting batches from `position` on out of the document and the history, newest first.
fn take_back_from(state: &mut CoreState, position: usize) -> Vec<WaitingBatch> {
    let (Some(live), Some(open)) = (&mut state.live, &mut state.open) else {
        return Vec::new();
    };
    let mut taken = live.waiting.split_off(position);
    for batch in taken.iter_mut().rev() {
        undo_all(batch.run.changes.clone(), &mut open.diagram);
        match &mut batch.step {
            OwnStep::Applied { part, .. } => state.history.take_part_back(*part),
            OwnStep::Turned(turn) => state.history.take_turn_back(turn),
        }
    }
    taken
}

/// Runs the batches again that were taken back, and gives those that cannot any more. Adds to
/// `change` what one of them does otherwise than before.
fn run_again(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    taken: Vec<WaitingBatch>,
    change: &mut ChangeTracker,
) -> Vec<NotApplied> {
    let mut not_applied = Vec::new();
    for mut batch in taken {
        match run_own(state, environment, &batch.operations, &batch.created_ids) {
            Ok(result) => {
                let mut run = LastRun::from(result);
                if run.changes == batch.run.changes && run.created_ids == batch.run.created_ids {
                    // An undo touches what its step did too, which the operation does not know.
                    run.touched = std::mem::take(&mut batch.run.touched);
                    run.is_schema_changed = batch.run.is_schema_changed;
                } else {
                    batch.run.add_to(change);
                    run.add_to(change);
                }
                if run.created_ids.len() > batch.created_ids.len() {
                    batch.created_ids.clone_from(&run.created_ids);
                }
                batch.run = run;
                batch.record_again(state);
                if let Some(live) = &mut state.live {
                    live.waiting.push(batch);
                }
            }
            Err(failure) => {
                batch.run.add_to(change);
                batch.forget_step(state);
                let earlier = state.live.as_ref().map_or(&[][..], |live| &live.earlier);
                not_applied.push(explain(batch, failure, earlier));
            }
        }
    }
    not_applied
}

/// Says why the batch is gone, and whose change was the reason. Another tab of the same person
/// counts as somebody else, since the core does not know who works here.
fn explain(batch: WaitingBatch, failure: CoreFailure, earlier: &[EarlierBatch]) -> NotApplied {
    let reason = find_reason(&failure, "", batch.base_revision, earlier);
    let user_id = reason.and_then(|reason| reason.user_id.clone());
    let mut details = failure.details;
    if let Some(user_id) = user_id {
        let details = details.get_or_insert_with(Map::new);
        details.insert("user_id".to_string(), json!(user_id));
    }
    NotApplied {
        batch_id: batch.batch_id,
        label: batch.label,
        code: json!(failure.code),
        message: failure.message,
        details,
    }
}

/// What `live.receive` answers.
#[derive(Debug, Default, Serialize)]
pub(super) struct Received {
    /// The server's revision that the document has now.
    revision: u64,
    /// Own batches that are gone with this message.
    not_applied: Vec<NotApplied>,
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
        return Ok(Received {
            revision: live.revision,
            not_applied: Vec::new(),
        });
    }
    if received.revision != live.revision + 1 {
        return Err(CoreFailure::with_details(
            ErrorCode::Conflict,
            "A batch before this one is missing",
            Map::from_iter([("revision".to_string(), json!(live.revision))]),
        ));
    }
    let count_before = live.waiting.len();
    let own_position = live
        .waiting
        .iter()
        .position(|batch| batch.batch_id == received.batch_id);
    let mut change = ChangeTracker::new();
    let mut not_applied = Vec::new();
    if own_position == Some(0) && live.waiting[0].run.created_ids == received.created_ids {
        // It ran on this very document already, with these ids.
        live.waiting.remove(0);
    } else {
        not_applied = run_received(state, environment, &received, own_position, &mut change)?;
    }
    if let Some(live) = &mut state.live {
        live.revision = received.revision;
        live.updated_at = received.updated_at;
    }
    announce(state, &change, count_before);
    Ok(Received {
        revision: received.revision,
        not_applied,
    })
}

/// Runs a batch from the server on the server's document and the waiting ones again behind it. One
/// at `own_position` among them waits no longer and stays a step of this history.
fn run_received(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    received: &ReceivedBatch,
    own_position: Option<usize>,
    change: &mut ChangeTracker,
) -> Result<Vec<NotApplied>, CoreFailure> {
    let Some(operations) = &received.operations else {
        return Err(CoreFailure::new(
            ErrorCode::Unsupported,
            "Live editing does not support a change of the code yet",
        ));
    };
    let operations = require_operations(Some(operations), "live.receive")?;
    state.require_editable_document("live.receive")?;
    let mut taken = take_back_from(state, 0);
    let result = match run_own(state, environment, operations, &received.created_ids) {
        Ok(result) => result,
        Err(failure) => {
            // On the document they ran on before, they all run.
            run_again(state, environment, taken, change);
            return Err(CoreFailure::new(
                ErrorCode::Internal,
                format!(
                    "A batch of the server does not run here: {}",
                    failure.message
                ),
            ));
        }
    };
    if let Some(position) = own_position {
        let mut own = taken.remove(position);
        let run = LastRun::from(result);
        own.run.add_to(change);
        run.add_to(change);
        own.run = run;
        own.record_again(state);
    } else {
        let is_reason_needed = !taken.is_empty();
        if let (true, Some(live), Some(open)) = (is_reason_needed, &mut state.live, &state.open) {
            live.earlier.push(EarlierBatch {
                revision: received.revision,
                user_id: received.user_id.clone(),
                written: WrittenFields::of(&open.diagram, operations, &result.undo_steps),
            });
        }
        let run = LastRun::from(result);
        run.add_to(change);
        let user_id = received.user_id.as_ref();
        state.history.note_received(user_id, &run.touched);
    }
    Ok(run_again(state, environment, taken, change))
}

/// Takes an own batch out that the server refused. One that is gone already, since it did not run
/// here either, was told of then.
pub(super) fn receive_refusal(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    refused: RefusedBatch,
) -> Result<Received, CoreFailure> {
    let live = state.live.as_ref().ok_or_else(no_live_document)?;
    let revision = live.revision;
    let count_before = live.waiting.len();
    let mut waiting = live.waiting.iter();
    let Some(position) = waiting.position(|batch| batch.batch_id == refused.batch_id) else {
        return Ok(Received {
            revision,
            not_applied: Vec::new(),
        });
    };
    let mut change = ChangeTracker::new();
    let mut taken = take_back_from(state, position);
    let batch = taken.remove(0);
    batch.run.add_to(&mut change);
    batch.forget_step(state);
    let mut not_applied = vec![NotApplied {
        batch_id: batch.batch_id,
        label: batch.label,
        code: refused.code,
        message: refused.message,
        details: refused.details,
    }];
    not_applied.extend(run_again(state, environment, taken, &mut change));
    announce(state, &change, count_before);
    Ok(Received {
        revision,
        not_applied,
    })
}
