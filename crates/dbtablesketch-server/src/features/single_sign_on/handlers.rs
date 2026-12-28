//! The single sign-on settings endpoints: parse, call the service, answer.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;

use super::dto::{SingleSignOnSettingsBody, SingleSignOnSettingsRequest};
use super::settings_service::SingleSignOnSettingsService;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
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
