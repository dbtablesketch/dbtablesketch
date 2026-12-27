//! The grant endpoints: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`) and, but for leaving, admin on the diagram (404 `not_found`, 403 `forbidden`).

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;

use super::dto::{AccessListBody, GrantRequest, GroupGrantBody, UserGrantBody};
use super::repository::Grantee;
use super::service::GrantService;
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::auth::current_user::CurrentUser;

/// `GET /api/diagrams/{diagram_id}/access` (TM-04.3): 200 with who has access, the level each
/// person really has and where it comes from, and the pending invitations.
pub async fn read_access_list(
    State(grant_service): State<GrantService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<Json<AccessListBody>, AppError> {
    let access_list = grant_service
        .read_access_list(&current_user.user, &diagram_id)
        .await?;
    Ok(Json(access_list.try_into()?))
}

/// `PUT /api/diagrams/{diagram_id}/access/users/{user_id}` (TM-04.1): 200 with the grant; 400
/// `invalid_json`, 422 `invalid_level`, 422 `not_in_team`, 422 `guest_level` for edit or admin to a
/// guest (TM-06.5).
pub async fn set_user_grant(
    State(grant_service): State<GrantService>,
    current_user: CurrentUser,
    Path((diagram_id, user_id)): Path<(String, String)>,
    request: Result<Json<GrantRequest>, JsonRejection>,
) -> Result<Json<UserGrantBody>, AppError> {
    let level = requested_level(request)?;
    grant_service
        .set_grant(
            &current_user.user,
            &diagram_id,
            Grantee::User(&user_id),
            level,
        )
        .await?;
    Ok(Json(UserGrantBody { user_id, level }))
}

/// `PUT /api/diagrams/{diagram_id}/access/groups/{group_id}` (TM-04.1): 200 with the grant; the
/// refusals of [`set_user_grant`].
pub async fn set_group_grant(
    State(grant_service): State<GrantService>,
    current_user: CurrentUser,
    Path((diagram_id, group_id)): Path<(String, String)>,
    request: Result<Json<GrantRequest>, JsonRejection>,
) -> Result<Json<GroupGrantBody>, AppError> {
    let level = requested_level(request)?;
    grant_service
        .set_grant(
            &current_user.user,
            &diagram_id,
            Grantee::Group(&group_id),
            level,
        )
        .await?;
    Ok(Json(GroupGrantBody { group_id, level }))
}

/// `DELETE /api/diagrams/{diagram_id}/access/users/{user_id}` (TM-04.1): 204, also without a grant.
pub async fn remove_user_grant(
    State(grant_service): State<GrantService>,
    current_user: CurrentUser,
    Path((diagram_id, user_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    grant_service
        .remove_grant(&current_user.user, &diagram_id, Grantee::User(&user_id))
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/diagrams/{diagram_id}/access/groups/{group_id}` (TM-04.1): 204, also without a
/// grant.
pub async fn remove_group_grant(
    State(grant_service): State<GrantService>,
    current_user: CurrentUser,
    Path((diagram_id, group_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    grant_service
        .remove_grant(&current_user.user, &diagram_id, Grantee::Group(&group_id))
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/diagrams/{diagram_id}/access/me` (TM-06.4): 204 for a guest, whose access it ends;
/// 403 `forbidden` for anybody else who can open the diagram.
pub async fn leave_diagram(
    State(grant_service): State<GrantService>,
    current_user: CurrentUser,
    Path(diagram_id): Path<String>,
) -> Result<StatusCode, AppError> {
    grant_service.leave(&current_user.user, &diagram_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

fn requested_level(
    request: Result<Json<GrantRequest>, JsonRejection>,
) -> Result<AccessLevel, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    request
        .level
        .as_str()
        .and_then(AccessLevel::parse)
        .ok_or(AppError::InvalidLevel)
}
