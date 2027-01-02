//! The instance settings endpoints: parse, call the service, answer.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;

use super::dto::{InstanceSettingsBody, InstanceSettingsChanges, PublicInstanceBody};
use super::service::{InstanceSettingsService, require_admin};
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::sign_up_service::SignUpService;
use crate::features::email::service::EmailSettingsService;
use crate::features::single_sign_on::settings_service::SingleSignOnSettingsService;
use crate::state::AppState;

/// `GET /api/instance/settings` (SV-05.2, SV-05.5): 200 with every instance setting; 403
/// `forbidden` for a user who is not the instance admin.
pub async fn read_instance_settings(
    State(instance_settings_service): State<InstanceSettingsService>,
    current_user: CurrentUser,
) -> Result<Json<InstanceSettingsBody>, AppError> {
    let settings = instance_settings_service
        .read_for_admin(&current_user.user)
        .await?;
    Ok(Json(settings))
}

/// `PUT /api/instance/settings` (SV-05.2 to SV-05.5): 200 with every instance setting after the
/// save; 403 `forbidden` for a user who is not the instance admin, whatever the body; 400
/// `invalid_json` for a body that is not a JSON object; 422 `invalid_fields`.
pub async fn save_instance_settings(
    State(instance_settings_service): State<InstanceSettingsService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    changes: Result<Json<InstanceSettingsChanges>, JsonRejection>,
) -> Result<Json<InstanceSettingsBody>, AppError> {
    require_admin(&current_user.user)?;
    let Json(changes) = changes.map_err(|_| AppError::InvalidJson)?;
    let settings = instance_settings_service
        .save(&current_user.user, changes, client_address)
        .await?;
    Ok(Json(settings))
}

/// `GET /api/instance/public` (SV-05.7, SV-09.3): 200 with what the signed-out pages need
/// (whether sign-up is open, whether email is on, the sign-in provider's name, whether passwords are
/// off, whether the API is open and the source link), with or without a session and before setup too.
pub async fn read_public_instance(
    State(sign_up_service): State<SignUpService>,
    State(email_settings_service): State<EmailSettingsService>,
    State(single_sign_on_settings_service): State<SingleSignOnSettingsService>,
    State(instance_settings_service): State<InstanceSettingsService>,
    State(app_state): State<AppState>,
) -> Result<Json<PublicInstanceBody>, AppError> {
    let provider_settings = single_sign_on_settings_service.working_settings().await?;
    let is_password_sign_in_off = !sign_up_service.takes_password_of_members().await?;
    Ok(Json(PublicInstanceBody {
        sign_up_open: sign_up_service.is_sign_up_open().await?,
        email_on: email_settings_service.working_settings().await?.is_some(),
        provider_name: provider_settings.map(|settings| settings.provider_name().to_owned()),
        password_sign_in: is_password_sign_in_off.then_some(false),
        api_open: instance_settings_service.read().await?.api_open,
        source_url: app_state.source_link(),
    }))
}
