//! The email settings endpoints: parse, call the service, answer.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;

use super::dto::{EmailSettingsBody, EmailSettingsRequest};
use super::service::EmailSettingsService;
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;
use crate::features::instance::service::require_admin;

/// `GET /api/instance/email` (SV-11.1, SV-11.2): 200 with the email settings, never the password;
/// 403 `forbidden` for a user who is not the instance admin.
pub async fn read_email_settings(
    State(email_settings_service): State<EmailSettingsService>,
    current_user: CurrentUser,
) -> Result<Json<EmailSettingsBody>, AppError> {
    let settings = email_settings_service
        .read_for_admin(&current_user.user)
        .await?;
    Ok(Json(settings))
}

/// `PUT /api/instance/email` (SV-11.1 to SV-11.3): 200 with the email settings after the save; 403
/// `forbidden` for a user who is not the instance admin, whatever the body; 400 `invalid_json`; 409
/// `set_by_environment`; 422 `invalid_fields`, `insecure_sign_in`, `password_required` or
/// `public_url_required`.
pub async fn save_email_settings(
    State(email_settings_service): State<EmailSettingsService>,
    current_user: CurrentUser,
    request: Result<Json<EmailSettingsRequest>, JsonRejection>,
) -> Result<Json<EmailSettingsBody>, AppError> {
    require_admin(&current_user.user)?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let settings = email_settings_service
        .save(&current_user.user, request)
        .await?;
    Ok(Json(settings))
}
