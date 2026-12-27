//! The update check endpoint's path, merged into the API at `/api` next to the instance settings
//! (decision D1 of the update-check plan).

use axum::Router;
use axum::http::Method;

use super::handlers::{check_for_updates, read_update_check};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::state::AppState;

/// The path of both update check routes, below the instance's.
const UPDATE_CHECK_PATH: &str = "/update-check";

/// `GET` and `POST /instance/update-check` (SV-08.2, SV-08.3, SV-08.7, SV-08.8).
pub fn update_check_routes() -> Router<AppState> {
    InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, UPDATE_CHECK_PATH, read_update_check)
        .route(Method::POST, UPDATE_CHECK_PATH, check_for_updates)
        .into_router()
}
