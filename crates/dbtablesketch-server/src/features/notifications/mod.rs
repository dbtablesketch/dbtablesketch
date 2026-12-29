//! The mails that tell people what others did for them (AC-06.3 to AC-06.6). The kinds are a registry
//! (`kind`), each person turns each one off in the settings or from the mail itself, and a
//! notification becomes a mail only when its turn to be sent comes, from what is true by then.

pub mod diagram_shared;
pub mod discussion_mention;
pub mod discussion_reply;
pub mod dto;
pub mod handlers;
pub mod invitation_accepted;
pub mod kind;
pub mod mail_at_its_turn;
pub mod repository;
pub mod routes;
pub mod service;
pub mod unsubscribe_token;
