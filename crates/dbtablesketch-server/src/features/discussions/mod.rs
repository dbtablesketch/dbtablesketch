//! Discussions (DS-01 to DS-07, decision D27): threads of messages about a table, a group, a sticky
//! note or the whole diagram; with a pin they are canvas threads (DS-11 to DS-13, D36). They are beside the document and never in it, so writing one is no change
//! of the diagram.

pub mod anchor;
pub mod dto;
pub mod handlers;
pub mod hearers;
pub mod mentions;
pub mod message_text;
pub mod page;
pub mod pin;
pub mod repository;
pub mod routes;
pub mod service;
pub mod told_event;
