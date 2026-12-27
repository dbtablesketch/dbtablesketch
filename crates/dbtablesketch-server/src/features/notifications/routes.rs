//! The notifications' paths, merged into the API at `/api`.

use axum::Router;
use axum::routing::{get, post};

use super::handlers::{
    change_notifications, open_unsubscribe_page, read_notifications, unsubscribe,
    unsubscribe_by_one_click,
};
use crate::state::AppState;

/// `GET` and `PUT /account/notifications` (AC-06.5), only with a session, and what turns a kind off
/// from a mail (AC-06.6), which needs none.
pub fn notification_routes() -> Router<AppState> {
    Router::new()
        .route(
            "/account/notifications",
            get(read_notifications).put(change_notifications),
        )
        .route("/unsubscribe", post(unsubscribe))
        .route(
            "/unsubscribe/{token}",
            get(open_unsubscribe_page).post(unsubscribe_by_one_click),
        )
}
