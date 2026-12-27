//! The confirmation's endpoints: parse, call the service, answer. Both need a session (401
//! `unauthenticated`). The token comes in a body only, never in a path or a query, so no log or proxy
//! holds it.

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;

use super::dto::ConfirmEmailRequest;
use super::service::EmailConfirmationService;
use crate::error::AppError;
use crate::features::auth::current_user::CurrentUser;

/// `POST /api/account/email-confirmation` (AC-06.1): 202 without a body once the mail waits to be
/// sent to the account's address; 409 `email_not_configured` or `email_already_confirmed`, 429
/// `too_many_email_confirmations`.
pub async fn send_confirmation(
    State(email_confirmation): State<EmailConfirmationService>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    email_confirmation.send_link(current_user.user).await?;
    Ok(StatusCode::ACCEPTED)
}

/// `PUT /api/account/email-confirmation` (AC-06.1): 204 once the address is confirmed; 400
/// `invalid_json`, and 404 `confirmation_not_found` for every token that does not work for this
/// account, also one that works for another.
pub async fn confirm_email(
    State(email_confirmation): State<EmailConfirmationService>,
    current_user: CurrentUser,
    request: Result<Json<ConfirmEmailRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    email_confirmation
        .confirm(&current_user.user.id, &request.token)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
