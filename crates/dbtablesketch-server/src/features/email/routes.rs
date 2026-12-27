//! The email settings endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{read_email_settings, save_email_settings, send_test_mail};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::state::AppState;

/// `GET` and `PUT /instance/email` (SV-11.1), and `POST /instance/email/test` (SV-11.4).
pub fn email_routes() -> Router<AppState> {
    InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/email", read_email_settings)
        .route(Method::PUT, "/email", save_email_settings)
        .route(Method::POST, "/email/test", send_test_mail)
        .into_router()
}
