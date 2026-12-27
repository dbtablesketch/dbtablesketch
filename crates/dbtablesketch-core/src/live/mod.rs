//! Live editing (decision D26; `09-core-interface.md`, Live editing): several people change one
//! document through batches of operations that run in one order. [`LiveDocument`] runs them, so that
//! every copy ends equal, and [`WrittenFields`] tells what a batch met that somebody else did at the
//! same moment. [`LiveSession`] is the editor's half: its own batches run at once and wait for the
//! server, and run again behind each batch of somebody else's that came before them.

#[cfg(feature = "dbml-import")]
mod live_code;
mod live_document;
mod live_requests;
mod live_session;
mod same_moment;
mod written_fields;

pub use live_document::{BatchFailure, LiveBatch, LiveDocument, RunBatch};
pub(crate) use live_requests::{RECEIVE_REQUEST, answer_live_request};
pub use live_session::LiveSession;
pub(crate) use live_session::{apply_own_step, require_edit_access, turn_own_step};
pub use same_moment::{EarlierBatch, ReplacedValue, find_reason, find_replaced};
pub use written_fields::{WrittenCell, WrittenField, WrittenFields};

#[cfg(all(test, feature = "dbml-import"))]
mod live_code_tests;
#[cfg(test)]
mod live_document_tests;
#[cfg(test)]
mod live_session_tests;
#[cfg(test)]
mod same_moment_tests;
#[cfg(test)]
mod simulated_network;
#[cfg(all(test, feature = "dbml-import"))]
mod simulation_tests;
#[cfg(test)]
mod whole_changes_tests;
