//! A person's own AI key (AI-13, decision D37): they choose a provider from a list and never give an
//! address, and their key is kept encrypted for them alone.

pub mod dto;
pub mod handlers;
pub mod key_choice;
pub mod provider_list;
pub mod repository;
pub mod routes;
pub mod service;
