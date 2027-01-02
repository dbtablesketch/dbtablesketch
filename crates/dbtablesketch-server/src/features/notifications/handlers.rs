//! The notification endpoints: parse, call the service, answer.

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::Redirect;

use super::dto::{NotificationChanges, NotificationsBody, UnsubscribeRequest, UnsubscribedBody};
use super::service::NotificationService;
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;

/// `GET /api/account/notifications` (AC-06.5): 200 with every kind and whether the person gets it; 401
/// `unauthenticated`.
pub async fn read_notifications(
    State(notification_service): State<NotificationService>,
    current_user: CurrentUser,
) -> Result<Json<NotificationsBody>, AppError> {
    let switches = notification_service
        .read_switches(&current_user.user.id)
        .await?;
    Ok(Json(switches))
}

/// `PUT /api/account/notifications` (AC-06.5): 200 with every kind after the change; 401
/// `unauthenticated`, 400 `invalid_json`, 422 `invalid_fields`, which change nothing.
pub async fn change_notifications(
    State(notification_service): State<NotificationService>,
    current_user: CurrentUser,
    changes: Result<Json<NotificationChanges>, JsonRejection>,
) -> Result<Json<NotificationsBody>, AppError> {
    let Json(changes) = changes.map_err(|_| AppError::InvalidJson)?;
    let switches = notification_service
        .change_switches(&current_user.user.id, &changes)
        .await?;
    Ok(Json(switches))
}

/// `POST /api/unsubscribe` (AC-06.6), for the page a mail's link opens: 200 with the kind that is off
/// now, also when it was off before; 400 `invalid_json`, 404 `unsubscribe_link_not_found`.
pub async fn unsubscribe(
    State(notification_service): State<NotificationService>,
    request: Result<Json<UnsubscribeRequest>, JsonRejection>,
) -> Result<Json<UnsubscribedBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let kind = notification_service.unsubscribe(&request.token).await?;
    Ok(Json(UnsubscribedBody { kind: kind.name }))
}

/// `POST /api/unsubscribe/{token}` (AC-06.6), for a mail service (RFC 8058): 200 without a body, or
/// 404 `unsubscribe_link_not_found`. The body it sends says nothing the address does not.
pub async fn unsubscribe_by_one_click(
    State(notification_service): State<NotificationService>,
    Path(token): Path<String>,
) -> Result<StatusCode, AppError> {
    notification_service.unsubscribe(&token).await?;
    Ok(StatusCode::OK)
}

/// `GET /api/unsubscribe/{token}`: a mail program that opens the address in a browser gets the page,
/// which changes nothing until its button is pressed; 404 `unsubscribe_link_not_found`.
pub async fn open_unsubscribe_page(
    State(notification_service): State<NotificationService>,
    Path(token): Path<String>,
) -> Result<Redirect, AppError> {
    let page_location = notification_service.unsubscribe_page_location(&token)?;
    Ok(Redirect::to(&page_location))
}
