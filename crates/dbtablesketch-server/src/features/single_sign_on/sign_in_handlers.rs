//! The way to the provider and back. A browser opens both addresses as pages, so it is led on to a page
//! also when something is refused; anything else gets the API's answer.

use std::net::IpAddr;

use axum::Json;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::extract::{Query, State};
use axum::http::header::{ACCEPT, CACHE_CONTROL, REFERRER_POLICY, SET_COOKIE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{AppendHeaders, IntoResponse, Redirect, Response};
use serde::{Deserialize, Serialize};

use super::connecting::ProviderConnectionService;
use super::sign_in_attempt::{ATTEMPT_LIFETIME, AttemptPurpose};
use super::sign_in_service::{
    AcceptedAnswer, ProviderAnswer, ProviderSignInService, RefusalPage, StartedAttempt,
};
use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::cookie::{
    PROVIDER_SIGN_IN_COOKIE_NAME, SessionCookies, cookie_from_headers, session_token_from_headers,
};
use crate::features::invitations::token::InvitationToken;

/// The query of the way to the provider.
#[derive(Deserialize)]
pub struct StartQuery {
    next: Option<String>,
}

/// The body of the way to the provider from `/invite`. Not `Debug`: it holds the token.
#[derive(Deserialize)]
pub struct StartWithInvitationRequest {
    invitation_token: String,
    next: Option<String>,
}

/// Where the page sends its browser.
#[derive(Serialize)]
pub struct ProviderAddressBody {
    provider_address: String,
}

/// The query of the way back. Not `Debug`: it holds the code and the state.
#[derive(Deserialize)]
pub struct CallbackQuery {
    state: Option<String>,
    code: Option<String>,
    iss: Option<String>,
}

/// `GET /api/auth/oidc/start?next=` (TM-08.3): 303 to the provider, with the attempt's cookie. 404
/// without a provider, 401 `sign_in_failed` when it cannot be asked, 429 `too_many_sign_ins`.
pub async fn start_provider_sign_in(
    State(sign_in_service): State<ProviderSignInService>,
    State(cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    headers: HeaderMap,
    query: Result<Query<StartQuery>, QueryRejection>,
) -> Response {
    let next = query.ok().and_then(|Query(query)| query.next);
    let answer = match sign_in_service.start(next.as_deref(), client_address).await {
        Ok(started) => {
            let cookie = cookies.set_provider_sign_in(&started.browser_token, ATTEMPT_LIFETIME);
            (
                AppendHeaders([(SET_COOKIE, cookie)]),
                Redirect::to(&started.provider_address),
            )
                .into_response()
        }
        Err(error) => refusal(error, &headers, &RefusalPage::SignIn { next: None }),
    };
    kept_private(answer)
}

/// `POST /api/auth/oidc/start` (TM-08.5): the same from `/invite`, with the invitation's token in the
/// body, since an address is kept in histories and in the logs of proxies. 200 with the address at the
/// provider for the page to open, and the attempt's cookie. 404 without a provider and 404
/// `invitation_not_found`, 400 `invalid_json`, 401 `sign_in_failed`, 429 `too_many_sign_ins`.
pub async fn start_provider_sign_in_with_invitation(
    State(sign_in_service): State<ProviderSignInService>,
    State(cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    request: Result<Json<StartWithInvitationRequest>, JsonRejection>,
) -> Result<Response, AppError> {
    sign_in_service.ensure_provider().await?;
    let Json(request) = request.map_err(|_| AppError::InvalidJson)?;
    let token = InvitationToken::from_request(request.invitation_token);
    let started = sign_in_service
        .start_with_invitation(&token, request.next.as_deref(), client_address)
        .await?;
    Ok(provider_address_answer(started, cookies))
}

/// 200 with the address at the provider for a page to open, and the attempt's cookie.
pub(super) fn provider_address_answer(
    started: StartedAttempt,
    cookies: SessionCookies,
) -> Response {
    let cookie = cookies.set_provider_sign_in(&started.browser_token, ATTEMPT_LIFETIME);
    let body = ProviderAddressBody {
        provider_address: started.provider_address,
    };
    kept_private((AppendHeaders([(SET_COOKIE, cookie)]), Json(body)).into_response())
}

/// `GET /api/auth/oidc/callback` (TM-08.3 to TM-08.5, TM-08.7): 303 to the page asked for, or to what an
/// invitation let the person into, signed in. 401 `sign_in_failed`, 403 `no_account`,
/// `invitation_email_mismatch` or `account_suspended`, 404 without a provider, 429 `too_many_sign_ins`.
/// For somebody who connects their account or signs in again (TM-08.6, TM-08.9) 303 to the page that
/// asked, with the session they have; also 409 `identity_in_use` or `already_connected`, and 403
/// `sign_in_again`.
pub async fn finish_provider_sign_in(
    State(sign_in_service): State<ProviderSignInService>,
    State(connection_service): State<ProviderConnectionService>,
    State(cookies): State<SessionCookies>,
    ClientAddress(client_address): ClientAddress,
    headers: HeaderMap,
    query: Result<Query<CallbackQuery>, QueryRejection>,
) -> Response {
    // A query that cannot be read, such as one with two states, has none.
    let (state, code, issuer) = match query {
        Ok(Query(query)) => (query.state, query.code, query.iss),
        Err(_) => (None, None, None),
    };
    let provider_answer = ProviderAnswer {
        state,
        code,
        issuer,
        browser_token: cookie_from_headers(&headers, PROVIDER_SIGN_IN_COOKIE_NAME),
    };
    let answer = match sign_in_service
        .accept(provider_answer, client_address)
        .await
    {
        Ok(accepted) => {
            let finished = match accepted.purpose() {
                AttemptPurpose::SignIn => {
                    sign_in(&sign_in_service, &accepted, client_address, cookies).await
                }
                AttemptPurpose::Connect { .. } | AttemptPurpose::SignInAgain { .. } => {
                    let session_token = session_token_from_headers(&headers);
                    connection_service
                        .finish(&accepted, session_token.as_deref(), client_address)
                        .await
                        .map(|()| Redirect::to(accepted.next()).into_response())
                }
            };
            finished.unwrap_or_else(|error| refusal(error, &headers, &accepted.refusal_page()))
        }
        Err(refused) => refusal(refused.error, &headers, &refused.page),
    };
    let mut answer = kept_private(answer);
    // The attempt is over either way.
    answer
        .headers_mut()
        .append(SET_COOKIE, cookies.clear_provider_sign_in());
    answer
}

/// Signs somebody in and leads them to their page.
async fn sign_in(
    sign_in_service: &ProviderSignInService,
    accepted: &AcceptedAnswer,
    client_address: IpAddr,
    cookies: SessionCookies,
) -> Result<Response, AppError> {
    let signed_in = sign_in_service.sign_in(accepted, client_address).await?;
    let started_session = signed_in.started_session;
    let session_cookie = cookies.set(started_session.token.as_str(), started_session.lifetime);
    Ok((
        AppendHeaders([(SET_COOKIE, session_cookie)]),
        Redirect::to(&signed_in.page),
    )
        .into_response())
}

/// The answer to a refusal: the page given with the error's code when a browser opens the address as a
/// page, else the error itself. A server without a provider has nothing
/// here for anybody (TM-08.2).
fn refusal(error: AppError, headers: &HeaderMap, page: &RefusalPage) -> Response {
    let code = error.code();
    // Made for a browser as well: this is what writes an unexpected failure to the log.
    let answer = error.into_response();
    if answer.status() == StatusCode::NOT_FOUND || !is_opened_as_page(headers) {
        return answer;
    }
    Redirect::to(&page.address(code)).into_response()
}

/// Whether a browser asks for a page, as every one does when it follows a link or a redirect.
fn is_opened_as_page(headers: &HeaderMap) -> bool {
    headers
        .get_all(ACCEPT)
        .iter()
        .filter_map(|accept| accept.to_str().ok())
        .any(|accept| accept.contains("text/html"))
}

/// The answer with headers that keep the addresses of the two ways, with the code and the state, out of
/// every cache and out of the `Referer` of what comes next.
fn kept_private(mut answer: Response) -> Response {
    let headers = answer.headers_mut();
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(REFERRER_POLICY, HeaderValue::from_static("no-referrer"));
    answer
}
