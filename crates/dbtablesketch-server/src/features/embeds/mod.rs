//! Embeds of private diagrams (SH-05, decision D24, Private embeds): somebody with access gets a
//! token that reads one diagram for a few hours, for a frame in another site's page, where the
//! session cookie does not work.

pub mod dto;
pub mod embed_token;
pub mod handlers;
pub mod repository;
pub mod routes;
pub mod service;
