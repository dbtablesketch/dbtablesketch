//! The payloads of the session's events (`09-core-interface.md`, Events): `changed`, `history`
//! and `dirty`.

use serde::Serialize;

use crate::geometry::IndexEntry;
use crate::model::Id;
use crate::rendering::RenderData;

/// The `changed` event: what one applied change touched, for the canvas and the side panels.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct ChangedEvent<'change> {
    /// The document revision after the change.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
    /// Every object the change touched, visible or not, so side panels can refresh.
    pub ids: &'change [Id],
    /// Render data of changed objects in the view rectangle.
    pub upserted: Vec<RenderData>,
    /// The index entries of the touched tables, groups and notes.
    pub index: Vec<IndexEntry>,
    /// The touched ids that no longer exist.
    pub removed: Vec<&'change Id>,
    /// Whether tables, columns or relationships changed.
    pub schema_changed: bool,
    /// Present when `schema_changed`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub counts: Option<SchemaCounts>,
}

/// The number of tables, columns and relationships after a schema change.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct SchemaCounts {
    /// Tables.
    pub tables: usize,
    /// Columns of every table.
    pub columns: usize,
    /// Relationships.
    pub relationships: usize,
}

/// The `history` event: what undo and redo would do now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct HistoryStatus {
    /// Whether there is a step to undo.
    pub can_undo: bool,
    /// Whether there is a step to redo.
    pub can_redo: bool,
    /// The label of the step undo would revert.
    pub undo_label: Option<String>,
    /// The label of the step redo would apply again.
    pub redo_label: Option<String>,
    /// Which step undo would revert: a step keeps its number through undo and redo, and each later
    /// one has a larger number. Only from a core with live editing.
    #[cfg(feature = "live")]
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "typescript", ts(optional, type = "number"))]
    pub undo_step: Option<u64>,
    /// Which step redo would apply again, likewise.
    #[cfg(feature = "live")]
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "typescript", ts(optional, type = "number"))]
    pub redo_step: Option<u64>,
}

impl HistoryStatus {
    /// Nothing to undo or redo, as after `new`, `open` and `close`.
    pub fn empty() -> Self {
        Self {
            can_undo: false,
            can_redo: false,
            undo_label: None,
            redo_label: None,
            #[cfg(feature = "live")]
            undo_step: None,
            #[cfg(feature = "live")]
            redo_step: None,
        }
    }
}

/// The `dirty` event: whether there are changes since the last save, and which revision was
/// saved.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct DirtyStatus {
    /// Whether the document changed since `since_revision` was saved.
    pub dirty: bool,
    /// The revision last saved.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub since_revision: u64,
}
