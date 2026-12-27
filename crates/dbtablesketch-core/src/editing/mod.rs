//! Editing (`09-core-interface.md`, Editing and History): `apply` runs a batch of operations as
//! one undo step, `undo` and `redo` step through the history. The operations themselves live in
//! `crate::operations`.

mod apply;
mod change_checks;
mod change_json;
mod change_recorder;
mod changes;
mod history;
mod link_ids;
mod link_layout;
mod link_patch;
mod other_batch;
mod revert;
mod revert_fit;

pub use apply::{
    AppliedStep, BatchResult, EDITING_REQUESTS, apply_as_one_step, apply_import_as_one_step,
    run_operations, run_operations_with_paste,
};
pub use change_checks::ChangeChecks;
pub use change_json::{ChangeToRevert, read_change, write_changes};
pub use change_recorder::ChangeRecorder;
pub use changes::{
    CellChange, Change, DiagramChange, DiagramValue, DocumentObject, ListOwner, ListedObject,
    ObjectChange, ObjectPlace, OwnerPlace, Place, PlaceChange, RecordsChange, position_of,
    undo_all,
};
pub use history::{History, HistoryEntry};
pub(crate) use other_batch::apply_other_batch;
pub use revert::{Revert, RevertMode, Reverted, revert_changes, revert_with};

#[cfg(test)]
mod came_and_went_tests;
#[cfg(test)]
mod changes_tests;
#[cfg(test)]
mod link_patch_tests;
#[cfg(test)]
mod own_undo_tests;
#[cfg(test)]
mod tests;
