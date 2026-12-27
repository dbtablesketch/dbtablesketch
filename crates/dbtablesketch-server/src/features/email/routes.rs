//! The email settings endpoints' path, merged into the API at `/api`.

use axum::Router;
use axum::routing::get;

use super::handlers::{read_email_settings, save_email_settings};
use crate::state::AppState;

/// `GET` and `PUT /instance/email` (SV-11.1).
pub fn email_routes() -> Router<AppState> {
    Router::new().route(
        "/instance/email",
        get(read_email_settings).put(save_email_settings),
    )
}
