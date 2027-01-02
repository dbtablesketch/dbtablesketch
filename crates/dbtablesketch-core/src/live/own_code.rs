//! Code that this person typed in a live document, and its undo (RT-06.1, RT-06.2, RT-06.7). What reads
//! without errors is sent as a batch of `code_changes`; everything else stays in the text, unsent.
//!
//! An undo of typed code sends such a batch too: the edit that takes one's own characters back, with
//! the changes of the step as `reverts`. The server judges it by the text it makes, as typed code, and
//! takes from `reverts` only what no text says: ids, places on the canvas, sample data.

use serde_json::{Value, json};

use super::created_objects::name_created_objects;
use super::live_code_session::{
    CannotTurn, TextBefore, TextLayer, TurnedCode, Unsent, own_waiting, put_text, show_text,
    take_text, turn_code, typed_over,
};
use super::live_session::{
    BatchContent, LastRun, OwnBatch, OwnStep, forget_code_step, new_entry, no_live_document,
    relationships_left_away, wait_for_server,
};
use super::typed_code::{CreatedObject, OwnWaiting, TypedChange};
use crate::code_mode::{DocumentChange, StepDirection, TextEdit, touched_ids};
use crate::core::CoreEnvironment;
use crate::editing::{Change, HistoryEntry, RevertMode, pass_over, revert_changes, write_changes};
use crate::model::Id;
use crate::protocol::{CoreFailure, TextChange};
use crate::session::CoreState;

/// The name of an undo step of typed code.
const STEP_LABEL: &str = "Edit code";

/// The name of the change that lets the server write a text again that is behind its diagram.
const REWRITE_LABEL: &str = "Write code again";

/// What a batch of typed code sends, and what it made here.
#[derive(Debug, Default)]
pub(super) struct TypedCode {
    /// Placed in the text of the batch's `base_revision` with `own_waiting` made.
    code_changes: Vec<TextChange>,
    own_waiting: Vec<OwnWaiting>,
    created_objects: Vec<CreatedObject>,
    /// For an undo or a redo, what the step changed, as `changes.revert` takes it.
    pub(super) reverts: Option<Value>,
    /// What the code was read as here, while the document has all of it; `None` for an undo or a
    /// redo, which reads nothing.
    pub(super) change: Option<TypedChange>,
    /// What took its changes out of the document, while they are out of it.
    pub(super) taken_back: Vec<Change>,
}

impl TypedCode {
    /// The longest text that the person typed in it; none for an undo or a redo.
    pub(super) fn typed_text(&self) -> Option<String> {
        let changes = self.code_changes.iter().filter(|_| self.reverts.is_none());
        let texts = changes.map(|change| change.insert.trim());
        let texts = texts.filter(|text| !text.is_empty());
        texts.max_by_key(|text| text.len()).map(str::to_owned)
    }

    /// Its part of the `batch` message.
    pub(super) fn fields(&self) -> Value {
        let mut fields = json!({
            "code_changes": self.code_changes,
            "own_waiting": self.own_waiting,
            "created_objects": self.created_objects,
        });
        if let Some(reverts) = &self.reverts {
            fields["reverts"] = reverts.clone();
        }
        fields
    }
}

/// The text without the unsent code and what the waiting batches did to it, for a batch behind them.
fn waiting_before(state: &CoreState, before: &TextBefore) -> Vec<OwnWaiting> {
    let waiting = state.live.as_ref().map_or(&[][..], |live| &live.waiting);
    own_waiting(waiting, before, waiting.len())
}

