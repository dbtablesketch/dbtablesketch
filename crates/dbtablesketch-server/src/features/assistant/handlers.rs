//! The assistant's settings endpoints: parse, call the service, answer.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;

use super::dto::{AssistantSettingsBody, AssistantSettingsRequest};
use super::service::AssistantSettingsService;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::current_user::CurrentUser;
use crate::features::instance::service::require_admin;

/// `GET /api/instance/assistant` (AI-01.1, AI-01.2): 200 with the assistant's settings, never the key;
/// 403 `forbidden` for a user who is not the instance admin.
pub async fn read_assistant_settings(
    State(assistant_settings_service): State<AssistantSettingsService>,
    current_user: CurrentUser,
) -> Result<Json<AssistantSettingsBody>, AppError> {
    let settings = assistant_settings_service
        .read_for_admin(&current_user.user)
        .await?;
    Ok(Json(settings))
}

/// `PUT /api/instance/assistant` (AI-01.1 to AI-01.3): 200 with the assistant's settings after the save;
/// 403 `forbidden` for a user who is not the instance admin, whatever the body; 400 `invalid_json`; 409
/// `set_by_environment`; 422 `invalid_fields` or `key_required`.
pub async fn save_assistant_settings(
    State(assistant_settings_service): State<AssistantSettingsService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<AssistantSettingsRequest>, JsonRejection>,
) -> Result<Json<AssistantSettingsBody>, AppError> {
    require_admin(&current_user.user)?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let settings = assistant_settings_service
        .save(&current_user.user, request, client_address)
        .await?;
    Ok(Json(settings))
}
