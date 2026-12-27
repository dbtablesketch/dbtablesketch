//! Live editing on the server (RT-01, RT-04, RT-07, decision D26): several people change one diagram
//! through batches that are stored in one order.

pub mod live_diagram;
pub mod open_diagrams;
pub mod recent_batches;
pub mod repository;
pub mod sent_batch;
pub mod service;
pub mod stored_document;
pub mod upkeep;
