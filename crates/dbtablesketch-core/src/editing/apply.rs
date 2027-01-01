//! Editing and history requests: `apply`, `undo` and `redo` (`09-core-interface.md`, Editing and
//! History; `editing-requests.ts` and `run-operations.ts` in the TypeScript core). A batch runs
//! all or nothing: when one operation fails, everything the batch changed so far is rolled back.

use serde_json::{Map, Value, json};

use super::change_recorder::ChangeRecorder;
use super::changes::{Change, DiagramValue};
use super::diagram_lock::{is_lock, is_lock_alone, require_runnable, run_lock_alone, without_lock};
use super::history::HistoryEntry;
use super::link_patch::patch_apply_request;
use super::revert::{RevertMode, Reverted, revert_changes, turn_back};
use crate::clipboard::ClipboardPayload;
use crate::code_mode::{ChangeSource, StepDirection};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::dialect_conversion::DialectChangeReport;
#[cfg(feature = "live")]
use crate::live::{apply_own_step, require_edit_access, turn_own_step};
use crate::model::{Diagram, Id};
use crate::operations::{
    ChangeTracker, OPERATION_TYPES, OPERATIONS, Operation, OperationContext, find_operation_in,
};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;

/// The editing requests by name, for the core's request registry.
pub const EDITING_REQUESTS: [(&str, RequestHandler); 4] = [
    ("apply", apply_request),
    ("patch.apply", patch_apply_request),
    ("undo", undo_request),
    ("redo", redo_request),
];

/// What a batch did: how to take it back, what it touched and the ids it made.
#[derive(Debug)]
pub struct BatchResult {
    /// What the batch changed, oldest first.
    pub undo_steps: Vec<Change>,
    /// The touched ids and whether the schema changed.
    pub change: ChangeTracker,
    /// Ids the core made while running the batch, in order.
    pub created_ids: Vec<Id>,
}

/// Runs the batch on the document. `make_id` makes ids for objects the core creates;
/// `replay_ids` (of somebody else's batch) hands back the ids the first run made, in order, before
/// `make_id` is asked for more. A failure rolls the batch back and carries `details.op_index`.
pub fn run_operations(
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    replay_ids: &[Id],
) -> Result<BatchResult, CoreFailure> {
    run_operations_with(
        OPERATIONS, document, operations, make_id, replay_ids, None, None,
    )
}

/// `run_operations` for a batch of a live document, in which a list position past the end is the
/// end (`OperationContext::is_live`). `after_operation` can end the batch after each operation.
#[cfg(feature = "live")]
pub(crate) fn run_live_operations(
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    replay_ids: &[Id],
    after_operation: AfterOperation<'_>,
) -> Result<BatchResult, CoreFailure> {
    run_operations_with(
        OPERATIONS,
        document,
        operations,
        make_id,
        replay_ids,
        None,
        Some(after_operation),
    )
}

/// `run_operations` whose `objects.paste` uses `prepared_paste` (see
/// `OperationContext::prepared_paste`), for a batch that is no step.
pub fn run_operations_with_paste(
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    prepared_paste: &ClipboardPayload,
) -> Result<BatchResult, CoreFailure> {
    run_operations_with(
        OPERATIONS,
        document,
        operations,
        make_id,
        &[],
        Some(prepared_paste),
        None,
    )
}

/// Sees the document and the changes of each operation once it ran. An error ends the batch, which is
/// rolled back as after an operation that fails.
pub(crate) type AfterOperation<'check> =
    &'check mut dyn FnMut(&Diagram, &[Change]) -> Result<(), CoreFailure>;

