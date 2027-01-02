//! The admin's limit on the requests to `/v1` and `/mcp`: setting it, and what an answer says of the count.

use std::net::{IpAddr, Ipv4Addr, SocketAddr};

use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::header::RETRY_AFTER;
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::api::request_limit::{
    LIMIT_HEADER, REMAINING_HEADER, RESET_HEADER,
};
use serde_json::{Value, json};
use time::Duration;

use super::fixed_now;
use super::sharing_server::{Answer, SharingServer};

pub const SETTINGS_PATH: &str = "/api/instance/settings";

pub const FIRST_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 1));
pub const SECOND_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 2));

/// Lets the request come from a client at this address.
pub fn come_from(request: &mut Request<Body>, address: IpAddr) {
    let connection = ConnectInfo(SocketAddr::new(address, 51_000));
    request.extensions_mut().insert(connection);
}

/// Sends the limit as this person, `null` for none.
pub async fn save_limit(
    server: &SharingServer,
    limit: Value,
    session_token: Option<&str>,
) -> Answer {
    let body = json!({ "api_requests_per_minute": limit }).to_string();
    server
        .send(Method::PUT, SETTINGS_PATH, Some(&body), session_token)
        .await
}

/// Sets the limit as the instance admin, `null` for none.
pub async fn set_limit(server: &SharingServer, limit: Value) {
    let saved = save_limit(server, limit.clone(), Some(&server.owner_token)).await;
    assert_eq!(saved.status, StatusCode::OK);
    assert_eq!(saved.json()["api_requests_per_minute"], limit);
}

/// Checks that the answer says nothing of a count.
pub fn assert_not_counted(answer: &Answer, case: &str) {
    for name in [&LIMIT_HEADER, &REMAINING_HEADER, &RESET_HEADER] {
        assert_eq!(answer.header(name), None, "{case}: {name}");
    }
}

/// Checks the three headers, for a window that began this long after the clock's first time.
pub fn assert_counted(
    answer: &Answer,
    limit: u32,
    remaining: u32,
    window_began: Duration,
    case: &str,
) {
    let resets_at = (fixed_now() + window_began + Duration::minutes(1)).unix_timestamp();
    for (name, expected) in [
        (&LIMIT_HEADER, limit.to_string()),
        (&REMAINING_HEADER, remaining.to_string()),
        (&RESET_HEADER, resets_at.to_string()),
    ] {
        assert_eq!(
            answer.header(name),
            Some(expected.as_str()),
            "{case}: {name}"
        );
    }
}

/// Checks that the answer refuses a request above the limit.
pub fn assert_refused(answer: &Answer, retry_after_seconds: u32, case: &str) {
    assert_eq!(answer.status, StatusCode::TOO_MANY_REQUESTS, "{case}");
    assert_eq!(answer.error_code(), "rate_limited", "{case}");
    let retry_after = retry_after_seconds.to_string();
    assert_eq!(
        answer.header(RETRY_AFTER),
        Some(retry_after.as_str()),
        "{case}"
    );
}
