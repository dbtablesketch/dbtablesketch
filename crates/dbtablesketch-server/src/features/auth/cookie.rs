//! The session cookie (SV-04.4): its name and attributes, setting and clearing it, and reading
//! its token from a request. Beside it the cookie that ties a sign-in at the provider to the browser it
//! started in (TM-08.3).

use axum::extract::FromRef;
use axum::http::header::{COOKIE, SET_COOKIE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use time::Duration;

use crate::state::AppState;

/// The session cookie's name.
pub const SESSION_COOKIE_NAME: &str = "dbtablesketch_session";

/// The name of the cookie of a sign-in at the provider that is under way.
pub const PROVIDER_SIGN_IN_COOKIE_NAME: &str = "dbtablesketch_provider_sign_in";

/// Builds the `Set-Cookie` values for the server's cookies. `Secure` only when the public URL is
/// `https://`, so a local instance over plain HTTP still signs in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SessionCookies {
    is_secure: bool,
}

impl FromRef<AppState> for SessionCookies {
    fn from_ref(state: &AppState) -> Self {
        Self::new(state.has_secure_cookies())
    }
}

impl SessionCookies {
    /// Cookies with `Secure` or without.
    pub fn new(is_secure: bool) -> Self {
        Self { is_secure }
    }

    /// The cookie that holds the token for as long as its session lasts, 30 days (2,592,000 seconds)
    /// after signing in with a password.
    pub fn set(&self, token: &str, lifetime: Duration) -> HeaderValue {
        self.header_value(SESSION_COOKIE_NAME, token, lifetime)
    }

    /// The cookie with no value and `Max-Age=0`, which makes the browser drop it (SV-04.9).
    pub fn clear(&self) -> HeaderValue {
        self.header_value(SESSION_COOKIE_NAME, "", Duration::ZERO)
    }

    /// The cookie that ties a sign-in at the provider to this browser. The way back from there is a
    /// link another site opens, which `SameSite=Lax` sends it with.
    pub fn set_provider_sign_in(&self, browser_token: &str, lifetime: Duration) -> HeaderValue {
        self.header_value(PROVIDER_SIGN_IN_COOKIE_NAME, browser_token, lifetime)
    }

    /// The same without a value, once the sign-in is over.
    pub fn clear_provider_sign_in(&self) -> HeaderValue {
        self.header_value(PROVIDER_SIGN_IN_COOKIE_NAME, "", Duration::ZERO)
    }

    fn header_value(&self, name: &str, value: &str, lifetime: Duration) -> HeaderValue {
        let max_age_seconds = lifetime.whole_seconds();
        let secure = if self.is_secure { "; Secure" } else { "" };
        let cookie = format!(
            "{name}={value}; HttpOnly; SameSite=Lax; Path=/; Max-Age={max_age_seconds}{secure}"
        );
        // The token is hex and the attributes are fixed text, so the value is always valid.
        HeaderValue::from_str(&cookie).unwrap_or_else(|_| HeaderValue::from_static(""))
    }
}

/// 204 with the cookie cleared: sign-out, sign-out everywhere and a deleted account.
pub fn cleared_cookie_answer(session_cookies: SessionCookies) -> Response {
    (
        StatusCode::NO_CONTENT,
        [(SET_COOKIE, session_cookies.clear())],
    )
        .into_response()
}

/// The session cookie's token from the request's `Cookie` headers, `None` when there is none or
/// it is empty.
pub fn session_token_from_headers(headers: &HeaderMap) -> Option<String> {
    cookie_from_headers(headers, SESSION_COOKIE_NAME)
}

/// The value of the cookie with this name, `None` when there is none or it is empty.
pub fn cookie_from_headers(headers: &HeaderMap, cookie_name: &str) -> Option<String> {
    headers
        .get_all(COOKIE)
        .iter()
        .filter_map(|header| header.to_str().ok())
        .flat_map(|header| header.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(name, value)| *name == cookie_name && !value.is_empty())
        .map(|(_, value)| value.to_owned())
}
