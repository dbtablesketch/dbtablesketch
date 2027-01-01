//! Editing (`09-core-interface.md`, Editing and History): `apply` runs a batch of operations as
//! one undo step, `undo` and `redo` step through the history. The operations themselves live in
//! `crate::operations`.

mod apply;
mod change_checks;
mod change_json;
mod change_recorder;
mod changes;
mod diagram_lock;
#[cfg(feature = "live")]
mod growth;
mod history;
mod layout_changes;
mod link_ids;
mod link_layout;
mod link_patch;
mod list_change;
mod other_batch;
mod patch_fields;
mod patch_review;
mod revert;
mod revert_fit;
mod review_comparisons;
mod review_digest;

#[cfg(feature = "live")]
pub(crate) use apply::{AfterOperation, pass_over, require_operations, run_live_operations};
pub use apply::{
    AppliedStep, BatchResult, EDITING_REQUESTS, apply_as_one_step, apply_import_as_one_step,
    run_operations, run_operations_with_paste,
};
pub(crate) use apply::{Replacement, replace_as_one_step};
pub use change_checks::ChangeChecks;
pub use change_json::{ChangeToRevert, read_change, write_changes};
pub use change_recorder::ChangeRecorder;
pub(crate) use changes::ObjectList;
pub use changes::{
    CellChange, Change, DiagramChange, DiagramValue, DocumentObject, ListOwner, ListedObject,
    ObjectChange, ObjectPlace, OwnerPlace, Place, PlaceChange, RecordsChange, position_of,
    undo_all,
};
pub(crate) use diagram_lock::{LOCK_OPERATION, require_unlocked};
#[cfg(feature = "live")]
pub(crate) use diagram_lock::{is_lock, is_lock_alone, require_runnable, without_lock};
#[cfg(feature = "live")]
pub(crate) use growth::{growth_of, json_bytes};
pub use history::{History, HistoryEntry};
#[cfg(feature = "live")]
pub(crate) use history::{OwnPart, OwnTurn};
#[cfg(feature = "patch-contract")]
pub(crate) use link_ids::names_other_objects;
pub(crate) use link_layout::move_some_tables;
pub use link_patch::REFUSED_OPERATIONS;
pub use list_change::ListChange;
pub(crate) use other_batch::apply_other_batch;
pub use patch_review::REFUSED_IN_PROPOSALS;
pub(crate) use patch_review::patch_review_request;
pub use revert::{Revert, RevertMode, Reverted, revert_changes, revert_with, turn_back};

#[cfg(test)]
mod came_and_went_tests;
#[cfg(test)]
pub(crate) mod changes_tests;
#[cfg(test)]
mod diagram_lock_tests;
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
