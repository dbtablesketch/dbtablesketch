//! The address people open the app at, which an invitation's link starts with.

use std::convert::Infallible;

use axum::extract::FromRequestParts;
use axum::http::HeaderMap;
use axum::http::header::{HOST, ORIGIN};
use axum::http::request::Parts;

use crate::state::AppState;

/// The app's address without a trailing `/`: the public URL when the server has one, otherwise the
/// `Origin` the browser sent, which the cross-origin guard (SV-04.13) has compared with the
/// request's host, and for a client without one that host over plain HTTP.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AppUrl(pub String);

impl FromRequestParts<AppState> for AppUrl {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Infallible> {
        let request_host = parts.uri.authority().map(|authority| authority.as_str());
        Ok(app_url(
            state.public_url.as_deref(),
            &parts.headers,
            request_host,
        ))
    }
}

fn app_url(public_url: Option<&str>, headers: &HeaderMap, request_host: Option<&str>) -> AppUrl {
    if let Some(public_url) = public_url {
        return AppUrl(public_url.trim_end_matches('/').to_owned());
    }
    let header_text = |name| headers.get(name).and_then(|value| value.to_str().ok());
    if let Some(origin) = header_text(ORIGIN) {
        return AppUrl(origin.to_owned());
    }
    let host = header_text(HOST).or(request_host).unwrap_or("localhost");
    AppUrl(format!("http://{host}"))
}

#[cfg(test)]
mod tests {
    use axum::http::HeaderValue;

    use super::*;

    #[test]
    fn the_public_url_goes_before_the_origin_and_the_origin_before_the_host() {
        let mut headers = HeaderMap::new();
        assert_eq!(app_url(None, &headers, None).0, "http://localhost");
        assert_eq!(
            app_url(None, &headers, Some("app.example.com")).0,
            "http://app.example.com"
        );
        headers.insert(HOST, HeaderValue::from_static("diagrams.example.com:8080"));
        assert_eq!(
            app_url(None, &headers, None).0,
            "http://diagrams.example.com:8080"
        );
        headers.insert(
            ORIGIN,
            HeaderValue::from_static("https://diagrams.example.com"),
        );
        assert_eq!(
            app_url(None, &headers, None).0,
            "https://diagrams.example.com"
        );
        assert_eq!(
            app_url(Some("https://example.com/diagrams/"), &headers, None).0,
            "https://example.com/diagrams"
        );
    }
}
