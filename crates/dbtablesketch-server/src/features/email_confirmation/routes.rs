//! The confirmation's path, merged into the API at `/api`.

use axum::Router;
use axum::routing::post;

use super::handlers::{confirm_email, send_confirmation};
use crate::state::AppState;

/// `POST` and `PUT /account/email-confirmation`, both only with a session.
pub fn email_confirmation_routes() -> Router<AppState> {
    Router::new().route(
        "/account/email-confirmation",
        post(send_confirmation).put(confirm_email),
    )
}
