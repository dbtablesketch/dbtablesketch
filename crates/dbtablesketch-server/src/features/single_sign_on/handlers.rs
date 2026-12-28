//! The endpoints of the single sign-on settings and of a person's own connection: parse, call the
//! service, answer. The way to the provider and back is in `sign_in_handlers.rs`.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;
use axum::response::Response;
use serde::Deserialize;

use super::connecting::ProviderConnectionService;
use super::dto::{SingleSignOnSettingsBody, SingleSignOnSettingsRequest};
use super::settings_service::SingleSignOnSettingsService;
use super::sign_in_handlers::provider_address_answer;
use super::sign_in_service::ProviderSignInService;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::cookie::SessionCookies;
use crate::features::auth::current_user::CurrentUser;
use crate::features::instance::service::require_admin;

/// `GET /api/instance/single-sign-on` (TM-08.1): 200 with the settings, never the client secret; 403
/// `forbidden` for a user who is not the instance admin.
pub async fn read_single_sign_on_settings(
    State(settings_service): State<SingleSignOnSettingsService>,
    current_user: CurrentUser,
) -> Result<Json<SingleSignOnSettingsBody>, AppError> {
    let settings = settings_service.read_for_admin(&current_user.user).await?;
    Ok(Json(settings))
}

/// `PUT /api/instance/single-sign-on` (TM-08.1): 200 with the settings after the save; 403 `forbidden`
/// for a user who is not the instance admin, whatever the body; 400 `invalid_json`; 409
/// `set_by_environment`; 422 `invalid_fields`, `client_secret_required`, `public_url_required`,
/// `issuer_unreachable` or `issuer_mismatch`.
pub async fn save_single_sign_on_settings(
    State(settings_service): State<SingleSignOnSettingsService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<SingleSignOnSettingsRequest>, JsonRejection>,
) -> Result<Json<SingleSignOnSettingsBody>, AppError> {
    require_admin(&current_user.user)?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let settings = settings_service
        .save(&current_user.user, request, client_address)
        .await?;
    Ok(Json(settings))
}

/// The body of connecting and disconnecting. Not `Debug`: it holds the password.
#[derive(Deserialize)]
pub struct CurrentPasswordRequest {
    /// The current password. An account without one leaves it out (TM-08.9).
    #[serde(default)]
    current_password: Option<String>,
}

/// The body of signing in again.
#[derive(Deserialize)]
pub struct SignInAgainRequest {
    /// The page to go on at, a path on this server; the account page without one.
    #[serde(default)]
    next: Option<String>,
}

/// `POST /api/auth/oidc/connect` (TM-08.6): 200 with the address at the provider for the page to open,
/// and the attempt's cookie. 404 without a provider, 400 `invalid_json`, 422 `wrong_password`, 403
/// `sign_in_again`, 409 `already_connected`, 401 `sign_in_failed` when the provider cannot be asked, 429
/// `too_many_sign_ins`.
pub async fn start_connecting_account(
    State(sign_in_service): State<ProviderSignInService>,
    State(connection_service): State<ProviderConnectionService>,
    State(cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<CurrentPasswordRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    sign_in_service.ensure_provider().await?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let started = connection_service
        .start_connecting(&current_user, request.current_password, client_address)
        .await?;
    Ok(provider_address_answer(started, cookies))
}

/// `POST /api/auth/oidc/sign-in-again` (TM-08.9): the same for showing that it is still the account's
/// person. 404 without a provider, 400 `invalid_json`, 401 `sign_in_failed`, 429 `too_many_sign_ins`.
pub async fn start_signing_in_again(
    State(sign_in_service): State<ProviderSignInService>,
    State(connection_service): State<ProviderConnectionService>,
    State(cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<SignInAgainRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    sign_in_service.ensure_provider().await?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let started = connection_service
        .start_signing_in_again(&current_user, request.next.as_deref(), client_address)
        .await?;
    Ok(provider_address_answer(started, cookies))
}

/// `POST /api/auth/oidc/disconnect` (TM-08.6): 204, with the person's other sessions from the provider
/// ended. 404 without a provider or a connection, 400 `invalid_json`, 409 `last_sign_in_method`, 422
/// `wrong_password`, 429 `too_many_sign_ins`.
pub async fn disconnect_account(
    State(sign_in_service): State<ProviderSignInService>,
    State(connection_service): State<ProviderConnectionService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<CurrentPasswordRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    sign_in_service.ensure_provider().await?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    connection_service
        .disconnect(&current_user, request.current_password, client_address)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