/// Makes what the first `edit_count` edits say one batch. `change` is what the reader found, and
/// `created_ids` are the ids it was given. Code that changes nothing in the diagram, such as a comment,
/// is sent too, but is no undo step.
pub(crate) fn send_typed_code(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    change: DocumentChange,
    created_ids: &[Id],
    edit_count: usize,
) {
    let Some(live) = &state.live else {
        return;
    };
    let is_text_behind = live.is_text_behind;
    if state.code.is_code_held || !live.can_edit() || state.is_code_stopped_by_lock() {
        return;
    }
    if is_text_behind {
        ask_for_text(state, environment);
        return;
    }
    let edit = state.code.first_unsent(edit_count);
    let before = take_text(state);
    if edit.is_empty() && change == DocumentChange::default() {
        // It was typed and taken away again.
        state.code.take_code_without_step(edit_count);
        let is_kept = live_keeps_text(state) || !state.code.unsent_code().is_empty();
        let shown = before.shown;
        let after = shown.clone().filter(|_| is_kept);
        put_text(state, after.clone());
        if after.is_none() {
            state.show_live_text(shown, None, &TextEdit::default());
        }
        let live = state.live.as_ref();
        if live.is_some_and(|live| live.has_everything_sent(&state.code)) {
            state.mark_saved();
        }
        return;
    }
    let own_waiting = waiting_before(state, &before);
    let code_changes = edit.to_changes(before.top());
    let Some(open) = &mut state.open else {
        return;
    };
    let document = &mut open.diagram;
    let created_objects = name_created_objects(&change.schema, document, created_ids);
    let mut touched = touched_ids(&change.schema, &document.schema);
    if change.name.is_some() || change.description.is_some() {
        touched.push(document.id.clone());
    }
    let mut change = TypedChange {
        schema: change.schema,
        name: change.name,
        description: change.description,
        ..TypedChange::default()
    };
    // The server gives new objects their places by the same rule, so they stay where they are.
    let changes = change.record_with_places(document);
    document.dbml_text.clone_from(&before.shown);
    state.code.note_read_document(document);
    let run = LastRun {
        is_schema_changed: change.schema.is_more_than_notes(),
        created_ids: created_objects.iter().map(|one| one.id.clone()).collect(),
        touched,
        changes,
    };
    let step = if run.changes.is_empty() {
        state.code.take_code_without_step(edit_count);
        OwnStep::Nothing
    } else {
        let mut entry = new_entry(STEP_LABEL, None, RevertMode::Fields, &run);
        entry.is_code_step = true;
        entry.texts = vec![state.code.take_code_step(edit_count)];
        OwnStep::Applied {
            part: state.history.record_own(entry),
            merge_key: None,
            mode: RevertMode::Fields,
            is_code: true,
        }
    };
    let own = OwnBatch {
        label: STEP_LABEL.to_string(),
        content: BatchContent::Code(Box::new(TypedCode {
            code_changes,
            own_waiting,
            created_objects,
            change: Some(change),
            ..TypedCode::default()
        })),
        step,
        run,
        text: TextLayer {
            edit,
            keeps_text: true,
            is_settled: true,
            ..TextLayer::default()
        },
    };
    // It fails only without a live document.
    let _ = wait_for_server(state, environment, own);
}

fn live_keeps_text(state: &CoreState) -> bool {
    state.live.as_ref().is_some_and(|live| {
        let last = live.waiting.last();
        last.map_or(live.keeps_text, |batch| batch.text.keeps_text)
    })
}

/// Notes that the server's text says something else than its diagram, and has it written again when this
/// person may change the diagram.
pub(crate) fn note_text_behind(state: &mut CoreState, environment: &mut dyn CoreEnvironment) {
    let Some(live) = &mut state.live else {
        return;
    };
    live.is_text_behind = true;
    // The batch that unlocks a diagram does it too.
    if live.can_edit() && !state.is_code_stopped_by_lock() {
        ask_for_text(state, environment);
    }
}

/// Sends a change of nothing: the server writes a text that is behind again with any change of the
/// diagram, and takes no code before.
fn ask_for_text(state: &mut CoreState, environment: &mut dyn CoreEnvironment) {
    let waiting = state.live.iter().flat_map(|live| &live.waiting);
    let mut operations = waiting.map(|batch| &batch.content);
    if operations.any(|content| matches!(content, BatchContent::Operations { .. })) {
        // Any change of the diagram does it.
        return;
    }
    let own = OwnBatch {
        label: REWRITE_LABEL.to_string(),
        content: BatchContent::Operations {
            operations: vec![json!({ "op": "settings.update", "set": {} })],
            created_ids: Vec::new(),
        },
        step: OwnStep::Nothing,
        run: LastRun::default(),
        text: TextLayer {
            keeps_text: true,
            ..TextLayer::default()
        },
    };
    // It fails only without a live document.
    let _ = wait_for_server(state, environment, own);
}

