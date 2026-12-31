//! The photo endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::routing::{get, put};

use super::handlers::{delete_avatar, read_avatar, upload_avatar};
use crate::state::AppState;

/// The largest photo the upload takes: 64 KiB of JPEG (AC-07.4).
pub const AVATAR_BODY_LIMIT_BYTES: usize = 64 * 1024;

/// `PUT` and `DELETE /account/avatar` (AC-07.4) and `GET /avatars/{avatar_id}` (AC-07.5). An admin
/// removes somebody else's photo below `/instance/users` (AC-07.7).
pub fn avatar_routes() -> Router<AppState> {
    Router::new()
        .route(
            "/account/avatar",
            put(upload_avatar)
                .delete(delete_avatar)
                .layer(DefaultBodyLimit::max(AVATAR_BODY_LIMIT_BYTES)),
        )
        .route("/avatars/{avatar_id}", get(read_avatar))
}
