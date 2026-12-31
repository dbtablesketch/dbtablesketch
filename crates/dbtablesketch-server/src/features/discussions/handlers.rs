//! The endpoints of discussions: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`).

use axum::Json;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;

use super::dto::{
    AddMessageRequest, AttachThreadRequest, ChangeMessageRequest, DiscussionSummaryBody,
    MarkAllReadRequest, MarkReadRequest, MessageBody, ParticipantBody, StartThreadRequest,
    ThreadBody, ThreadListBody, ThreadPageBody, ThreadStateBody, ThreadStatusRequest,
    participant_bodies,
};
use super::page::{ThreadListQuery, ThreadQuery};
use super::repository::ThreadStatus;
use super::service::{DiscussionService, MessageInput, ThreadInput};
use crate::error::AppError;
use crate::features::audit::filter::QUERY_INVALID;
use crate::features::auth::current_user::CurrentUser;

/// `POST /api/diagrams/{diagram_id}/discussions` (DS-01.1): 201 with the thread and its first message,
/// also when it is sent again; 400 `invalid_json`, 404 `not_found`, 403 `forbidden`, 422
/// `invalid_fields`, `anchor_not_found` or `mention_not_allowed`, 409 `id_taken`, 413 `body_too_large`.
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
                pin: request.pin,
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

/// `GET /api/diagrams/{diagram_id}/discussions?status=open|resolved&cursor=` (DS-02.6): 200 with 50
/// threads, the one with the newest message first; open ones without a status. 404 `not_found`, 422
/// `invalid_fields`. With `anchor_kind=table|group|note` and `anchor_id` it has only the threads about
/// that object, also when the document lacks it, and with `kind=canvas_thread` the canvas threads, which
/// have a pin, in place of the discussions (DS-12.6).
///
/// A thread that gets a message between two pages goes to the front. No later page has it: when it was
/// on an earlier one it is not there twice, and when it was not, it is on the first page now. The
/// `discussion_count` of the later page is then higher than that of the first, which tells the reader to
/// read the first page again and to put the threads together by their ids.
pub async fn list_threads(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    query: Result<Query<ThreadListQuery>, QueryRejection>,
) -> Result<Json<ThreadListBody>, AppError> {
    let Query(query) = query.map_err(query_rejection_error)?;
    let page = discussion_service
        .list_threads(&current_user.user, &diagram_id, &query)
        .await?;
    Ok(Json(ThreadListBody::from_page(page)?))
}

/// `GET /api/diagrams/{diagram_id}/discussions/{thread_id}?cursor=` (DS-02.6): 200 with the thread and
/// its newest 100 messages, or the 100 before the cursor, in their order. 404 `not_found`, 422
/// `invalid_fields`. A message sent between two pages is on neither, since the later page is older.
pub async fn read_thread(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path((diagram_id, thread_id)): Path<(String, String)>,
    query: Result<Query<ThreadQuery>, QueryRejection>,
) -> Result<Json<ThreadPageBody>, AppError> {
    let Query(query) = query.map_err(query_rejection_error)?;
    let page = discussion_service
        .read_thread(&current_user.user, &diagram_id, &thread_id, &query)
        .await?;
    Ok(Json(ThreadPageBody::from_page(page)?))
}

