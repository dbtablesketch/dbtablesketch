//! The assistant's settings endpoints: parse, call the service, answer.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;

use super::dto::{AssistantSettingsBody, AssistantSettingsRequest, TestRequestBody};
use super::service::AssistantSettingsService;
use super::test_request::TestRequestService;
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

/// `POST /api/instance/assistant/test` (AI-11.1): 200 once the model called the tool of the test with
/// the word it was given; 403 `forbidden` for a user who is not the instance admin; 422 as `PUT`
/// answers it for settings that cannot work; 502 `assistant_failed` with the step. The assistant may be
/// off, so that it can be tested before anybody else sees it. The body is never read, so no other
/// provider can be asked for.
pub async fn send_test_request(
    State(test_request_service): State<TestRequestService>,
    current_user: CurrentUser,
) -> Result<Json<TestRequestBody>, AppError> {
    let model = test_request_service.send(&current_user.user).await?;
    Ok(Json(TestRequestBody { model }))
}
