//! Reads the three documents of a merge, or tells why these cannot be put together (PG-19.8).

use serde_json::{Map, Value};

use crate::file_format::{FileProblemCode, read_document};
use crate::model::Diagram;
use crate::protocol::{CoreFailure, ErrorCode, require_bytes};
use crate::session::CoreState;

/// A value of the base, of mine and of the other document, in this order.
pub(super) type Sides<'document> = [&'document Value; 3];

/// Where the values of `mine` and of the other are in [`Sides`].
pub(super) const MINE: usize = 1;
pub(super) const OTHER: usize = 2;

/// What an answer and a choice call each side.
pub(super) const SIDE_NAMES: [&str; 3] = ["before", "mine", "other"];

/// What a field is that a document does not have.
pub(super) static NO_VALUE: Value = Value::Null;

/// The same field of all three.
pub(super) fn sides_of<'document>(sides: Sides<'document>, field: &str) -> Sides<'document> {
    sides.map(|side| &side[field])
}

/// The three documents as JSON, each in the current format version.
pub(super) struct ThreeDocuments([Value; 3]);

impl ThreeDocuments {
    /// Reads the documents of a request, or gives none while the text of code mode is read first: what
    /// was typed belongs to the document that is merged, and its errors have to be known.
    pub(super) fn of_request(
        payload: &Map<String, Value>,
        state: &mut CoreState,
        request_type: &str,
    ) -> Result<Option<Self>, CoreFailure> {
        let keeps_text = state
            .require_editable_document(request_type)?
            .dbml_text
            .is_some();
        #[cfg(feature = "live")]
        if state.live.is_some() {
            return Err(CoreFailure::new(
                ErrorCode::Unsupported,
                "A diagram that is edited live has nothing to merge",
            ));
        }
        if state.code.wait_for_known_text(keeps_text) {
            return Ok(None);
        }
        let mine = state.require_editable_document(request_type)?;
        Self::read(payload, mine).map(Some)
    }

    /// Reads `base` and `other` of a payload beside the open document.
    fn read(payload: &Map<String, Value>, mine: &Diagram) -> Result<Self, CoreFailure> {
        let base = read_side(payload, "base", mine)?;
        let other = read_side(payload, "other", mine)?;
        if other.settings.locked && !mine.settings.locked {
            return Err(refused("other_is_locked", "The other version is locked"));
        }
        Ok(Self([&base, mine, &other].map(|diagram| {
            serde_json::to_value(diagram).unwrap_or_default()
        })))
    }

    pub(super) fn sides(&self) -> Sides<'_> {
        self.0.each_ref()
    }
}

fn read_side(
    payload: &Map<String, Value>,
    side: &str,
    mine: &Diagram,
) -> Result<Diagram, CoreFailure> {
    let bytes = require_bytes(
        payload,
        side,
        "A merge needs base and other as ArrayBuffers",
    )?;
    let document = read_document(&bytes).map_err(|problem| {
        let reason = match problem.code {
            FileProblemCode::UnreadableNewerVersion => "newer_format",
            _ => "unreadable",
        };
        refused(reason, &problem.message)
    })?;
    if document.is_read_only {
        let message = "The other version was saved by a newer version of DBTableSketch";
        return Err(refused("newer_format", message));
    }
    if document.diagram.id != mine.id {
        return Err(refused(
            "other_diagram",
            "The other version is another diagram",
        ));
    }
    Ok(document.diagram)
}

pub(super) fn refused(reason: &str, message: &str) -> CoreFailure {
    let mut details = Map::new();
    details.insert("reason".to_string(), reason.into());
    CoreFailure::with_details(ErrorCode::MergeRefused, message, details)
}
