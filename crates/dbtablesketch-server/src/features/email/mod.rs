//! Email over SMTP (SV-11): the mail server's settings, which the instance admin enters or the
//! environment sets, and sending with them. Email is off on a new instance and nothing else needs it.

pub mod dto;
pub mod handlers;
pub mod mail_queue;
pub mod mail_sender;
pub mod mail_text;
pub mod routes;
pub mod service;
pub mod settings;
pub mod test_mail;
