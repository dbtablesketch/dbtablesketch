//! The email settings endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::routing::{get, post};

use super::handlers::{read_email_settings, save_email_settings, send_test_mail};
use crate::state::AppState;

/// `GET` and `PUT /instance/email` (SV-11.1), and `POST /instance/email/test` (SV-11.4).
pub fn email_routes() -> Router<AppState> {
    Router::new()
        .route(
            "/instance/email",
            get(read_email_settings).put(save_email_settings),
        )
        .route("/instance/email/test", post(send_test_mail))
}