/// `run_operations` with the operation types of `registry`, so a test can reach an operation
/// of the protocol that has no registered type (every one has one in `OPERATIONS`). A batch with
/// `after_operation` is one of a live document.
pub(super) fn run_operations_with(
    registry: &[&dyn Operation],
    document: &mut Diagram,
    operations: &[Value],
    make_id: &mut dyn FnMut() -> Id,
    replay_ids: &[Id],
    prepared_paste: Option<&ClipboardPayload>,
    #[cfg_attr(not(feature = "live"), expect(unused_mut, unused_variables))]
    mut after_operation: Option<AfterOperation<'_>>,
) -> Result<BatchResult, CoreFailure> {
    let mut recorder = ChangeRecorder::new();
    let mut change = ChangeTracker::new();
    let mut created_ids: Vec<Id> = Vec::new();
    let mut new_id = || {
        let id = replay_ids
            .get(created_ids.len())
            .cloned()
            .unwrap_or_else(&mut *make_id);
        created_ids.push(id.clone());
        id
    };
    let mut outcome = Ok(());
    #[cfg(feature = "live")]
    let is_live = after_operation.is_some();
    for (position, operation) in operations.iter().enumerate() {
        #[cfg(feature = "live")]
        let change_count = recorder.change_count();
        let mut context = OperationContext {
            document: &mut *document,
            recorder: &mut recorder,
            change: &mut change,
            new_id: &mut new_id,
            prepared_paste,
            #[cfg(feature = "live")]
            is_live,
        };
        let ran = run_operation(registry, operation, &mut context);
        #[cfg(feature = "live")]
        let ran = ran.and_then(|()| match &mut after_operation {
            Some(check) => check(document, recorder.changes_after(change_count)),
            None => Ok(()),
        });
        if let Err(failure) = ran {
            outcome = Err(with_operation_position(failure, position));
            break;
        }
    }
    if let Err(failure) = outcome {
        recorder.roll_back(document);
        return Err(failure);
    }
    Ok(BatchResult {
        undo_steps: recorder.into_changes(),
        change,
        created_ids,
    })
}

/// Runs one operation through its registered type; an operation without one is `unsupported`.
fn run_operation(
    registry: &[&dyn Operation],
    operation: &Value,
    context: &mut OperationContext<'_>,
) -> Result<(), CoreFailure> {
    let no_fields = Map::new();
    let fields = operation.as_object().unwrap_or(&no_fields);
    let name = fields.get("op").and_then(Value::as_str).unwrap_or_default();
    let Some(handler) = find_operation_in(registry, name) else {
        return Err(CoreFailure::with_details(
            ErrorCode::Unsupported,
            format!("This core does not support the {name} operation yet"),
            Map::from_iter([("op".to_string(), json!(name))]),
        ));
    };
    handler.apply(fields, context)
}

/// The failure with `op_index` added to its details.
pub(super) fn with_operation_position(mut failure: CoreFailure, position: usize) -> CoreFailure {
    failure
        .details
        .get_or_insert_with(Map::new)
        .insert("op_index".to_string(), json!(position));
    failure
}

/// Checks the `ops` of `request_type`: a list of at least one operation, each with a known name.
pub(crate) fn require_operations<'payload>(
    value: Option<&'payload Value>,
    request_type: &str,
) -> Result<&'payload Vec<Value>, CoreFailure> {
    let Some(operations) = value
        .and_then(Value::as_array)
        .filter(|ops| !ops.is_empty())
    else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!("{request_type} needs a list of at least one operation in ops"),
        ));
    };
    for (position, operation) in operations.iter().enumerate() {
        let Some(name) = operation.get("op").and_then(Value::as_str) else {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidRequest,
                format!("Operation {position} has no op name"),
                Map::from_iter([("op_index".to_string(), json!(position))]),
            ));
        };
        if !OPERATION_TYPES.contains(&name) {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                format!("Unknown operation {name}"),
                Map::from_iter([
                    ("op".to_string(), json!(name)),
                    ("op_index".to_string(), json!(position)),
                ]),
            ));
        }
    }
    Ok(operations)
}

/// The step `apply_as_one_step` added: whether the issues changed, what a `dialect.change` in it
/// did and the ids it made.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppliedStep {
    /// Ids the core made for new objects, in order (the `import.apply` result's `created_ids`).
    pub created_ids: Vec<Id>,
    /// `issues_changed` of the `apply` result.
    pub issues_changed: bool,
    /// `dialect_change` of the `apply` result, left out when the batch changed no dialect.
    pub dialect_change: Option<DialectChangeReport>,
}

