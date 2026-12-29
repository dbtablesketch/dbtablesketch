//! The assistant's settings endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{read_assistant_settings, save_assistant_settings};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::state::AppState;

/// `GET` and `PUT /instance/assistant` (AI-01.1).
pub fn assistant_routes() -> Router<AppState> {
    InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/assistant", read_assistant_settings)
        .route(Method::PUT, "/assistant", save_assistant_settings)
        .into_router()
}
