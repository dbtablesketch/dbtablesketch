//! The endpoints that make, list and revoke API tokens: parse, call the service, answer. Every one
//! needs a session (401 `unauthenticated`); a token opens none of them (AP-01.5).

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::header::CACHE_CONTROL;
use axum::http::{HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};

use super::dto::{ApiTokenBody, CreateApiTokenRequest, IssuedApiTokenBody, TeamApiTokenBody};
use super::service::{ApiTokenRequest, ApiTokenService};
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::current_user::CurrentUser;

/// `POST /api/account/tokens` (AP-01.1, AP-01.2): 201 with the token, which no other answer has; 400
/// `invalid_json`, 422 `invalid_fields` or `wrong_password`, 403 `sign_in_again` (TM-08.9), 404
/// `not_found` for a team the person is not in, 429 `too_many_sign_ins`.
pub async fn create_api_token(
    State(api_token_service): State<ApiTokenService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<CreateApiTokenRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let issued = api_token_service
        .create(
            &current_user,
            ApiTokenRequest {
                name: request.name,
                team_id: request.team_id,
                scope: request.scope,
                expires_in_days: request.expires_in_days,
                current_password: request.current_password,
                client_address,
            },
        )
        .await?;
    let cache_control = HeaderValue::from_static("no-store");
    Ok((
        StatusCode::CREATED,
        [(CACHE_CONTROL, cache_control)],
        Json(IssuedApiTokenBody::from_issued(issued)?),
    )
        .into_response())
}

/// `GET /api/account/tokens`: 200 with the person's own tokens, the newest first.
pub async fn list_own_api_tokens(
    State(api_token_service): State<ApiTokenService>,
    current_user: CurrentUser,
) -> Result<Json<Vec<ApiTokenBody>>, AppError> {
    let tokens = api_token_service.list_own(&current_user.user).await?;
    let bodies = tokens.into_iter().map(ApiTokenBody::from_stored);
    Ok(Json(bodies.collect::<Result<_, _>>()?))
}

/// `DELETE /api/account/tokens/{token_id}` (AP-01.7): 204; 404 `not_found`, also for another person's.
pub async fn revoke_own_api_token(
    State(api_token_service): State<ApiTokenService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    Path(token_id): Path<String>,
) -> Result<StatusCode, AppError> {
    api_token_service
        .revoke_own(&current_user.user, &token_id, client_address)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/teams/{team_id}/tokens` (AP-01.7): 200 with the tokens that open the team, the newest
/// first, each with its person; 403 `forbidden`, 404 `not_found`.
pub async fn list_team_api_tokens(
    State(api_token_service): State<ApiTokenService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
) -> Result<Json<Vec<TeamApiTokenBody>>, AppError> {
    let tokens = api_token_service
        .list_of_team(&current_user.user, &team_id)
        .await?;
    let bodies = tokens.into_iter().map(TeamApiTokenBody::from_team_token);
    Ok(Json(bodies.collect::<Result<_, _>>()?))
}

/// `DELETE /api/teams/{team_id}/tokens/{token_id}` (AP-01.7): 204; 403 `forbidden`, 404 `not_found`,
/// also for a token that does not open this team.
pub async fn revoke_team_api_token(
    State(api_token_service): State<ApiTokenService>,
    current_user: CurrentUser,
    Path((team_id, token_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    api_token_service
        .revoke_of_team(&current_user.user, &team_id, &token_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
