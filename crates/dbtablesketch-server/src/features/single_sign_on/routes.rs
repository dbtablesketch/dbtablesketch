//! The single sign-on endpoints' paths, merged into the API at `/api`.

use axum::Router;
use axum::http::Method;
use axum::routing::{get, post};

use super::handlers::{
    disconnect_account, read_single_sign_on_settings, save_single_sign_on_settings,
    start_connecting_account, start_signing_in_again,
};
use super::sign_in_handlers::{
    finish_provider_sign_in, start_provider_sign_in, start_provider_sign_in_with_invitation,
};
use crate::features::instance::route_rules::{INSTANCE_ROUTE_RULES, InstanceRouter};
use crate::state::AppState;

/// The whole path the provider sends the browser back to, below the public URL. An admin enters this
/// address at the provider.
pub const CALLBACK_PATH: &str = "/api/auth/oidc/callback";

/// Where the provider sends the browser back to: below the public URL, never the request's host, which
/// its sender chooses. The admin enters it at the provider.
pub fn callback_address(public_url: &str) -> String {
    format!("{}{CALLBACK_PATH}", public_url.trim_end_matches('/'))
}

/// `GET` and `PUT /instance/single-sign-on` (TM-08.1), and the way to the provider and back (TM-08.3,
/// TM-08.5), which are open to everybody, as signing in is. Below them what a signed-in person does
/// there: connecting their account and disconnecting it (TM-08.6), and signing in again (TM-08.9).
pub fn single_sign_on_routes() -> Router<AppState> {
    InstanceRouter::from_instance_rules(INSTANCE_ROUTE_RULES)
        .route(Method::GET, "/single-sign-on", read_single_sign_on_settings)
        .route(Method::PUT, "/single-sign-on", save_single_sign_on_settings)
        .into_router()
        .route(
            "/auth/oidc/start",
            get(start_provider_sign_in).post(start_provider_sign_in_with_invitation),
        )
        .route("/auth/oidc/callback", get(finish_provider_sign_in))
        .route("/auth/oidc/connect", post(start_connecting_account))
        .route("/auth/oidc/disconnect", post(disconnect_account))
        .route("/auth/oidc/sign-in-again", post(start_signing_in_again))
}
