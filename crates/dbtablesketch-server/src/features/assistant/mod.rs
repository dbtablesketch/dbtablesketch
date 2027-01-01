//! The assistant (AI-01, decision D32): the provider the instance admin sets up on a page or in the
//! environment. It is off on a new instance and nothing else needs it.

pub mod answer_events;
pub mod answering;
pub mod daily_clean_up;
pub mod dto;
pub mod failure;
pub mod findings;
pub mod handlers;
pub mod instructions;
pub mod open_answers;
pub mod own_keys;
pub mod provider;
pub mod question;
pub mod repository;
pub mod review_facts;
pub mod routes;
pub mod schema_for_a_model;
pub mod service;
pub mod settings;
pub mod suggestion;
pub mod test_request;
pub mod tools;
pub mod usage;
