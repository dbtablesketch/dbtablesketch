//! The paths of the instance's accounts, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;

use super::handlers::{
    delete_user, list_users, read_deletion_outlook, remove_user_avatar, set_user_role,
    suspend_user, unsuspend_user,
};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::state::AppState;

/// Listing the accounts, suspending and deleting them, making admins and removing photos (row C2).
pub fn instance_user_routes() -> Router<AppState> {
    InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/users", list_users)
        .route(Method::PUT, "/users/{user_id}/suspension", suspend_user)
        .route(
            Method::DELETE,
            "/users/{user_id}/suspension",
            unsuspend_user,
        )
        .route(Method::PUT, "/users/{user_id}/role", set_user_role)
        .route(
            Method::DELETE,
            "/users/{user_id}/avatar",
            remove_user_avatar,
        )
        .route(
            Method::GET,
            "/users/{user_id}/deletion",
            read_deletion_outlook,
        )
        .route(Method::DELETE, "/users/{user_id}", delete_user)
        .into_router()
}
