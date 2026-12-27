//! The password reset's path, merged into the API at `/api`.

use axum::Router;
use axum::routing::post;

use super::handlers::{request_reset_link, set_new_password};
use crate::state::AppState;

/// `POST` and `PUT /auth/password-reset`, both open to anybody signed out.
pub fn password_reset_routes() -> Router<AppState> {
    Router::new().route(
        "/auth/password-reset",
        post(request_reset_link).put(set_new_password),
    )
}
