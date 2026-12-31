//! The endpoints of a person's own AI key: parse, call the service, answer. Every one needs a session
//! (401 `unauthenticated`), and an API token opens none of them. No answer holds the key (AI-13.2).

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;

use super::dto::{OwnKeyBody, OwnKeyRequest};
use super::service::OwnKeyService;
use crate::error::AppError;
use crate::features::assistant::dto::TestRequestBody;
use crate::features::assistant::test_request::TestRequestService;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::current_user::CurrentUser;

/// `GET /api/account/assistant-key` (AI-13.1): 200 with the providers to choose from and what is set.
pub async fn read_own_key(
    State(own_key_service): State<OwnKeyService>,
    current_user: CurrentUser,
) -> Result<Json<OwnKeyBody>, AppError> {
    Ok(Json(own_key_service.read(&current_user.user).await?))
}

/// `PUT /api/account/assistant-key` (AI-13.1, AI-13.2): 200 with what is set after the save; 400
/// `invalid_json`; 409 `own_keys_off` while the admin allows none; 422 `invalid_fields`, or
/// `key_required` for another provider without its key.
pub async fn save_own_key(
    State(own_key_service): State<OwnKeyService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<OwnKeyRequest>, JsonRejection>,
) -> Result<Json<OwnKeyBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let own_key = own_key_service
        .save(&current_user.user, &request, client_address)
        .await?;
    Ok(Json(own_key))
}

/// `DELETE /api/account/assistant-key` (AI-13.1): 204, also without a key and while own keys are off.
pub async fn delete_own_key(
    State(own_key_service): State<OwnKeyService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    own_key_service
        .delete(&current_user.user, client_address)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `POST /api/account/assistant-key/test` (AI-13.8): 200 with the model once it passed the test that the
/// admin's provider gets (AI-11.1), sent with the person's own key; 409 `own_keys_off`, or
/// `assistant_answering` while another test or a question of theirs is open; 422 `key_required` without a
/// key that can be used, or `invalid_fields` when its provider is off the list; 502 `assistant_failed`
/// with the step; 503 `busy`. The body is never read.
pub async fn test_own_key(
    State(test_request_service): State<TestRequestService>,
    current_user: CurrentUser,
) -> Result<Json<TestRequestBody>, AppError> {
    let model = test_request_service
        .send_with_own_key(&current_user.user)
        .await?;
    Ok(Json(TestRequestBody { model }))
}
