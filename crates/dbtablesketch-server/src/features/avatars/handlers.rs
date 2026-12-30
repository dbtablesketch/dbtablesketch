//! The photo endpoints: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`).

use axum::Json;
use axum::body::Bytes;
use axum::extract::rejection::{BytesRejection, PathRejection};
use axum::extract::{Path, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};

use super::dto::AvatarBody;
use super::service::{AVATAR_CONTENT_TYPE, AvatarService};
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;
use crate::features::diagrams::handlers::image_rejection_error;

/// A photo never changes under its id, so the person's own browser keeps it for a year.
const AVATAR_CACHE_CONTROL: &str = "private, max-age=31536000, immutable";

/// `PUT /api/account/avatar` (AC-07.4): 200 with the new `avatar_id`; 415 `unsupported_media_type`, 413
/// `body_too_large`, 422 `invalid_fields`, 429 `too_many_avatar_changes`.
pub async fn upload_avatar(
    State(avatar_service): State<AvatarService>,
    current_user: CurrentUser,
    headers: HeaderMap,
    image: Result<Bytes, BytesRejection>,
) -> Result<Json<AvatarBody>, AppError> {
    let content_type = headers
        .get(CONTENT_TYPE)
        .and_then(|content_type| content_type.to_str().ok());
    let avatar_id = avatar_service
        .save_avatar(
            &current_user.user,
            content_type,
            image.map_err(image_rejection_error),
        )
        .await?;
    Ok(Json(avatar_id.into()))
}

/// `DELETE /api/account/avatar` (AC-07.4): 204, also without a photo; 429 `too_many_avatar_changes`.
pub async fn delete_avatar(
    State(avatar_service): State<AvatarService>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    avatar_service.delete_avatar(&current_user.user).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/avatars/{avatar_id}` (AC-07.5): 200 with the stored JPEG; 404 `not_found`.
pub async fn read_avatar(
    State(avatar_service): State<AvatarService>,
    _current_user: CurrentUser,
    avatar_id: Result<Path<String>, PathRejection>,
) -> Result<Response, AppError> {
    let avatar_id = avatar_id.ok().map(|Path(avatar_id)| avatar_id);
    let image = avatar_service.find_avatar(avatar_id.as_deref()).await?;
    let headers = [
        (CONTENT_TYPE, AVATAR_CONTENT_TYPE),
        (CACHE_CONTROL, AVATAR_CACHE_CONTROL),
    ];
    Ok((headers, image).into_response())
}
