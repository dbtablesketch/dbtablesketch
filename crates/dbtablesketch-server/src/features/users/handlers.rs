//! The endpoints of the accounts: parse, call the service, answer. Each answers 403 `forbidden` to a
//! user who is not an instance admin, and a change 404 `not_found` for an id no account has.

use axum::Json;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;

use super::dto::{InstanceRoleRequest, UserPageBody};
use super::service::InstanceUserService;
use super::user_page::UserListQuery;
use crate::error::AppError;
use crate::features::audit::filter::QUERY_INVALID;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::current_user::CurrentUser;
use crate::features::instance::service::require_admin;

/// `GET /api/instance/users` (SV-10.1): 200 with a page of the accounts; 422 `invalid_fields` for a
/// cursor that is none.
pub async fn list_users(
    State(instance_user_service): State<InstanceUserService>,
    current_user: CurrentUser,
    query: Result<Query<UserListQuery>, QueryRejection>,
) -> Result<Json<UserPageBody>, AppError> {
    require_admin(&current_user.user)?;
    let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![QUERY_INVALID]))?;
    let page = instance_user_service
        .read_page(&current_user.user, &query)
        .await?;
    Ok(Json(UserPageBody::from_page(page)?))
}

/// `PUT /api/instance/users/{user_id}/suspension` (SV-10.3): 204, the account suspended and its
/// sessions ended; 409 `last_admin`.
pub async fn suspend_user(
    State(instance_user_service): State<InstanceUserService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    Path(user_id): Path<String>,
) -> Result<StatusCode, AppError> {
    instance_user_service
        .set_suspended(&current_user.user, &user_id, true, client_address)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/instance/users/{user_id}/suspension` (SV-10.3): 204, the person can sign in again.
pub async fn unsuspend_user(
    State(instance_user_service): State<InstanceUserService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    Path(user_id): Path<String>,
) -> Result<StatusCode, AppError> {
    instance_user_service
        .set_suspended(&current_user.user, &user_id, false, client_address)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `PUT /api/instance/users/{user_id}/role` (SV-10.4): 204, the account has the role; 400
/// `invalid_json`, 422 `invalid_role`, 409 `last_admin`.
pub async fn set_user_role(
    State(instance_user_service): State<InstanceUserService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    Path(user_id): Path<String>,
    request: Result<Json<InstanceRoleRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    require_admin(&current_user.user)?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    instance_user_service
        .set_role(&current_user.user, &user_id, &request.role, client_address)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
