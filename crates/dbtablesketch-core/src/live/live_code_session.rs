//! The DBML text in the editor of a live document (D26, Code). It is the server's text with an edit of
//! each waiting batch on top ([`TextLayer`]), and above them the code that no batch has yet, since it
//! has errors or was not read. A batch of somebody else's changes the text at the bottom, and
//! everything above is moved behind it by the rules the server moves typed code by.
//!
//! What an own batch does to the text here is only for the person to see at once: the edits that come
//! with the confirmed batch take its place. A change on the canvas gets none before that, unless there
//! is no connection; no typed code is read until the text says what the diagram has.

use super::live_session::{BatchContent, WaitingBatch};
use super::moved_code::{move_behind, move_in_front};
use super::typed_code::OwnWaiting;
use crate::code_mode::{StepDirection, TextEdit, TextStep, shown_text};
use crate::model::Diagram;
use crate::protocol::{CoreFailure, ErrorCode, TextChange};
use crate::session::CoreState;

/// What a waiting batch does to the text.
#[derive(Debug, Clone, Default)]
pub(super) struct TextLayer {
    /// Its edit of the text before it: of the one an editor shows when the diagram keeps none.
    pub edit: TextEdit,
    /// Whether the diagram keeps a text after it.
    pub keeps_text: bool,
    /// Whether the text says what the batch did. If not, the server's edits do once they are here.
    pub is_settled: bool,
    /// Of a batch with another document: how the text it brought was changed to follow it.
    pub edit_of_new_text: Option<TextEdit>,
    /// Of a batch with another document that has no text: the one in front of it.
    pub removed_text: Option<String>,
}

/// The text before a request changes it. The document has the server's meanwhile, or the one without
/// the unsent code.
#[derive(Debug, Default)]
pub(super) struct TextBefore {
    /// The text as an editor has it; `None` when the diagram keeps none and nobody typed.
    pub shown: Option<String>,
    /// The typed code in it that no batch has.
    pub unsent: TextEdit,
    /// The text in front of each waiting batch and the one behind the last. `None` where the diagram
    /// keeps none and nothing was typed in it.
    pub levels: Vec<Option<String>>,
}

impl TextBefore {
    /// The text without the unsent code.
    pub fn top(&self) -> &str {
        self.levels
            .last()
            .and_then(Option::as_deref)
            .unwrap_or_default()
    }
}

/// An edit and another one of the same text, each behind the other.
pub(super) struct Crossed {
    /// The later edit, behind the earlier one.
    pub edit: TextEdit,
    /// The earlier edit, behind the later one.
    pub over: TextEdit,
    /// Whether the server would move the later edit to the same place.
    pub is_sure: bool,
}

/// Moves `edit` behind `earlier`; both are edits of `text`. Where both put other text in one place,
/// that of `edit` stays, since a person sees it as their own.
pub(super) fn cross(text: &str, edit: &TextEdit, earlier: &TextEdit) -> Crossed {
    if edit.is_empty() || earlier.is_empty() {
        return Crossed {
            edit: edit.clone(),
            over: earlier.clone(),
            is_sure: true,
        };
    }
    let moved = move_in_front(&earlier.to_changes(text), &edit.to_changes(text));
    let moved = moved.and_then(|changes| TextEdit::from_changes(&edit.apply(text), &changes));
    let is_sure = moved.is_some();
    let over = moved.unwrap_or_else(|| earlier.after_where_free(edit));
    Crossed {
        edit: earlier.taken_back().then(edit).then(&over),
        over,
        is_sure,
    }
}

fn document(state: &mut CoreState) -> Option<&mut Diagram> {
    state.open.as_mut().map(|open| &mut open.diagram)
}

/// Puts `text` in the document, without telling anybody.
pub(super) fn put_text(state: &mut CoreState, text: Option<String>) {
    if let Some(document) = document(state) {
        document.dbml_text = text;
    }
}

/// The text that the document has, or the one an editor shows for it.
pub(super) fn text_or_shown(state: &CoreState) -> String {
    let document = state.open.as_ref().map(|open| &open.diagram);
    document.map_or_else(String::new, |document| {
        let kept = document.dbml_text.clone();
        kept.unwrap_or_else(|| shown_text(document))
    })
}

/// Takes the text apart. The document keeps the server's.
pub(super) fn take_text(state: &mut CoreState) -> TextBefore {
    let unsent = state.code.unsent_code();
    let (Some(live), Some(open)) = (&state.live, &mut state.open) else {
        return TextBefore::default();
    };
    let count = live.waiting.len();
    let mut levels: Vec<Option<String>> = vec![None; count + 1];
    let shown = open.diagram.dbml_text.take();
    if let Some(shown) = &shown {
        levels[count] = Some(match unsent.is_empty() {
            true => shown.clone(),
            false => unsent.taken_back().apply(shown),
        });
    }
    for (place, batch) in live.waiting.iter().enumerate().rev() {
        let layer = &batch.text;
        levels[place] = match &levels[place + 1] {
            Some(text) if layer.keeps_text => Some(layer.edit.taken_back().apply(text)),
            _ => layer.removed_text.clone(),
        };
    }
    if live.keeps_text {
        open.diagram.dbml_text.clone_from(&levels[0]);
    }
    TextBefore {
        shown,
        unsent,
        levels,
    }
}

