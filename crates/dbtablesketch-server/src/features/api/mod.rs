//! The API for programs, `/v1` (decision D29): its own routes, answers and way in over the services
//! `/api` calls. A token opens it and nothing else does.

pub mod answer_form;
pub mod closed_api;
pub mod creating;
pub mod cursor;
pub mod dto;
pub mod entity_tags;
pub mod handlers;
pub mod idempotency;
pub mod json_body;
pub mod openapi_document;
mod patch_field;
pub mod proposals;
pub mod reference;
pub mod request_limit;
pub mod route_rules;
pub mod routes;
pub mod schema_body;
pub mod schema_markdown;
pub mod token_bearer;
