//! A new password by mail (AC-05): somebody asks for a link with their email address, and whoever
//! opens the link sets a new password. No answer says whether an address has an account.

pub mod dto;
pub mod handlers;
pub mod repository;
pub mod requests;
pub mod routes;
pub mod service;
