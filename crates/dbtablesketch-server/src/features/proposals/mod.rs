//! Proposals (PR-01 to PR-07, decision D30): a patch that a program sent, kept beside the diagram until
//! a person applies or declines it.

pub mod applying;
pub mod dto;
pub mod handlers;
pub mod proposal;
pub mod proposal_texts;
pub mod repository;
pub mod routes;
pub mod service;
pub mod told_event;
pub mod tried_patch;
