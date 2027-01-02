//! The instance settings endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{read_instance_settings, read_public_instance, save_instance_settings};
use super::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::state::AppState;

/// `GET` and `PUT /instance/settings` (SV-05.2 to SV-05.5) and `GET /instance/public` (SV-05.7).
pub fn instance_routes() -> Router<AppState> {
    InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/settings", read_instance_settings)
        .route(Method::PUT, "/settings", save_instance_settings)
        .route(Method::GET, "/public", read_public_instance)
        .into_router()
}
