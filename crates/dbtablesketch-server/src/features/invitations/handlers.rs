//! The invitation endpoints: parse, call the service, answer. A token comes in a body only, never
//! in a path or a query, so no log or proxy holds it.

use axum::Json;
use axum::extract::rejection::JsonRejection;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::Response;

use super::app_url::AppUrl;
use super::dto::{
    AcceptedInvitationBody, InvitationTokenRequest, InviteToDiagramRequest,
    InviteToInstanceRequest, InviteToTeamRequest, InvitedSignUpRequest, MadeInvitationBody,
    OpenedInvitationBody, PendingInvitationBody,
};
use super::invitation::Invitation;
use super::service::{InvitationService, InvitedSignUpInput};
use super::token::InvitationToken;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::cookie::SessionCookies;
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::handlers::signed_in_answer;
use crate::features::auth::session_service::SessionService;
use crate::features::instance::service::require_admin;

/// `POST /api/teams/{team_id}/invitations` (TM-01.2): 201 with the invitation and its link; 400
/// `invalid_json`, 422 `invalid_fields` or `invalid_role`, 403 `forbidden`.
pub async fn invite_to_team(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
    AppUrl(app_url): AppUrl,
    Path(team_id): Path<String>,
    request: Result<Json<InviteToTeamRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<MadeInvitationBody>), AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let made = invitation_service
        .invite_to_team(
            &current_user.user,
            &team_id,
            &request.email,
            &request.role,
            request.send_email,
        )
        .await?;
    Ok((
        StatusCode::CREATED,
        Json(MadeInvitationBody::new(made, &app_url)?),
    ))
}

/// `POST /api/diagrams/{diagram_id}/invitations` (TM-06.1): 201 with the invitation and its link;
/// 400 `invalid_json`, 422 `invalid_fields`, `invalid_level` or `guest_level`, 404 `not_found`, 403
/// `forbidden`.
pub async fn invite_to_diagram(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
    AppUrl(app_url): AppUrl,
    Path(diagram_id): Path<String>,
    request: Result<Json<InviteToDiagramRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<MadeInvitationBody>), AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let made = invitation_service
        .invite_to_diagram(
            &current_user.user,
            &diagram_id,
            &request.email,
            &request.level,
            request.send_email,
        )
        .await?;
    Ok((
        StatusCode::CREATED,
        Json(MadeInvitationBody::new(made, &app_url)?),
    ))
}

/// `GET /api/teams/{team_id}/invitations`: 200 with the pending invitations by email, without
/// their links; 403 `forbidden`.
pub async fn list_team_invitations(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
    Path(team_id): Path<String>,
) -> Result<Json<Vec<PendingInvitationBody>>, AppError> {
    let invitations = invitation_service
        .list_of_team(&current_user.user, &team_id)
        .await?;
    pending_bodies(invitations)
}

fn pending_bodies(
    invitations: Vec<Invitation>,
) -> Result<Json<Vec<PendingInvitationBody>>, AppError> {
    let bodies = invitations
        .into_iter()
        .map(PendingInvitationBody::from_invitation)
        .collect::<Result<_, AppError>>()?;
    Ok(Json(bodies))
}

/// `POST /api/instance/invitations` (SV-10.2): 201 with the invitation and its link; 403 `forbidden`,
/// 400 `invalid_json`, 422 `invalid_fields`.
pub async fn invite_to_instance(
    State(invitation_service): State<InvitationService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    AppUrl(app_url): AppUrl,
    request: Result<Json<InviteToInstanceRequest>, JsonRejection>,
) -> Result<(StatusCode, Json<MadeInvitationBody>), AppError> {
    require_admin(&current_user.user)?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let made = invitation_service
        .invite_to_instance(
            &current_user.user,
            &request.email,
            request.send_email,
            client_address,
        )
        .await?;
    Ok((
        StatusCode::CREATED,
        Json(MadeInvitationBody::new(made, &app_url)?),
    ))
}

/// `GET /api/instance/invitations`: 200 with the pending invitations to the instance by email, without
/// their links; 403 `forbidden`.
pub async fn list_instance_invitations(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
) -> Result<Json<Vec<PendingInvitationBody>>, AppError> {
    let invitations = invitation_service
        .list_of_instance(&current_user.user)
        .await?;
    pending_bodies(invitations)
}

