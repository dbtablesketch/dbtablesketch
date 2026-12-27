//! Email over SMTP (SV-11): the mail server's settings, which the instance admin enters or the
//! environment sets. Email is off on a new instance and nothing else needs it.

pub mod dto;
pub mod handlers;
pub mod routes;
pub mod service;
pub mod settings;
