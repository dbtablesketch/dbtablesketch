//! The password reset's endpoints: parse, call the service, answer. The token comes in a body only,
//! never in a path or a query, so no log or proxy holds it.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;

use super::dto::{NewPasswordRequest, ResetLinkRequest};
use super::service::ResetByMailService;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;

/// `POST /api/auth/password-reset` (AC-05.2): 202 without a body, whether or not the address has an
/// account; 409 `email_not_configured` and 429 `too_many_password_resets` before the body is read,
/// then 400 `invalid_json` and 422 `invalid_fields` for a text that is no address.
pub async fn request_reset_link(
    State(reset_by_mail): State<ResetByMailService>,
    ClientAddress(client_address): ClientAddress,
    request: Result<Json<ResetLinkRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    reset_by_mail.ensure_request_allowed(client_address).await?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    reset_by_mail.request_link(request.email)?;
    Ok(StatusCode::ACCEPTED)
}

/// `PUT /api/auth/password-reset` (AC-05.4, AC-05.5): 200 without a body once the new password is
/// set, and no session; 422 `invalid_fields` for a password that breaks its rule, which leaves the link working,
/// and 404 `reset_link_not_found`.
pub async fn set_new_password(
    State(reset_by_mail): State<ResetByMailService>,
    ClientAddress(client_address): ClientAddress,
    request: Result<Json<NewPasswordRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    reset_by_mail
        .set_new_password(&request.token, request.password, client_address)
        .await?;
    Ok(StatusCode::OK)
}