/// `DELETE /api/instance/invitations/{invitation_id}`: 204, also when there is none; 403 `forbidden`.
pub async fn revoke_instance_invitation(
    State(invitation_service): State<InvitationService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    Path(invitation_id): Path<String>,
) -> Result<StatusCode, AppError> {
    invitation_service
        .revoke_from_instance(&current_user.user, &invitation_id, client_address)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/teams/{team_id}/invitations/{invitation_id}`: 204, also when there is none; 403
/// `forbidden`.
pub async fn revoke_team_invitation(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
    Path((team_id, invitation_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    invitation_service
        .revoke_from_team(&current_user.user, &team_id, &invitation_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/diagrams/{diagram_id}/invitations/{invitation_id}` (TM-06.5): 204, also when there
/// is none; 404 `not_found`, 403 `forbidden`.
pub async fn revoke_diagram_invitation(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
    Path((diagram_id, invitation_id)): Path<(String, String)>,
) -> Result<StatusCode, AppError> {
    invitation_service
        .revoke_from_diagram(&current_user.user, &diagram_id, &invitation_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `POST /api/teams/{team_id}/invitations/{invitation_id}/send-again` (TM-09.4): 200 with the
/// invitation and its new link, also when no mail can be sent; 403 `forbidden`, 404
/// `invitation_not_found`.
pub async fn send_team_invitation_again(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
    AppUrl(app_url): AppUrl,
    Path((team_id, invitation_id)): Path<(String, String)>,
) -> Result<Json<MadeInvitationBody>, AppError> {
    let renewed = invitation_service
        .send_again_to_team(&current_user.user, &team_id, &invitation_id)
        .await?;
    Ok(Json(MadeInvitationBody::new(renewed, &app_url)?))
}

/// `POST /api/diagrams/{diagram_id}/invitations/{invitation_id}/send-again` (TM-09.4), as for a
/// team; 404 `not_found` or `invitation_not_found`, 403 `forbidden`.
pub async fn send_diagram_invitation_again(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
    AppUrl(app_url): AppUrl,
    Path((diagram_id, invitation_id)): Path<(String, String)>,
) -> Result<Json<MadeInvitationBody>, AppError> {
    let renewed = invitation_service
        .send_again_to_diagram(&current_user.user, &diagram_id, &invitation_id)
        .await?;
    Ok(Json(MadeInvitationBody::new(renewed, &app_url)?))
}

/// `POST /api/instance/invitations/{invitation_id}/send-again` (TM-09.4), as for a team; 403
/// `forbidden`, 404 `invitation_not_found`.
pub async fn send_instance_invitation_again(
    State(invitation_service): State<InvitationService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    AppUrl(app_url): AppUrl,
    Path(invitation_id): Path<String>,
) -> Result<Json<MadeInvitationBody>, AppError> {
    let renewed = invitation_service
        .send_again_to_instance(&current_user.user, &invitation_id, client_address)
        .await?;
    Ok(Json(MadeInvitationBody::new(renewed, &app_url)?))
}

/// `POST /api/invitations/read` (TM-01.3), which needs no session: 200 with what the invitation is
/// about; 400 `invalid_json`, 404 `invitation_not_found`.
pub async fn read_invitation(
    State(invitation_service): State<InvitationService>,
    request: Result<Json<InvitationTokenRequest>, JsonRejection>,
) -> Result<Json<OpenedInvitationBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let opened = invitation_service
        .read(&InvitationToken::from_request(request.token))
        .await?;
    Ok(Json(opened.into()))
}

/// `POST /api/invitations/accept` (TM-01.4, TM-01.6): 200 with the team or the diagram the
/// person can open now; 400 `invalid_json`, 404 `invitation_not_found`, 403 `invitation_email_mismatch`.
pub async fn accept_invitation(
    State(invitation_service): State<InvitationService>,
    current_user: CurrentUser,
    request: Result<Json<InvitationTokenRequest>, JsonRejection>,
) -> Result<Json<AcceptedInvitationBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let accepted = invitation_service
        .accept(
            &current_user.user,
            &InvitationToken::from_request(request.token),
        )
        .await?;
    Ok(Json(accepted.into()))
}

/// `POST /api/invitations/sign-up` (TM-01.5, SV-10.2): 201 with the new member, signed in (SV-04.4's
/// cookie); 403 `sign_up_closed` and 429 `too_many_sign_ins` before anything about the body is told,
/// then 400 `invalid_json`, 404 `invitation_not_found`, 422 `invalid_fields` and 409 `email_taken`.
pub async fn sign_up_with_invitation(
    State(invitation_service): State<InvitationService>,
    State(session_service): State<SessionService>,
    State(session_cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    request: Result<Json<InvitedSignUpRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    let input = request
        .map(|Json(request)| InvitedSignUpInput {
            token: InvitationToken::from_request(request.token),
            name: request.name,
            password: request.password,
        })
        .map_err(|_| AppError::InvalidJson);
    let user = invitation_service.sign_up(input, client_address).await?;
    let started_session = session_service.start_session(user).await?;
    Ok(signed_in_answer(
        StatusCode::CREATED,
        started_session,
        session_cookies,
    ))
}
