//! The team endpoints: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`), and every one below a team answers 404 `not_found` to whoever is not in it.

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;

use super::dto::{
    AddClaimValueRequest, ChangeRoleRequest, ClaimValueBody, DeleteTeamRequest,
    RemoveClaimValueRequest, TeamBody, TeamMemberBody, TeamNameRequest,
};
use super::service::TeamService;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::current_user::CurrentUser;

/// `POST /api/teams` (TM-01.1): 201 with the team, whose owner is whoever asked; 400
/// `invalid_json`, 422 `invalid_fields`.
pub async fn create_team(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    request: Result<Json<TeamNameRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<TeamBody>), AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let team = team_service
        .create(&current_user.user, &request.name)
        .await?;
    Ok((StatusCode::CREATED, Json(team.into())))
}

/// `GET /api/teams` (TM-01.1): 200 with the person's teams by name, each with their role.
pub async fn list_teams(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
) -> Result<Json<Vec<TeamBody>>, AppError> {
    let teams = team_service.list(&current_user.user).await?;
    Ok(Json(teams.into_iter().map(TeamBody::from).collect()))
}

/// `GET /api/teams/{team_id}`: 200 with the team.
pub async fn read_team(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
) -> Result<Json<TeamBody>, AppError> {
    let team = team_service.find(&current_user.user, &team_id).await?;
    Ok(Json(team.into()))
}

/// `PATCH /api/teams/{team_id}`: 200 with the team under its new name; 400 `invalid_json`, 422
/// `invalid_fields`, 403 `forbidden`.
pub async fn rename_team(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    request: Result<Json<TeamNameRequest>, JsonRejection>,
) -> Result<Json<TeamBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let team = team_service
        .rename(&current_user.user, &team_id, &request.name)
        .await?;
    Ok(Json(team.into()))
}

/// `DELETE /api/teams/{team_id}` (TM-01.8): 204; 400 `invalid_json`, 403 `forbidden`, 422
/// `confirmation_mismatch`.
pub async fn delete_team(
    State(team_service): State<TeamService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    request: Result<Json<DeleteTeamRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    team_service
        .delete(
            &current_user.user,
            &team_id,
            &request.confirmation,
            client_address,
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/teams/{team_id}/members`: 200 with the members by name.
pub async fn list_members(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
) -> Result<Json<Vec<TeamMemberBody>>, AppError> {
    let members = team_service
        .list_members(&current_user.user, &team_id)
        .await?;
    Ok(Json(
        members.into_iter().map(TeamMemberBody::from).collect(),
    ))
}

/// `PATCH /api/teams/{team_id}/members/{user_id}` (TM-02.3, TM-02.4): 200 with the member; 400
/// `invalid_json`, 422 `invalid_role`, 403 `forbidden`, 404 `not_found` for nobody in the team, 409
/// `last_owner` or `managed_by_provider` (TM-10.4).
pub async fn change_role(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path((team_id, member_user_id)): Path<(String, String)>,
    request: Result<Json<ChangeRoleRequest>, JsonRejection>,
) -> Result<Json<TeamMemberBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let member = team_service
        .change_role(&current_user.user, &team_id, &member_user_id, &request.role)
        .await?;
    Ok(Json(member.into()))
}

/// `DELETE /api/teams/{team_id}/members/{user_id}` (TM-01.7): 204; 403 `forbidden`, 404 `not_found`
/// for nobody in the team, 409 `last_owner` or `managed_by_provider` (TM-10.4).
pub async fn remove_member(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path((team_id, member_user_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    team_service
        .remove_member(&current_user.user, &team_id, &member_user_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/teams/{team_id}/members/me` (TM-01.7): 204; 409 `last_owner`.
pub async fn leave_team(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
) -> Result<StatusCode, AppError> {
    team_service.leave(&current_user.user, &team_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/teams/{team_id}/claim-values` (TM-10.1): 200 with the values by name; 403 `forbidden`, 404
/// `not_found` while the instance admin has named no claim.
pub async fn list_claim_values(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
) -> Result<Json<Vec<ClaimValueBody>>, AppError> {
    let claim_values = team_service
        .list_claim_values(&current_user.user, &team_id)
        .await?;
    Ok(Json(
        claim_values.into_iter().map(ClaimValueBody::from).collect(),
    ))
}

/// `POST /api/teams/{team_id}/claim-values` (TM-10.1): 201 with the value, also for one the team has,
/// which gets the role; 400 `invalid_json`, 422 `invalid_fields` or `invalid_role`, 403 `forbidden`, 404
/// `not_found` while the instance admin has named no claim.
pub async fn add_claim_value(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    request: Result<Json<AddClaimValueRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<ClaimValueBody>), AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let claim_value = team_service
        .add_claim_value(&current_user.user, &team_id, &request.value, &request.role)
        .await?;
    Ok((StatusCode::CREATED, Json(claim_value.into())))
}

/// `DELETE /api/teams/{team_id}/claim-values` (TM-10.6): 204; 400 `invalid_json`, 403 `forbidden`, 404
/// `not_found` for a value the team does not have, and while the instance admin has named no claim.
pub async fn remove_claim_value(
    State(team_service): State<TeamService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
    request: Result<Json<RemoveClaimValueRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    team_service
        .remove_claim_value(&current_user.user, &team_id, &request.value)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
