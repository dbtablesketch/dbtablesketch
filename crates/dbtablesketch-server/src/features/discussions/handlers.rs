//! The endpoints of discussions: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`).

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;

use super::dto::{AddMessageRequest, MessageBody, StartThreadRequest, ThreadBody};
use super::service::{DiscussionService, MessageInput, ThreadInput};
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;

/// `POST /api/diagrams/{diagram_id}/discussions` (DS-01.1): 201 with the thread and its first message,
/// also when it is sent again; 400 `invalid_json`, 404 `not_found`, 403 `forbidden`, 422
/// `invalid_fields` or `anchor_not_found`, 409 `id_taken`, 413 `body_too_large`.
pub async fn start_thread(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    request: Result<Json<StartThreadRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<ThreadBody>), AppError> {
    let Json(request) = request.map_err(message_rejection_error)?;
    let thread = discussion_service
        .start_thread(
            &current_user.user,
            &diagram_id,
            ThreadInput {
                thread_id: request.thread_id,
                anchor: request.anchor,
                first_message: MessageInput {
                    message_id: request.message_id,
                    text: request.text,
                },
            },
        )
        .await?;
    Ok((StatusCode::CREATED, Json(ThreadBody::from_stored(thread)?)))
}

/// `POST /api/diagrams/{diagram_id}/discussions/{thread_id}/messages` (DS-01.2): 201 with the message,
/// also when it is sent again; the refusals of [`start_thread`] but `anchor_not_found`, and 404
/// `not_found` for the thread too.
pub async fn add_message(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path((diagram_id, thread_id)): Path<(String, String)>,
    request: Result<Json<AddMessageRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<MessageBody>), AppError> {
    let Json(request) = request.map_err(message_rejection_error)?;
    let message = discussion_service
        .add_message(
            &current_user.user,
            &diagram_id,
            &thread_id,
            MessageInput {
                message_id: request.message_id,
                text: request.text,
            },
        )
        .await?;
    Ok((
        StatusCode::CREATED,
        Json(MessageBody::from_stored(message)?),
    ))
}

/// A body over the route's limit answers 413 `body_too_large`; any other that is not the object
/// the endpoint takes answers 400 `invalid_json`.
fn message_rejection_error(rejection: JsonRejection) -> AppError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        AppError::BodyTooLarge
    } else {
        AppError::InvalidJson
    }
}