/// How the text in the editor differs from the server's: what the waiting batches do to it and the code
/// that no batch has. A place in one of the two is found in the other by it (RT-02.4). `None` while
/// nobody can tell, since the diagram keeps no text behind one of those batches.
pub(super) fn read_code_edits(state: &mut CoreState) -> Option<Vec<TextChange>> {
    state.live.as_ref()?;
    let before = take_text(state);
    put_text(state, before.shown.clone());
    let live = state.live.as_ref()?;
    if live.waiting.iter().any(|batch| !batch.text.keeps_text) {
        return None;
    }
    let layers = live.waiting.iter().map(|batch| &batch.text.edit);
    let edit = layers
        .chain([&before.unsent])
        .fold(TextEdit::default(), |edit, next| edit.then(next));
    let server_text = before.levels.first()?.as_deref().unwrap_or_default();
    Some(edit.to_changes(server_text))
}

/// How each of the first `count` waiting batches changed the text, as a batch of code tells it.
pub(super) fn own_waiting(
    waiting: &[WaitingBatch],
    before: &TextBefore,
    count: usize,
) -> Vec<OwnWaiting> {
    let waiting = waiting.iter().take(count).enumerate();
    waiting
        .map(|(place, batch)| {
            let layer = &batch.text;
            let code_changes = match (&layer.edit_of_new_text, layer.keeps_text) {
                (_, false) => None,
                (Some(edit), true) => {
                    let after = before.levels[place + 1].as_deref().unwrap_or_default();
                    Some(edit.to_changes(&edit.taken_back().apply(after)))
                }
                (None, true) => {
                    let text = before.levels[place].as_deref().unwrap_or_default();
                    Some(layer.edit.to_changes(text))
                }
            };
            OwnWaiting {
                batch_id: batch.batch_id.clone(),
                code_changes,
            }
        })
        .collect()
}

/// How the text in front of a batch changed, once its batch is not in the document any more.
pub(super) fn difference_without(
    difference: Option<TextEdit>,
    layer: &TextLayer,
) -> Option<TextEdit> {
    let difference = difference.filter(|_| layer.keeps_text)?;
    Some(layer.edit.taken_back().then(&difference))
}

/// The text around a waiting batch that ran again.
pub(super) struct LayerTexts<'text> {
    /// What stood in front of it before.
    pub old: Option<&'text str>,
    /// What stood behind it before.
    pub old_after: Option<&'text str>,
    /// What stands in front of it now, also when the diagram keeps no text; only for a batch that
    /// makes one.
    pub new: Option<String>,
}

/// Notes the text in front of a waiting batch that puts a document without one in its place.
pub(super) fn remove_text(state: &mut CoreState, batch: &mut WaitingBatch, text: Option<String>) {
    batch.text = TextLayer {
        is_settled: true,
        removed_text: text,
        ..TextLayer::default()
    };
    put_text(state, None);
}

/// Moves the edit of a batch behind what changed in front of it, and puts its text in the document,
/// which has the one in front of it. Gives how the text behind it changed.
pub(super) fn move_layer(
    state: &mut CoreState,
    batch: &mut WaitingBatch,
    texts: LayerTexts<'_>,
    difference: Option<TextEdit>,
) -> Option<TextEdit> {
    let is_code = matches!(batch.content, BatchContent::Code(_));
    let is_only_layout = batch.run.is_only_layout();
    let layer = &mut batch.text;
    let document = document(state)?;
    if layer.edit_of_new_text.is_some() {
        let Some(after) = texts.old_after.filter(|_| layer.keeps_text) else {
            document.dbml_text = None;
            return None;
        };
        layer.edit = TextEdit::between(&texts.new.unwrap_or_default(), after);
        document.dbml_text = Some(after.to_owned());
        return Some(TextEdit::default());
    }
    let new = document.dbml_text.take().or(texts.new);
    let (Some(new), Some(old), true) = (&new, texts.old, layer.keeps_text) else {
        // The diagram kept no text here before, or keeps none now. The server says how one follows.
        *layer = TextLayer {
            keeps_text: new.is_some() && !is_code,
            is_settled: new.is_none() || is_only_layout,
            ..TextLayer::default()
        };
        document.dbml_text = new;
        return None;
    };
    let difference = difference.unwrap_or_else(|| TextEdit::between(old, new));
    let crossed = cross(old, &layer.edit, &difference);
    document.dbml_text = Some(crossed.edit.apply(new));
    layer.edit = crossed.edit;
    layer.is_settled &= crossed.is_sure;
    Some(crossed.over)
}