impl AppliedStep {
    /// What a batch gives that is no step and changes nothing but the diagram's lock, if that.
    pub(super) fn nothing() -> Self {
        Self {
            created_ids: Vec::new(),
            issues_changed: false,
            dialect_change: None,
        }
    }
}

/// Runs the operations as one undo step and announces the change. `apply`, `import.apply` and,
/// later, the other requests that edit through operations (`layout.auto`) share it.
pub fn apply_as_one_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    label: &str,
    merge_key: Option<String>,
    operations: &[Value],
) -> Result<AppliedStep, CoreFailure> {
    let batch = Batch {
        label,
        merge_key,
        operations,
        is_whole: false,
        prepared_paste: None,
        dbml_text: None,
    };
    apply_batch_as_one_step(state, environment, batch)
}

/// `apply_as_one_step` for changes that were seen as a whole: the step goes back whole or not at all,
/// as an import does.
pub(super) fn apply_whole_as_one_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    label: &str,
    operations: &[Value],
) -> Result<AppliedStep, CoreFailure> {
    let batch = Batch {
        label,
        merge_key: None,
        operations,
        is_whole: true,
        prepared_paste: None,
        dbml_text: None,
    };
    apply_batch_as_one_step(state, environment, batch)
}

/// `apply_as_one_step` for an import, whose `objects.paste` uses `prepared_paste` (see
/// `OperationContext::prepared_paste`). It goes back whole or not at all. `dbml_text` is the imported
/// text when an empty diagram takes it as its code.
pub fn apply_import_as_one_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    operations: &[Value],
    prepared_paste: &ClipboardPayload,
    dbml_text: Option<String>,
) -> Result<AppliedStep, CoreFailure> {
    let batch = Batch {
        label: "Import",
        merge_key: None,
        operations,
        is_whole: true,
        prepared_paste: Some(prepared_paste),
        dbml_text,
    };
    apply_batch_as_one_step(state, environment, batch)
}

/// Operations that become one undo step.
struct Batch<'request> {
    label: &'request str,
    merge_key: Option<String>,
    operations: &'request [Value],
    /// Whether the step goes back only whole, whatever its operations are.
    is_whole: bool,
    prepared_paste: Option<&'request ClipboardPayload>,
    dbml_text: Option<String>,
}

/// Changes the document without its DBML text, which code mode alone changes. Gives the text that a
/// document brought along when it took the place of this one.
pub(super) fn apart_from_text<Outcome>(
    document: &mut Diagram,
    change: impl FnOnce(&mut Diagram) -> Outcome,
) -> (Outcome, Option<String>) {
    let text = document.dbml_text.take();
    let outcome = change(document);
    (outcome, std::mem::replace(&mut document.dbml_text, text))
}

/// Refuses to choose the other place for relationships while the code has errors: nobody can say then
/// what stands where in it (CM-13.4). Every other setting can change.
fn refuse_unwritable_choice(state: &CoreState, operations: &[Value]) -> Result<(), CoreFailure> {
    if !state.code.has_errors() {
        return Ok(());
    }
    let settings = &state.require_document()?.diagram.settings;
    let known = json!(settings.code_relationships);
    let is_other_choice = |operation: &Value| {
        let choice = operation["set"].get("code_relationships");
        operation["op"] == "settings.update" && choice.is_some_and(|choice| *choice != known)
    };
    if operations.iter().any(is_other_choice) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            "Fix the errors in the code to change where relationships are written.",
        ));
    }
    Ok(())
}