/// Undoes or redoes a step of typed code, which was taken off its stack. Gives the entry back when it is
/// no such step, or when nobody can tell any more where its characters are: then its changes go back as
/// those of any other step.
pub(super) fn turn_own_code(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    mut entry: HistoryEntry,
    direction: StepDirection,
) -> Result<Result<Value, CoreFailure>, Box<HistoryEntry>> {
    let step = entry.texts.last().filter(|_| entry.is_code_step);
    let step = step.cloned();
    let Some(text_step) = step.as_ref().and_then(|text| text.step.as_ref()) else {
        return Err(Box::new(entry));
    };
    if !live_keeps_text(state) {
        return Err(Box::new(entry));
    }
    let before = take_text(state);
    let TurnedCode { edit, since } = match turn_code(state, text_step, direction, before.top()) {
        Ok(turned) => turned,
        Err(CannotTurn::HasNoPlace) => {
            put_text(state, before.shown);
            entry.texts.clear();
            return Err(Box::new(entry));
        }
        Err(CannotTurn::IsTypedOver) if !state.history.has_others_since(&entry) => {
            // A comment of one's own, which is no step, stands in the way.
            put_text(state, before.shown);
            for text in std::mem::take(&mut entry.texts) {
                forget_code_step(state, &text);
            }
            return Err(Box::new(entry));
        }
        Err(CannotTurn::IsTypedOver) => {
            put_text(state, before.shown);
            return Ok(Err(pass_code_over(state, typed_over(), &entry)));
        }
    };
    let Some(open) = &mut state.open else {
        return Ok(Err(no_live_document()));
    };
    let document = &mut open.diagram;
    let reverts = write_changes(document, &entry.changes);
    let made = revert_changes(document, &entry.changes, entry.mode);
    let changes = match made {
        Ok((_, changes)) => changes,
        // Only characters are left to take back.
        Err(_) if !edit.is_empty() => Vec::new(),
        Err(failure) => {
            put_text(state, before.shown);
            return Ok(Err(pass_code_over(state, failure, &entry)));
        }
    };
    let not_restored = relationships_left_away(document, &entry.changes);
    document.dbml_text = Some(edit.apply(before.top()));
    let code_changes = edit.to_changes(before.top());
    let own_waiting = waiting_before(state, &before);
    let has_others = state.history.has_others_since(&entry);
    let run = LastRun {
        changes: changes.clone(),
        touched: entry.touched.clone(),
        is_schema_changed: entry.schema_changed,
        created_ids: Vec::new(),
    };
    // It notes the edit as one beside the steps, which is what the turn starts from.
    show_text(state, before, Some(edit.clone()), Unsent::Moves);
    state.code.note_turned_step(text_step, direction, &since);
    let label = entry.label.clone();
    let turn = state.history.turn_own(entry, direction, changes);
    let own = OwnBatch {
        label,
        content: BatchContent::Code(Box::new(TypedCode {
            code_changes,
            own_waiting,
            reverts: reverts.map(|changes| json!({ "mode": "fields", "changes": changes })),
            ..TypedCode::default()
        })),
        step: OwnStep::Turned(turn),
        run,
        text: TextLayer {
            edit,
            keeps_text: true,
            // What somebody else changed can stay in the diagram and not in the text, or the other
            // way around, until the server has read it.
            is_settled: !has_others,
            ..TextLayer::default()
        },
    };
    if let Err(failure) = wait_for_server(state, environment, own) {
        return Ok(Err(failure));
    }
    let mut answer = json!({ "revision": state.revision });
    if !not_restored.is_empty() {
        answer["not_restored"] = json!(not_restored);
    }
    Ok(Ok(answer))
}

/// Passes a step of typed code over. Its characters stay in the text as any others.
fn pass_code_over(
    state: &mut CoreState,
    failure: CoreFailure,
    entry: &HistoryEntry,
) -> CoreFailure {
    for text in &entry.texts {
        forget_code_step(state, text);
    }
    pass_over(state, failure, entry, false)
}

/// Sends the code of the waiting batch at `position` once more, placed in the text of now: the server
/// could not tell where it belongs. The person hears nothing of it. False, with nothing sent, when it
/// would be the same as the last time: no batch came in since and none before it went, so the server
/// would refuse it for ever.
pub(super) fn send_code_again(state: &mut CoreState, position: usize) -> bool {
    let is_same_as_before = state.live.as_ref().is_none_or(|live| {
        let Some(batch) = live.waiting.get(position) else {
            return true;
        };
        let BatchContent::Code(code) = &batch.content else {
            return true;
        };
        let waiting = live.waiting.iter().take(position);
        let sent_behind = code.own_waiting.iter().map(|own| &own.batch_id);
        batch.base_revision == live.revision && waiting.map(|batch| &batch.batch_id).eq(sent_behind)
    });
    if is_same_as_before {
        return false;
    }
    let before = take_text(state);
    if let Some(live) = &mut state.live {
        let own_waiting = own_waiting(&live.waiting, &before, position);
        let (revision, is_connected) = (live.revision, live.is_connected);
        if let Some(batch) = live.waiting.get_mut(position)
            && let BatchContent::Code(code) = &mut batch.content
        {
            let text = before.levels[position].as_deref().unwrap_or_default();
            code.code_changes = batch.text.edit.to_changes(text);
            code.own_waiting = own_waiting;
            batch.base_revision = revision;
            let message = batch.message();
            if is_connected {
                state.emit("live.send", &message);
            }
        }
    }
    put_text(state, before.shown);
    true
}
