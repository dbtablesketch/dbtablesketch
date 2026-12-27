//! Invitations to a team (TM-01.2 to TM-01.6) and to a diagram (TM-06.1, TM-06.2, decision D24):
//! links that work once, for one email, and that the server can also send there (TM-09).

pub mod app_url;
pub mod dto;
pub mod handlers;
pub mod invitation;
mod invitation_mail;
pub mod mail_limits;
pub mod repository;
pub mod routes;
pub mod service;
pub mod token;
