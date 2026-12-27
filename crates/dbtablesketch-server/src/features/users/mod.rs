//! The accounts of the instance as its admin runs them (SV-10): who has one, who is suspended and who
//! else is an admin. It gives the admin no access to anybody's diagrams or teams.

pub mod admin_count;
pub mod dto;
pub mod handlers;
pub mod instance_role;
pub mod repository;
pub mod routes;
pub mod service;
pub mod user_page;
