//! The path of a person's own AI key, merged into the API at `/api`.

use axum::Router;
use axum::routing::{get, post};

use super::handlers::{delete_own_key, read_own_key, save_own_key, test_own_key};
use crate::state::AppState;

/// `GET`, `PUT` and `DELETE /account/assistant-key` (AI-13.1) and `POST /account/assistant-key/test`
/// (AI-13.8), for the session's own account (row C3).
pub fn own_key_routes() -> Router<AppState> {
    Router::new()
        .route(
            "/account/assistant-key",
            get(read_own_key).put(save_own_key).delete(delete_own_key),
        )
        .route("/account/assistant-key/test", post(test_own_key))
}
