//! Live editing on the server (RT-01, RT-04, RT-07, decision D26): several people change one diagram
//! through batches that are stored in one order.

mod code_readings;
pub mod connection;
mod discussion_listeners;
pub mod handlers;
pub mod live_diagram;
pub mod messages;
pub mod open_connections;
pub mod open_diagrams;
pub mod outgoing_queue;
mod present_people;
pub mod recent_batches;
pub mod repository;
pub mod routes;
pub mod sent_batch;
pub mod service;
pub mod shared_drawings;
pub mod stored_document;
pub mod upkeep;
