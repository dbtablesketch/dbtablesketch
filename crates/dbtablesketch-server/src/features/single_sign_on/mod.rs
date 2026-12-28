//! Signing in through the organization's OpenID Connect provider (TM-08, decision D25): the one
//! provider's settings, which the instance admin enters or the environment sets, the way there and back,
//! and the port it is asked through. It is off on a new instance and nothing else needs it.

pub mod claims;
pub mod connecting;
pub mod dto;
pub mod handlers;
pub mod identity;
pub mod joining;
pub mod provider;
pub mod repository;
pub mod routes;
pub mod settings;
pub mod settings_service;
pub mod sign_in_attempt;
pub(crate) mod sign_in_handlers;
pub mod sign_in_service;
pub mod sign_out;
pub mod team_memberships;
