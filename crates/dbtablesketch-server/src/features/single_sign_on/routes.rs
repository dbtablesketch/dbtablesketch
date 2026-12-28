//! The single sign-on endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{read_single_sign_on_settings, save_single_sign_on_settings};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::state::AppState;

/// `GET` and `PUT /instance/single-sign-on` (TM-08.1).
pub fn single_sign_on_routes() -> Router<AppState> {
    InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/single-sign-on", read_single_sign_on_settings)
        .route(Method::PUT, "/single-sign-on", save_single_sign_on_settings)
        .into_router()
}