fn apply_batch_as_one_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    batch: Batch<'_>,
) -> Result<AppliedStep, CoreFailure> {
    let Batch {
        label,
        merge_key,
        operations,
        is_whole,
        prepared_paste,
        dbml_text,
    } = batch;
    let document = &state.require_document()?.diagram;
    require_runnable(document, operations)?;
    let is_lock_alone = is_lock_alone(operations);
    if is_lock_alone && operations[0]["locked"] == document.settings.locked {
        return Ok(AppliedStep::nothing());
    }
    #[cfg(feature = "live")]
    if state.live.is_some() {
        return apply_own_step(state, environment, label, merge_key, operations, is_whole);
    }
    if is_lock_alone {
        return run_lock_alone(state, environment, operations, &[]);
    }
    refuse_unwritable_choice(state, operations)?;
    state.prepare_text_for_change();
    let document = state.require_editable_document_mut("apply")?;
    let (batch, new_text) = apart_from_text(document, |document| {
        run_operations_with(
            OPERATIONS,
            document,
            operations,
            &mut || environment.new_id(),
            &[],
            prepared_paste,
            None,
        )
    });
    let batch = batch?;
    let touched = batch.change.touched().to_vec();
    let schema_changed = batch.change.is_schema_changed();
    let dialect_change = batch.change.dialect_change().cloned();
    let is_whole = is_whole || batch.undo_steps.iter().any(Change::needs_whole_step);
    state.history.record(HistoryEntry {
        label: label.to_string(),
        merge_key,
        changes: without_lock(batch.undo_steps),
        mode: if is_whole {
            RevertMode::Whole
        } else {
            RevertMode::Fields
        },
        touched: touched.clone(),
        schema_changed,
        is_code_step: false,
        texts: Vec::new(),
        other_batch_count: 0,
        #[cfg(feature = "live")]
        number: 0,
    });
    let source = match dbml_text {
        Some(text) => ChangeSource::ImportedText(text),
        None => ChangeSource::NewStep(new_text),
    };
    let issues_changed = state.commit_change(&touched, schema_changed, source, environment);
    Ok(AppliedStep {
        created_ids: batch.created_ids,
        issues_changed,
        dialect_change,
    })
}

/// Another document that takes the place of the open one, with what differs in it.
pub(crate) struct Replacement {
    /// The document. Its DBML text is none when the one that is kept follows the change.
    pub document: Diagram,
    /// The ids for the `changed` event.
    pub touched: Vec<Id>,
    /// Whether more than places on the canvas differs.
    pub is_schema_changed: bool,
}

/// Puts a document in the place of the open one as one undo step, which goes back whole, and answers as
/// `apply` does.
pub(crate) fn replace_as_one_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    label: &str,
    replacement: Replacement,
) -> Result<Value, CoreFailure> {
    state.prepare_text_for_change();
    let document = state.require_editable_document_mut("apply")?;
    let Replacement {
        document: new_document,
        touched,
        is_schema_changed,
    } = replacement;
    let mut recorder = ChangeRecorder::new();
    let ((), new_text) = apart_from_text(document, |document| {
        let whole = DiagramValue::Whole(Some(Box::new(new_document)));
        recorder.replace_value(document, whole);
    });
    state.history.record(HistoryEntry {
        label: label.to_string(),
        merge_key: None,
        changes: recorder.into_changes(),
        mode: RevertMode::Whole,
        touched: touched.clone(),
        schema_changed: is_schema_changed,
        is_code_step: false,
        texts: Vec::new(),
        other_batch_count: 0,
        #[cfg(feature = "live")]
        number: 0,
    });
    let source = ChangeSource::NewStep(new_text);
    let issues_changed = state.commit_change(&touched, is_schema_changed, source, environment);
    let applied = AppliedStep {
        issues_changed,
        ..AppliedStep::nothing()
    };
    Ok(apply_answer(state, applied))
}

fn apply_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_editable_document("apply")?;
    let Some(label) = payload.get("label").and_then(Value::as_str) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "apply needs a label for the undo history",
        ));
    };
    let merge_key = match payload.get("merge_key") {
        Some(Value::Null) => None,
        Some(Value::String(merge_key)) => Some(merge_key.clone()),
        _ => {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                "merge_key must be a string or null",
            ));
        }
    };
    let operations = require_operations(payload.get("ops"), "apply")?;
    // What was typed belongs to the diagram that is locked.
    if operations.iter().any(is_lock) && state.code.wait_for_text() {
        return Ok(Value::Null);
    }
    let applied = apply_as_one_step(state, environment, label, merge_key, operations)?;
    Ok(apply_answer(state, applied))
}

