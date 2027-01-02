//! The assistant's endpoints: parse, call the service, answer.

use axum::Json;
use axum::body::Body;
use axum::extract::rejection::JsonRejection;
use axum::extract::{OriginalUri, Path, State};
use axum::http::StatusCode;
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::response::{IntoResponse, Response};

use super::answer_events::EVENT_STREAM;
use super::answering::{AnsweringService, AssistantNow};
use super::dto::{
    AssistantSettingsBody, AssistantSettingsRequest, QuestionRequest, TestRequestBody,
};
use super::service::AssistantSettingsService;
use super::test_request::TestRequestService;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::current_user::CurrentUser;
use crate::features::instance::service::require_admin;
use crate::routes::no_endpoint;

/// Tells a proxy such as nginx to pass each event on at once.
const X_ACCEL_BUFFERING: &str = "x-accel-buffering";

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

/// `POST /api/diagrams/{diagram_id}/assistant/answers` (AI-01.4 to AI-01.6): 200 with a stream of events,
/// a failure of the provider among them. Before it, in this order: 401 without a session; 404
/// `not_found` while there is no assistant for this person, as for a path nobody has; 404 without a level and 403
/// `forbidden` below edit; 413 `body_too_large` and 400 `invalid_json`; and what
/// [`AnsweringService::begin_answer`] refuses. None of these sends the provider anything.
pub async fn answer_question(
    State(answering_service): State<AnsweringService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    OriginalUri(original_uri): OriginalUri,
    request: Result<Json<QuestionRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    let assistant_now = answering_service
        .assistant_now(&current_user.user.id)
        .await?;
    let AssistantNow::Asks(provider_now) = assistant_now else {
        return Err(no_endpoint(&original_uri));
    };
    answering_service
        .require_edit(&current_user, &diagram_id)
        .await?;
    let Json(request) = request.map_err(question_rejection_error)?;
    let events = answering_service
        .begin_answer(current_user, diagram_id, provider_now, request)
        .await?;
    let headers = [
        (CONTENT_TYPE.as_str(), EVENT_STREAM),
        (CACHE_CONTROL.as_str(), "no-store"),
        (X_ACCEL_BUFFERING, "no"),
    ];
    Ok((headers, Body::from_stream(events)).into_response())
}

/// A body over the route's limit answers 413 `body_too_large`; any other that is not the object the
/// endpoint takes answers 400 `invalid_json`.
fn question_rejection_error(rejection: JsonRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::BodyTooLarge
    } else {
        AppError::InvalidJson
    }
}
