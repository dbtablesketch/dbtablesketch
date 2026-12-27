//! Live editing (decision D26; `09-core-interface.md`, Live editing): several people change one
//! document through batches of operations that run in one order. [`LiveDocument`] runs them, so that
//! every copy ends equal, and [`WrittenFields`] tells what a batch met that somebody else did at the
//! same moment.

mod live_document;
mod same_moment;
mod written_fields;

pub use live_document::{LiveBatch, LiveDocument, RunBatch};
pub use same_moment::{EarlierBatch, ReplacedValue, find_reason, find_replaced};
pub use written_fields::{WrittenCell, WrittenField, WrittenFields};

#[cfg(test)]
mod live_document_tests;
#[cfg(test)]
mod same_moment_tests;
