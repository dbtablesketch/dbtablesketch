//! Confirming the address of an account (AC-06.1): the person asks for a link, which goes to the
//! address, and opens it while signed in to that same account. Sign-up proves nothing about an
//! address (D25), so until then the account counts as unconfirmed.

pub mod dto;
pub mod handlers;
pub mod mail_limit;
pub mod repository;
pub mod routes;
pub mod service;