/// `GET /api/diagrams/{diagram_id}/discussions/summary` (DS-03.7): 200 with the open and unread numbers
/// of each anchor with an open discussion, and with every canvas thread for its pin (DS-13.6); 404
/// `not_found`.
pub async fn read_summary(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<Json<DiscussionSummaryBody>, AppError> {
    let summary = discussion_service
        .summarize(&current_user.user, &diagram_id)
        .await?;
    Ok(Json(DiscussionSummaryBody::from(summary)))
}

/// `GET /api/diagrams/{diagram_id}/discussions/people` (DS-09.2): 200 with the id and the name of
/// everybody the person may mention, by name; 404 `not_found`, 403 `forbidden` without comment.
pub async fn list_mentionable_people(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<Json<Vec<ParticipantBody>>, AppError> {
    let people = discussion_service
        .list_mentionable_people(&current_user.user, &diagram_id)
        .await?;
    Ok(Json(participant_bodies(people)))
}

/// `PUT /api/diagrams/{diagram_id}/discussions/{thread_id}/read` (DS-03.5): 204, also when the person
/// has read further already; 400 `invalid_json`, 404 `not_found` for the diagram, the thread and the
/// message, 422 `invalid_fields`.
pub async fn mark_thread_read(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path((diagram_id, thread_id)): Path<(String, String)>,
    request: Result<Json<MarkReadRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(message_rejection_error)?;
    discussion_service
        .mark_thread_read(
            &current_user.user,
            &diagram_id,
            &thread_id,
            &request.message_id,
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `PUT /api/diagrams/{diagram_id}/discussions/read` (DS-03.6, Mark all as read): 204, for all
/// discussions, or for all canvas threads with that `kind`, up to the `discussion_count` that the reader got with the list or the summary, so what
/// came in after it stays unread; 400 `invalid_json`, 404 `not_found`, 422 `invalid_fields`.
pub async fn mark_all_read(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
    request: Result<Json<MarkAllReadRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(message_rejection_error)?;
    discussion_service
        .mark_all_read(
            &current_user.user,
            &diagram_id,
            request.kind.as_deref(),
            request.discussion_count,
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `PUT /api/diagrams/{diagram_id}/discussions/{thread_id}/status` (DS-04.1): 200 with the thread
/// without its messages, also when it has the status already; 400 `invalid_json`, 422
/// `invalid_status`, 404 `not_found` for the diagram and the thread, 403 `forbidden`.
pub async fn set_thread_status(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path((diagram_id, thread_id)): Path<(String, String)>,
    request: Result<Json<ThreadStatusRequest>, JsonRejection>,
) -> Result<Json<ThreadStateBody>, AppError> {
    let Json(request) = request.map_err(message_rejection_error)?;
    let status = request
        .status
        .as_str()
        .and_then(ThreadStatus::parse)
        .ok_or(AppError::InvalidStatus)?;
    let thread = discussion_service
        .set_thread_status(&current_user.user, &diagram_id, &thread_id, status)
        .await?;
    Ok(Json(ThreadStateBody::from_stored(thread)?))
}

/// `PUT /api/diagrams/{diagram_id}/discussions/{thread_id}/anchor` (DS-05.3): 200 with the thread
/// without its messages; 400 `invalid_json`, 404 `not_found` for the diagram and the thread, 403
/// `forbidden`, 422 `anchor_not_found`, also for the object the thread hangs on when it is gone. The
/// `pin` of a canvas thread comes along, and is what moves it (DS-13.3); a canvas thread without one
/// and a discussion with one answer 422 `invalid_fields`.
pub async fn attach_thread(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path((diagram_id, thread_id)): Path<(String, String)>,
    request: Result<Json<AttachThreadRequest>, JsonRejection>,
) -> Result<Json<ThreadStateBody>, AppError> {
    let Json(request) = request.map_err(message_rejection_error)?;
    let thread = discussion_service
        .attach_thread(
            &current_user.user,
            &diagram_id,
            &thread_id,
            request.anchor,
            request.pin.as_deref(),
        )
        .await?;
    Ok(Json(ThreadStateBody::from_stored(thread)?))
}

/// `PUT /api/diagrams/{diagram_id}/discussions/{thread_id}/messages/{message_id}` (DS-01.6): 200 with
/// the message, also when it has the text already; 400 `invalid_json`, 404 `not_found` for the diagram,
/// the thread and the message, a deleted one too, 403 `forbidden` for everybody but its author, 422
/// `invalid_fields` or `mention_not_allowed`, 413 `body_too_large`.
pub async fn change_message(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path((diagram_id, thread_id, message_id)): Path<(String, String, String)>,
    request: Result<Json<ChangeMessageRequest>, JsonRejection>,
) -> Result<Json<MessageBody>, AppError> {
    let Json(request) = request.map_err(message_rejection_error)?;
    let message = discussion_service
        .change_message(
            &current_user.user,
            &diagram_id,
            &thread_id,
            &message_id,
            request.text,
        )
        .await?;
    Ok(Json(MessageBody::from_stored(message)?))
}

/// `DELETE /api/diagrams/{diagram_id}/discussions/{thread_id}/messages/{message_id}` (DS-06.3, DS-06.5):
/// 204; 404 `not_found` for the diagram, the thread and the message, a deleted one too, 403 `forbidden`
/// for somebody else's without edit.
pub async fn delete_message(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path((diagram_id, thread_id, message_id)): Path<(String, String, String)>,
) -> Result<StatusCode, AppError> {
    discussion_service
        .delete_message(&current_user.user, &diagram_id, &thread_id, &message_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/diagrams/{diagram_id}/discussions/{thread_id}` (DS-06.4): 204; 404 `not_found` for the
/// diagram and the thread, 403 `forbidden` without edit, unless the person started the thread and
/// nobody else has written in it.
pub async fn delete_thread(
    State(discussion_service): State<DiscussionService>,
    current_user: CurrentUser,
    Path((diagram_id, thread_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    discussion_service
        .delete_thread(&current_user.user, &diagram_id, &thread_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

fn query_rejection_error(_rejection: QueryRejection) -> AppError {
    AppError::InvalidFields(vec![QUERY_INVALID])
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