/// What becomes of the unsent code when the text below it changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Unsent {
    /// It is moved behind the change.
    Moves,
    /// It takes in what is not in the text below any more, so the person sees the text they had.
    TakesIn,
}

/// Puts the unsent code back on the document's text, which `difference` made of the one before, and
/// tells the editor what changed.
pub(super) fn show_text(
    state: &mut CoreState,
    before: TextBefore,
    difference: Option<TextEdit>,
    unsent: Unsent,
) {
    let kept = document(state).and_then(|document| document.dbml_text.take());
    let Some(shown) = &before.shown else {
        state.show_live_text(None, kept, &TextEdit::default());
        return;
    };
    let is_kept = kept.is_some();
    if !is_kept {
        state.code.forget_code_steps();
        if before.unsent.is_empty() && unsent == Unsent::Moves {
            state.show_live_text(before.shown, None, &TextEdit::default());
            return;
        }
    }
    let difference = difference.unwrap_or_else(|| {
        let text = kept.unwrap_or_else(|| text_or_shown(state));
        TextEdit::between(before.top(), &text)
    });
    if difference.is_empty() {
        put_text(state, before.shown);
        return;
    }
    if is_kept {
        state.code.note_edit_beside_steps(&difference);
    }
    let crossed = match unsent {
        Unsent::Moves => cross(before.top(), &before.unsent, &difference),
        Unsent::TakesIn => Crossed {
            edit: difference.taken_back().then(&before.unsent),
            over: TextEdit::default(),
            is_sure: true,
        },
    };
    if !crossed.is_sure {
        // It would take the place of what somebody else wrote there, so its person decides.
        state.code.is_code_held = true;
    }
    let after = crossed.over.apply(shown);
    let is_text = is_kept || !crossed.edit.is_empty();
    state.code.set_unsent_code(crossed.edit);
    state.show_live_text(before.shown, is_text.then_some(after), &crossed.over);
}

/// Takes in the edits that the reader made while there is no connection. They belong to the last
/// waiting batch: the server's take their place in any case.
pub(crate) fn take_reader_edits(state: &mut CoreState, edit: &TextEdit) {
    let before = take_text(state);
    let text = edit.apply(before.top());
    let is_all = !state.code.has_pending_changes();
    if let Some(live) = &mut state.live {
        for batch in &mut live.waiting {
            batch.text.is_settled |= is_all;
        }
        if let Some(last) = live.waiting.last_mut() {
            last.text.edit = last.text.edit.then(edit);
            if let Some(edit_of_new_text) = &mut last.text.edit_of_new_text {
                *edit_of_new_text = edit_of_new_text.then(edit);
            }
        }
    }
    put_text(state, Some(text));
    show_text(state, before, Some(edit.clone()), Unsent::Moves);
}

/// Why typed code cannot be turned.
pub(super) enum CannotTurn {
    /// Nobody can tell where its characters are.
    HasNoPlace,
    /// Somebody else typed over them, or beside them so that their text cannot stand alone.
    IsTypedOver,
}

/// The edit that turns a step of typed code, and what others changed since the step as it is behind it.
pub(super) struct TurnedCode {
    pub edit: TextEdit,
    pub since: TextEdit,
}

/// The edit of `text`, the one without the unsent code, that takes the characters of `step` back or
/// makes them again. What others typed since stays.
pub(super) fn turn_code(
    state: &CoreState,
    step: &TextStep,
    direction: StepDirection,
    text: &str,
) -> Result<TurnedCode, CannotTurn> {
    let turned = state.code.find_turned_step(step, direction, text);
    let turned = turned.ok_or(CannotTurn::HasNoPlace)?;
    let changes = turned.edit.to_changes(&turned.before);
    let since = turned.since.to_changes(&turned.before);
    let moved = move_behind(&changes, &since).ok_or(CannotTurn::IsTypedOver)?;
    let edit = TextEdit::from_changes(text, &moved.changes).ok_or(CannotTurn::HasNoPlace)?;
    if !moved.stands_alone(&edit.apply(text)) {
        return Err(CannotTurn::IsTypedOver);
    }
    let since = move_in_front(&since, &changes).ok_or(CannotTurn::IsTypedOver)?;
    let since = TextEdit::from_changes(&turned.edit.apply(&turned.before), &since);
    Ok(TurnedCode {
        edit,
        since: since.ok_or(CannotTurn::HasNoPlace)?,
    })
}

pub(super) fn typed_over() -> CoreFailure {
    CoreFailure::new(ErrorCode::Conflict, "This code has changed since")
}
