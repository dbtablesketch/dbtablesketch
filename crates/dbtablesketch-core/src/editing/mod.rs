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
mod list_change;
mod other_batch;
mod revert;
mod revert_fit;

pub use apply::{
    AppliedStep, BatchResult, EDITING_REQUESTS, apply_as_one_step, apply_import_as_one_step,
    run_operations, run_operations_with_paste,
};
#[cfg(feature = "live")]
pub(crate) use apply::{pass_over, require_operations, run_live_operations};
pub use change_checks::ChangeChecks;
pub use change_json::{ChangeToRevert, read_change, write_changes};
pub use change_recorder::ChangeRecorder;
pub(crate) use changes::ObjectList;
pub use changes::{
    CellChange, Change, DiagramChange, DiagramValue, DocumentObject, ListOwner, ListedObject,
    ObjectChange, ObjectPlace, OwnerPlace, Place, PlaceChange, RecordsChange, position_of,
    undo_all,
};
pub use history::{History, HistoryEntry};
#[cfg(feature = "live")]
pub(crate) use history::{OwnPart, OwnTurn};
pub use list_change::ListChange;
pub(crate) use other_batch::apply_other_batch;
pub use revert::{Revert, RevertMode, Reverted, revert_changes, revert_with, turn_back};

#[cfg(test)]
mod came_and_went_tests;
#[cfg(test)]
pub(crate) mod changes_tests;
#[cfg(test)]
mod link_patch_tests;
#[cfg(test)]
pub(crate) mod own_undo_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod random_steps_tests;
#[cfg(test)]
mod tests;
#[cfg(test)]
mod whole_steps_tests;
