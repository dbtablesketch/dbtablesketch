//! Live editing (decision D26; `09-core-interface.md`, Live editing): several people change one
//! document through batches of operations that run in one order. [`LiveDocument`] runs them, so that
//! every copy ends equal, and [`WrittenFields`] tells what a batch met that somebody else did at the
//! same moment. [`LiveSession`] is the editor's half: its own batches run at once and wait for the
//! server, and run again behind each batch of somebody else's that came before them. Typed code is
//! moved behind what others typed ([`TypedBatch`]) and reaches every copy as a change of the schema
//! with edits of the text ([`CodeBatch`]).

mod created_objects;
#[cfg(feature = "dbml-import")]
mod live_code;
mod live_code_session;
mod live_document;
mod live_requests;
mod live_session;
mod moved_code;
mod own_code;
mod same_moment;
mod told_objects;
mod typed_code;
mod written_fields;

pub use created_objects::name_created_objects;
pub(crate) use live_code_session::take_reader_edits;
pub use live_document::{BatchFailure, LiveBatch, LiveDocument, RunBatch};
pub(crate) use live_requests::{RECEIVE_REQUEST, answer_live_request, live_request_types};
pub use live_session::LiveSession;
pub(crate) use live_session::{apply_own_step, require_edit_access, tell_waiting, turn_own_step};
#[cfg(feature = "dbml-import")]
pub use moved_code::EarlierCode;
pub(crate) use own_code::{note_text_behind, send_typed_code};
pub use same_moment::{EarlierBatch, ReplacedValue, find_reason, find_replaced};
#[cfg(feature = "dbml-import")]
pub use typed_code::TypedBatch;
pub use typed_code::{
    CodeBatch, CodeConflict, ConflictObject, ConflictReason, CreatedObject, OwnWaiting, TypedChange,
};
pub use written_fields::{NameChange, WrittenCell, WrittenField, WrittenFields, WrittenName};

#[cfg(all(test, feature = "dbml-import"))]
mod code_simulation_tests;
#[cfg(test)]
mod diagram_lock_tests;
#[cfg(test)]
mod expected_batch_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod live_code_session_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod live_code_tests;
#[cfg(test)]
pub(crate) mod live_document_tests;
#[cfg(test)]
mod live_session_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod live_undo_tests;
#[cfg(test)]
mod reviewed_patch_tests;
#[cfg(test)]
mod same_moment_tests;
#[cfg(test)]
mod simulated_network;
#[cfg(all(test, feature = "dbml-import"))]
mod simulation_tests;
#[cfg(test)]
mod told_objects_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod typed_code_tests;
#[cfg(test)]
mod whole_changes_tests;
