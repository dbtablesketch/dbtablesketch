//! The user group endpoints: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`) and answers 404 `not_found` to whoever is not in the team; those that change
//! something answer 403 `forbidden` to a plain member, and 404 for no group of the team.

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;

use super::dto::{ChangeGroupRequest, CreateGroupRequest, ListedUserGroupBody, UserGroupBody};
use super::service::UserGroupService;
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;

/// `GET /api/teams/{team_id}/groups`: 200 with Everyone and then the others by name, each with its
/// members' ids, and for an owner or admin its number of diagrams (TM-05.6).
pub async fn list_groups(
    State(group_service): State<UserGroupService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
) -> Result<Json<Vec<ListedUserGroupBody>>, AppError> {
    let groups = group_service.list(&current_user.user, &team_id).await?;
    Ok(Json(
        groups.into_iter().map(ListedUserGroupBody::from).collect(),
    ))
}

/// `POST /api/teams/{team_id}/groups` (TM-05.2): 201 with the group; 400 `invalid_json`, 422
/// `invalid_fields`, 422 `invalid_level`, 409 `group_name_taken`.
pub async fn create_group(
    State(group_service): State<UserGroupService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    request: Result<Json<CreateGroupRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<UserGroupBody>), AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let group = group_service
        .create(
            &current_user.user,
            &team_id,
            &request.name,
            &request.default_level,
        )
        .await?;
    Ok((StatusCode::CREATED, Json(group.into())))
}

/// `PATCH /api/teams/{team_id}/groups/{group_id}` (TM-05.1, TM-05.2): 200 with the group; the
/// refusals of [`create_group`] and 409 `built_in_group` for a name for Everyone.
pub async fn change_group(
    State(group_service): State<UserGroupService>,
    current_user: CurrentUser,
    Path((team_id, group_id)): Path<(String, String)>,
    request: Result<Json<ChangeGroupRequest>, JsonRejection>,
) -> Result<Json<UserGroupBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let group = group_service
        .change(
            &current_user.user,
            &team_id,
            &group_id,
            request.name.as_deref(),
            request.default_level.as_ref(),
        )
        .await?;
    Ok(Json(group.into()))
}

/// `DELETE /api/teams/{team_id}/groups/{group_id}` (TM-05.5): 204; 409 `built_in_group`.
pub async fn delete_group(
    State(group_service): State<UserGroupService>,
    current_user: CurrentUser,
    Path((team_id, group_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    group_service
        .delete(&current_user.user, &team_id, &group_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `PUT /api/teams/{team_id}/groups/{group_id}/members/{user_id}` (TM-05.3): 204, also when the
/// person is in the group; 422 `not_in_team`, 409 `built_in_group`.
pub async fn add_group_member(
    State(group_service): State<UserGroupService>,
    current_user: CurrentUser,
    Path((team_id, group_id, member_user_id)): Path<(String, String, String)>,
) -> Result<StatusCode, AppError> {
    group_service
        .add_member(&current_user.user, &team_id, &group_id, &member_user_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/teams/{team_id}/groups/{group_id}/members/{user_id}` (TM-05.5): 204, also when the
/// person is not in the group; 409 `built_in_group`.
pub async fn remove_group_member(
    State(group_service): State<UserGroupService>,
    current_user: CurrentUser,
    Path((team_id, group_id, member_user_id)): Path<(String, String, String)>,
) -> Result<StatusCode, AppError> {
    group_service
        .remove_member(&current_user.user, &team_id, &group_id, &member_user_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
