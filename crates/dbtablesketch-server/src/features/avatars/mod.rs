//! The photo a person has in place of their initials (AC-07, decision D40): one small JPEG for each
//! account, made by the browser and never decoded here.

pub mod avatar_id;
pub mod change_limit;
pub mod dto;
mod handlers;
pub mod jpeg_size;
pub mod repository;
pub mod routes;
pub mod service;