/// The answer to `apply` and `patch.apply`.
pub(super) fn apply_answer(state: &CoreState, applied: AppliedStep) -> Value {
    let mut result = json!({
        "revision": state.revision,
        "issues_changed": applied.issues_changed,
    });
    if let Some(report) = applied.dialect_change {
        result["dialect_change"] = json!(report);
    }
    result
}

fn undo_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    turn_step(state, environment, StepDirection::Undo)
}

fn redo_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    turn_step(state, environment, StepDirection::Redo)
}

/// Takes the changes of the next step back and keeps what that did for the other direction, so a
/// redo makes again only what its undo took back.
fn turn_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    direction: StepDirection,
) -> Result<Value, CoreFailure> {
    let request_type = match direction {
        StepDirection::Undo => "undo",
        StepDirection::Redo => "redo",
    };
    state.require_changeable_document(request_type)?;
    #[cfg(feature = "live")]
    require_edit_access(state)?;
    let Some(mut entry) = state.history.take_next(direction) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!("Nothing to {request_type}"),
        ));
    };
    #[cfg(feature = "live")]
    if state.live.is_some() {
        return turn_own_step(state, environment, entry, direction);
    }
    state.prepare_text_for_change();
    let has_others = state.history.has_others_since(&entry);
    let changes = std::mem::take(&mut entry.changes);
    let is_of_whole_document = changes.iter().any(Change::is_of_whole_document);
    let document = state.require_editable_document_mut(request_type)?;
    let (turned, _) = apart_from_text(document, |document| {
        if has_others {
            return revert_changes(document, &changes, entry.mode);
        }
        // Nothing came after the changes, so there is nothing to compare.
        let reverted = Reverted {
            is_complete: true,
            ..Reverted::default()
        };
        Ok((reverted, turn_back(document, changes)))
    });
    let (reverted, changes) = match turned {
        Ok(turned) => turned,
        // The step is passed over: the next request takes the one behind it.
        Err(failure) => {
            return Err(pass_over(state, failure, &entry, is_of_whole_document));
        }
    };
    entry.changes = changes;
    let touched = entry.touched.clone();
    let (schema_changed, is_code_step) = (entry.schema_changed, entry.is_code_step);
    if !reverted.is_complete {
        // The edits of the step say more than the part that went back. The reader makes new ones,
        // now and for every later turn, since the old ones no longer lead from text to text.
        entry.texts.clear();
    }
    let source = ChangeSource::History(entry.texts.clone(), direction);
    state.history.turned(entry, direction);
    if is_code_step {
        state.commit_code_turn(&touched, schema_changed, source, environment);
    } else {
        state.commit_change(&touched, schema_changed, source, environment);
    }
    let mut result = json!({ "revision": state.revision });
    if !reverted.not_restored.is_empty() {
        let relationships = reverted.not_restored.into_iter();
        result["not_restored"] = relationships
            .map(|(id, name)| json!({ "id": id, "name": name }))
            .collect();
    }
    Ok(result)
}

/// Announces that a step left the history without a change, and adds who changed its objects since
/// to the failure (`details.user_id`), when somebody is known. Any batch keeps a step that put
/// another document in the place of this one, so there it is whoever came last. A step that goes back
/// only whole says so (`details.whole`), since the editor explains it in other words (RT-05.5).
pub(crate) fn pass_over(
    state: &mut CoreState,
    mut failure: CoreFailure,
    entry: &HistoryEntry,
    is_of_whole_document: bool,
) -> CoreFailure {
    let history_status = state.history.status();
    state.emit("history", &history_status);
    let details = failure.details.get_or_insert_with(Map::new);
    let kept_id = details
        .get("id")
        .and_then(Value::as_str)
        .map(str::to_string);
    let user_id = if is_of_whole_document {
        state.history.last_other()
    } else {
        state.history.other_of(kept_id.iter().chain(&entry.touched))
    };
    if let Some(user_id) = user_id {
        details.insert("user_id".to_string(), json!(user_id));
    }
    if entry.mode == RevertMode::Whole {
        let whole = if is_of_whole_document {
            "diagram"
        } else {
            "step"
        };
        details.insert("whole".to_string(), json!(whole));
    }
    failure
}
