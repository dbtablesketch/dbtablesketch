//! The auth endpoints: parse, call the service, answer.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;
use axum::http::header::SET_COOKIE;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};

use super::client_address::ClientAddress;
use super::cookie::{SessionCookies, cleared_cookie_answer, session_token_from_headers};
use super::current_user::CurrentUser;
use super::dto::{
    SessionBody, SetupRequest, SetupStatusBody, SignInRequest, SignUpRequest, SignedOutBody,
    UserBody,
};
use super::repository::SignedInWith;
use super::session_service::{SessionService, SignInInput, StartedSession};
use super::setup_service::{SetupInput, SetupService};
use super::sign_up_service::{SignUpInput, SignUpService};
use crate::error::AppError;
use crate::features::assistant::answering::AnsweringService;
use crate::features::single_sign_on::sign_out::ProviderSignOutService;

/// `GET /api/setup` (SV-03.6): whether setup asks for the token, while no user exists; 409
/// `already_set_up` after.
pub async fn setup_status(
    State(setup_service): State<SetupService>,
) -> Result<Json<SetupStatusBody>, AppError> {
    let status = setup_service.status().await?;
    Ok(Json(SetupStatusBody {
        token_required: status.is_token_required,
    }))
}

/// `POST /api/setup` (SV-03.3): 201 with the admin, signed in (SV-04.4's cookie); 409
/// `already_set_up`, 403 `setup_token_invalid`, 422 `invalid_fields`.
pub async fn setup(
    State(setup_service): State<SetupService>,
    State(session_service): State<SessionService>,
    State(session_cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    request: Result<Json<SetupRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let user = setup_service
        .create_instance_admin(SetupInput {
            setup_token: request.setup_token,
            name: request.name,
            email: request.email,
            password: request.password,
            client_address,
        })
        .await?;
    let started_session = session_service.start_session(user).await?;
    Ok(signed_in_answer(
        StatusCode::CREATED,
        started_session,
        session_cookies,
    ))
}

/// `POST /api/auth/sign-up` (SV-05.6, AC-01.2, AC-01.3): 201 with the new member, signed in
/// (SV-04.4's cookie); 403 `sign_up_closed` and 429 `too_many_sign_ins` before the body is read,
/// then 400 `invalid_json`, 422 `invalid_fields` and 409 `email_taken`.
pub async fn sign_up(
    State(sign_up_service): State<SignUpService>,
    State(session_service): State<SessionService>,
    State(session_cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    request: Result<Json<SignUpRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    sign_up_service
        .ensure_sign_up_allowed(client_address)
        .await?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let user = sign_up_service
        .sign_up(SignUpInput {
            name: request.name,
            email: request.email,
            password: request.password,
            client_address,
        })
        .await?;
    let started_session = session_service.start_session(user).await?;
    Ok(signed_in_answer(
        StatusCode::CREATED,
        started_session,
        session_cookies,
    ))
}

/// `POST /api/auth/sign-in` (SV-04.2, SV-04.3): 200 with the user and the session cookie; 401
/// `invalid_credentials`, 422 `invalid_fields` for an empty email or password, 429
/// `too_many_sign_ins` with `Retry-After` (SV-04.11).
pub async fn sign_in(
    State(session_service): State<SessionService>,
    State(session_cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    request: Result<Json<SignInRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let started_session = session_service
        .sign_in(SignInInput {
            email: request.email,
            password: request.password,
            client_address,
        })
        .await?;
    Ok(signed_in_answer(
        StatusCode::OK,
        started_session,
        session_cookies,
    ))
}

/// `GET /api/auth/session` (SV-04.2): 200 with the signed-in user, and while there is an assistant for
/// them with the host and the model it asks (AI-01.4), whose key that is (AI-13.4) and the messages they
/// have left today (AI-11.6); unless it asks with their own key, whether they could use one (AI-13.4,
/// AI-13.6); 401 `unauthenticated`.
pub async fn current_session(
    State(answering_service): State<AnsweringService>,
    current_user: CurrentUser,
) -> Result<Json<SessionBody>, AppError> {
    let shown_assistant = answering_service
        .shown_assistant(&current_user.user.id)
        .await?;
    Ok(Json(SessionBody {
        user: current_user.user.into(),
        assistant: shown_assistant.provider,
        can_use_own_ai_key: shown_assistant.can_use_own_key,
    }))
}

/// `POST /api/auth/sign-out` (SV-04.9): ends this browser's session when there is one and clears
/// the cookie; 204 either way. For a session from a provider that has an address to sign out at, 200
/// with that address, which the page offers and nobody is sent to unasked (TM-08.9).
pub async fn sign_out(
    State(session_service): State<SessionService>,
    State(provider_sign_out): State<ProviderSignOutService>,
    State(session_cookies): State<SessionCookies>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let ended_session = match session_token_from_headers(&headers) {
        Some(token) => session_service.sign_out(&token).await?,
        None => None,
    };
    if ended_session == Some(SignedInWith::Provider)
        && let Some(provider_sign_out) = provider_sign_out.find().await
    {
        let cookie = session_cookies.clear();
        let body = SignedOutBody { provider_sign_out };
        return Ok(([(SET_COOKIE, cookie)], Json(body)).into_response());
    }
    Ok(cleared_cookie_answer(session_cookies))
}

/// `POST /api/auth/sign-out-everywhere` (SV-04.9): ends every session of the signed-in user and
/// clears the cookie; 204, or 401 `unauthenticated`.
pub async fn sign_out_everywhere(
    State(session_service): State<SessionService>,
    State(session_cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
) -> Result<Response, AppError> {
    session_service
        .sign_out_everywhere(&current_user.user.id, client_address)
        .await?;
    Ok(cleared_cookie_answer(session_cookies))
}

/// The user and the new session's cookie.
pub(crate) fn signed_in_answer(
    status: StatusCode,
    started_session: StartedSession,
    session_cookies: SessionCookies,
) -> Response {
    let cookie = session_cookies.set(started_session.token.as_str(), started_session.lifetime);
    let body: UserBody = started_session.user.into();
    (status, [(SET_COOKIE, cookie)], Json(body)).into_response()
}
