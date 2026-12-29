//! The assistant (AI-01, decision D32): the provider the instance admin sets up on a page or in the
//! environment. It is off on a new instance and nothing else needs it.

pub mod dto;
pub mod failure;
pub mod handlers;
pub mod provider;
pub mod repository;
pub mod routes;
pub mod service;
pub mod settings;
pub mod test_request;
