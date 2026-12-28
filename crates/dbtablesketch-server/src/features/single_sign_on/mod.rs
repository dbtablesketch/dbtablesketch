//! Signing in through the organization's OpenID Connect provider (TM-08, decision D25): the one
//! provider's settings, which the instance admin enters or the environment sets, and the port it is
//! asked through. It is off on a new instance and nothing else needs it.

pub mod dto;
pub mod handlers;
pub mod provider;
pub mod routes;
pub mod settings;
pub mod settings_service;
