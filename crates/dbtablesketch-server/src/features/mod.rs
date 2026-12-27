//! One folder per feature, each with its routes, handlers and ports (decision D17).

pub mod access;
pub mod accounts;
pub mod after_answer;
pub mod audit;
pub mod auth;
pub mod diagrams;
pub mod email;
pub mod email_confirmation;
pub mod embeds;
pub(crate) mod entity_tag;
pub mod folders;
pub mod health;
pub mod instance;
pub mod invitations;
pub mod live;
pub mod notifications;
pub mod password_reset;
pub mod playground;
pub(crate) mod rate_limit;
pub(crate) mod request_fields;
pub mod sharing;
pub mod snapshots;
pub mod teams;
pub mod update_check;
pub mod users;
pub mod versions;
