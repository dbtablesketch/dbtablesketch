//! The account endpoints: parse, call the service, answer. Every one needs a session (401
//! `unauthenticated`).

use axum::Json;
use axum::extract::State;
use axum::extract::rejection::JsonRejection;
use axum::http::StatusCode;
use axum::response::Response;

use super::account_service::{AccountDeletion, AccountService, PasswordChange, ProfileChange};
use super::dto::{
    AccountBody, AccountFacts, ChangePasswordRequest, DeleteAccountRequest, UpdateAccountRequest,
};
use super::repository::User;
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::cookie::{SessionCookies, cleared_cookie_answer};
use crate::features::auth::current_user::CurrentUser;
use crate::features::instance::service::InstanceSettingsService;
use crate::features::single_sign_on::connecting::ProviderConnectionService;
use crate::state::AppState;

/// `GET /api/account` (AC-01.5, AC-06.1, TM-08.6): 200 with the signed-in user, whether their address
/// is confirmed, whether they have a password and whether they are connected to the provider, whether the
/// API for programs is on (AP-10.8) and the server's public address (MC-05.3).
pub async fn read_account(
    State(account_service): State<AccountService>,
    State(connection_service): State<ProviderConnectionService>,
    State(instance_settings): State<InstanceSettingsService>,
    State(app_state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<AccountBody>, AppError> {
    let user = current_user.user;
    account_body(
        &account_service,
        &connection_service,
        &instance_settings,
        app_state.public_url,
        user,
    )
    .await
}

/// `PATCH /api/account` (AC-01.5, AC-01.7): 200 with the user as stored now; 400 `invalid_json`,
/// 422 `invalid_fields` or `wrong_password`, 403 `sign_in_again` (TM-08.9), 409 `email_taken`, 429 `too_many_sign_ins`.
pub async fn update_account(
    State(account_service): State<AccountService>,
    State(connection_service): State<ProviderConnectionService>,
    State(instance_settings): State<InstanceSettingsService>,
    State(app_state): State<AppState>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<UpdateAccountRequest>, JsonRejection>,
) -> Result<Json<AccountBody>, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let updated_user = account_service
        .update_profile(
            &current_user,
            ProfileChange {
                name: request.name,
                email: request.email,
                current_password: request.current_password,
                client_address,
            },
        )
        .await?;
    account_body(
        &account_service,
        &connection_service,
        &instance_settings,
        app_state.public_url,
        updated_user,
    )
    .await
}

async fn account_body(
    account_service: &AccountService,
    connection_service: &ProviderConnectionService,
    instance_settings: &InstanceSettingsService,
    public_url: Option<String>,
    user: User,
) -> Result<Json<AccountBody>, AppError> {
    let facts = AccountFacts {
        email_confirmed: account_service.is_email_confirmed(&user).await?,
        has_password: account_service.has_password(&user).await?,
        provider_connected: connection_service.is_connected(&user.id).await?,
        teams_from_provider: connection_service.list_team_names(&user.id).await?,
    };
    let api_open = instance_settings.read().await?.api_open;
    Ok(Json(AccountBody::new(user, facts, api_open, public_url)))
}

/// `POST /api/account/password` (AC-01.6, AC-01.7): 204, this session kept and every other one
/// ended; 400 `invalid_json`, 422 `wrong_password` or `invalid_fields`, 403 `sign_in_again`, 429
/// `too_many_sign_ins`.
pub async fn change_password(
    State(account_service): State<AccountService>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<ChangePasswordRequest>, JsonRejection>,
) -> Result<StatusCode, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    account_service
        .change_password(
            &current_user,
            PasswordChange {
                current_password: request.current_password,
                new_password: request.new_password,
                client_address,
            },
        )
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/account` (AC-02.2, AC-02.5): 204 with the cookie cleared, the user, their
/// diagrams and sessions deleted; 400 `invalid_json`, 409 `last_admin` or
/// `last_owner` with the names of the `teams` (TM-01.9), 422 `confirmation_mismatch` or
/// `wrong_password`, 403 `sign_in_again`, 429 `too_many_sign_ins`, each deleting nothing.
pub async fn delete_account(
    State(account_service): State<AccountService>,
    State(session_cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    current_user: CurrentUser,
    request: Result<Json<DeleteAccountRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    account_service
        .delete_account(
            &current_user,
            AccountDeletion {
                password: request.password,
                confirmation: request.confirmation,
                client_address,
            },
        )
        .await?;
    Ok(cleared_cookie_answer(session_cookies))
}
