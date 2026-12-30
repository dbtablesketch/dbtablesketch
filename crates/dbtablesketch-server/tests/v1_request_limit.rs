//! The admin's limit on the requests to `/v1` (AP-10.3, AP-10.4), over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a clock the test
//! moves. No assertion message prints a token.

mod common;

use std::net::{IpAddr, Ipv4Addr, SocketAddr};

use axum::extract::ConnectInfo;
use axum::http::header::{ETAG, RETRY_AFTER};
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::api::request_limit::{
    LIMIT_HEADER, REMAINING_HEADER, RESET_HEADER,
};
use serde_json::{Value, json};
use time::Duration;

use common::fixed_now;
use common::sharing_server::{Answer, SharingServer};
use common::v1_proposals::add_example_proposal;
use common::v1_requests::{
    assert_v1_answer, example_request, make_api_token, routes_with_token, v1_get, v1_get_holding,
    v1_library_path, v1_request,
};

const SETTINGS_PATH: &str = "/api/instance/settings";
const LIST_PATH: &str = "/v1/diagrams";

const FIRST_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 1));
const SECOND_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 2));

async fn save_limit(server: &SharingServer, limit: Value, session_token: Option<&str>) -> Answer {
    let body = json!({ "api_requests_per_minute": limit }).to_string();
    server
        .send(Method::PUT, SETTINGS_PATH, Some(&body), session_token)
        .await
}

/// Sets the limit as the instance admin, `null` for none.
async fn set_limit(server: &SharingServer, limit: Value) {
    let saved = save_limit(server, limit.clone(), Some(&server.owner_token)).await;
    assert_eq!(saved.status, StatusCode::OK);
    assert_eq!(saved.json()["api_requests_per_minute"], limit);
}

/// Reads this path from a client at this address.
async fn get_from(
    server: &SharingServer,
    address: IpAddr,
    path: &str,
    token: Option<&str>,
) -> Answer {
    let mut request = v1_request(Method::GET, path, token);
    let connection = ConnectInfo(SocketAddr::new(address, 51_000));
    request.extensions_mut().insert(connection);
    let answer = server.send_request(request).await;
    assert_v1_answer(&answer, path);
    answer
}

fn assert_not_counted(answer: &Answer, case: &str) {
    for name in [&LIMIT_HEADER, &REMAINING_HEADER, &RESET_HEADER] {
        assert_eq!(answer.header(name), None, "{case}: {name}");
    }
}

/// Checks the three headers, for a window that began this long after the clock's first time.
fn assert_counted(answer: &Answer, limit: u32, remaining: u32, window_began: Duration, case: &str) {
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

fn assert_refused(answer: &Answer, retry_after_seconds: u32, case: &str) {
    assert_eq!(answer.status, StatusCode::TOO_MANY_REQUESTS, "{case}");
    assert_eq!(answer.error_code(), "rate_limited", "{case}");
    let retry_after = retry_after_seconds.to_string();
    assert_eq!(
        answer.header(RETRY_AFTER),
        Some(retry_after.as_str()),
        "{case}"
    );
}

// AC: AP-10.3
#[tokio::test]
async fn ap_10_3_a_new_instance_has_no_limit_and_answers_1000_requests() {
    let server = SharingServer::start("v1-no-limit").await;
    let settings = server
        .send(Method::GET, SETTINGS_PATH, None, Some(&server.owner_token))
        .await;
    assert_eq!(settings.json()["api_requests_per_minute"], Value::Null);

    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    // The clock stands still, so all of them are in one minute.
    for request_number in 1..=1000 {
        let request = v1_request(Method::GET, LIST_PATH, Some(&made.token));
        let answer = server.send_request(request).await;
        assert_eq!(answer.status, StatusCode::OK, "request {request_number}");
        assert_not_counted(&answer, "without a limit");
    }
    for rule in routes_with_token() {
        for token in [Some(made.token.as_str()), Some("dbts_pat_wrong"), None] {
            let answer = server.send_request(example_request(rule, token)).await;
            assert_v1_answer(&answer, rule.path);
            assert_ne!(answer.status, StatusCode::TOO_MANY_REQUESTS);
            assert_not_counted(&answer, rule.path);
        }
    }
}

// AC: AP-10.3
#[tokio::test]
async fn ap_10_3_the_limit_is_1_to_100000_or_nothing_and_only_the_admin_sets_it() {
    let server = SharingServer::start("v1-limit-setting").await;
    for limit in [json!(1), json!(100_000), json!(null)] {
        set_limit(&server, limit).await;
    }
    set_limit(&server, json!(60)).await;
    for wrong_limit in [
        json!(0),
        json!(100_001),
        json!(-1),
        json!(1.5),
        json!("60"),
        json!(true),
    ] {
        let refused = save_limit(&server, wrong_limit.clone(), Some(&server.owner_token)).await;
        assert_eq!(
            refused.status,
            StatusCode::UNPROCESSABLE_ENTITY,
            "{wrong_limit}"
        );
        assert_eq!(
            refused.json()["error"]["fields"]["api_requests_per_minute"]["code"],
            "api_requests_per_minute_invalid",
            "{wrong_limit}"
        );
    }
    for (session_token, status) in [
        (Some(server.member_token.as_str()), StatusCode::FORBIDDEN),
        (None, StatusCode::UNAUTHORIZED),
    ] {
        let refused = save_limit(&server, json!(5), session_token).await;
        assert_eq!(refused.status, status);
    }
    let settings = server
        .send(Method::GET, SETTINGS_PATH, None, Some(&server.owner_token))
        .await;
    assert_eq!(settings.json()["api_requests_per_minute"], 60);
}

// AC: AP-10.4
#[tokio::test]
async fn ap_10_4_each_token_has_its_own_count_and_the_next_minute_begins_anew() {
    let server = SharingServer::start("v1-limit-tokens").await;
    let owner_token = server.owner_token.clone();
    let first = make_api_token(&server, &owner_token, None, "read").await;
    let second = make_api_token(&server, &owner_token, None, "read").await;
    set_limit(&server, json!(3)).await;

    for remaining in [2, 1, 0] {
        let answer = v1_get(&server, LIST_PATH, Some(&first.token)).await;
        assert_eq!(answer.status, StatusCode::OK);
        assert_counted(&answer, 3, remaining, Duration::ZERO, "the first token");
    }
    server.clock.set(fixed_now() + Duration::seconds(18));
    let contents_before = server.database.contents().await;
    for rule in routes_with_token() {
        let request = example_request(rule, Some(&first.token));
        let refused = server.send_request(request).await;
        assert_v1_answer(&refused, rule.path);
        assert_refused(&refused, 42, rule.path);
        assert_counted(&refused, 3, 0, Duration::ZERO, rule.path);
    }
    assert!(
        server.database.contents().await == contents_before,
        "a refusal changed the database"
    );

    // Neither another token, nor a request without one, nor the app waits for it.
    let other = v1_get(&server, LIST_PATH, Some(&second.token)).await;
    assert_eq!(other.status, StatusCode::OK);
    assert_counted(&other, 3, 2, Duration::seconds(18), "the second token");
    let without_token = v1_get(&server, LIST_PATH, None).await;
    assert_eq!(without_token.status, StatusCode::UNAUTHORIZED);
    for _ in 0..5 {
        let app_answer = server
            .send(Method::GET, "/api/diagrams", None, Some(&owner_token))
            .await;
        assert_eq!(app_answer.status, StatusCode::OK);
        assert_not_counted(&app_answer, "/api");
    }

    server.clock.set(fixed_now() + Duration::seconds(59));
    let still_refused = v1_get(&server, LIST_PATH, Some(&first.token)).await;
    assert_refused(&still_refused, 1, "a second before the end");
    server.clock.set(fixed_now() + Duration::seconds(60));
    let answered = v1_get(&server, LIST_PATH, Some(&first.token)).await;
    assert_eq!(answered.status, StatusCode::OK);
    assert_counted(&answered, 3, 2, Duration::seconds(60), "the next minute");
}

// AC: AP-10.4
#[tokio::test]
async fn ap_10_4_every_counted_answer_has_the_headers_whatever_its_status() {
    let server = SharingServer::start("v1-limit-answers").await;
    add_example_proposal(&server).await;
    let owner_token = server.owner_token.clone();
    let made = make_api_token(&server, &owner_token, None, "read_write").await;
    let token = Some(made.token.as_str());
    let library = v1_library_path();
    set_limit(&server, json!(100)).await;

    let read = v1_get(&server, &library, token).await;
    let entity_tag = read.header(ETAG).expect("the answer has a tag").to_owned();
    assert_counted(&read, 100, 99, Duration::ZERO, "200");
    let unchanged = v1_get_holding(&server, &library, token, &entity_tag).await;
    assert_eq!(unchanged.status, StatusCode::NOT_MODIFIED);
    assert_counted(&unchanged, 100, 98, Duration::ZERO, "304");
    let missing = v1_get(&server, "/v1/diagrams/unknown", token).await;
    assert_eq!(missing.status, StatusCode::NOT_FOUND);
    assert_counted(&missing, 100, 97, Duration::ZERO, "404");
    let wrong_query = v1_get(&server, "/v1/diagrams?limit=0", token).await;
    assert_eq!(wrong_query.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_counted(&wrong_query, 100, 96, Duration::ZERO, "422");
    let mut remaining = 96;
    for rule in routes_with_token() {
        remaining -= 1;
        let answer = server.send_request(example_request(rule, token)).await;
        assert!(answer.status.is_success(), "{} {}", rule.method, rule.path);
        assert_counted(&answer, 100, remaining, Duration::ZERO, rule.path);
    }

    // What no token opens or no route takes is not counted.
    for (path, status) in [
        ("/v1/openapi.json", StatusCode::OK),
        ("/v1/nothing", StatusCode::NOT_FOUND),
    ] {
        let request = v1_request(Method::GET, path, token);
        let answer = server.send_request(request).await;
        assert_eq!(answer.status, status, "{path}");
        assert_not_counted(&answer, path);
    }

    // A closed API does nothing for a request, so it counts none.
    let close = json!({ "api_open": false }).to_string();
    let open = json!({ "api_open": true }).to_string();
    server
        .send(Method::PUT, SETTINGS_PATH, Some(&close), Some(&owner_token))
        .await;
    let closed = v1_get(&server, LIST_PATH, token).await;
    assert_eq!(closed.error_code(), "api_closed");
    assert_not_counted(&closed, "a closed API");
    server
        .send(Method::PUT, SETTINGS_PATH, Some(&open), Some(&owner_token))
        .await;
    let answer = v1_get(&server, LIST_PATH, token).await;
    assert_counted(&answer, 100, remaining - 1, Duration::ZERO, "opened again");
}

// AC: AP-10.4
#[tokio::test]
async fn ap_10_4_requests_without_a_working_token_count_for_their_address() {
    let server = SharingServer::start("v1-limit-addresses").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let working = Some(made.token.as_str());
    let wrong = Some("dbts_pat_wrong");
    set_limit(&server, json!(2)).await;

    // A working token is not the address's to count.
    let answer = get_from(&server, FIRST_ADDRESS, LIST_PATH, working).await;
    assert_counted(&answer, 2, 1, Duration::ZERO, "a working token");
    for (token, code, remaining) in [(wrong, "invalid_token", 1), (None, "unauthenticated", 0)] {
        let answer = get_from(&server, FIRST_ADDRESS, LIST_PATH, token).await;
        assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
        assert_eq!(answer.error_code(), code);
        assert_counted(&answer, 2, remaining, Duration::ZERO, code);
    }
    for (token, case) in [(wrong, "wrong"), (None, "none")] {
        let refused = get_from(&server, FIRST_ADDRESS, LIST_PATH, token).await;
        assert_refused(&refused, 60, case);
        assert_counted(&refused, 2, 0, Duration::ZERO, case);
    }

    let elsewhere = get_from(&server, SECOND_ADDRESS, LIST_PATH, None).await;
    assert_eq!(elsewhere.status, StatusCode::UNAUTHORIZED);
    assert_counted(&elsewhere, 2, 1, Duration::ZERO, "another address");
    let answer = get_from(&server, SECOND_ADDRESS, LIST_PATH, working).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_counted(&answer, 2, 0, Duration::ZERO, "the token's own count");

    server.clock.set(fixed_now() + Duration::minutes(1));
    let answered = get_from(&server, FIRST_ADDRESS, LIST_PATH, wrong).await;
    assert_eq!(answered.status, StatusCode::UNAUTHORIZED);
}

// AC: AP-10.4
#[tokio::test]
async fn ap_10_4_a_working_token_is_answered_from_an_address_far_above_the_limit() {
    let server = SharingServer::start("v1-limit-shared-address").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let working = Some(made.token.as_str());
    set_limit(&server, json!(2)).await;

    // An old script behind the same proxy goes on asking.
    for request_number in 1..=20 {
        let answer = get_from(&server, FIRST_ADDRESS, LIST_PATH, Some("dbts_pat_wrong")).await;
        let is_refused = answer.status == StatusCode::TOO_MANY_REQUESTS;
        assert_eq!(is_refused, request_number > 2, "request {request_number}");
    }
    for remaining in [1, 0] {
        let answer = get_from(&server, FIRST_ADDRESS, LIST_PATH, working).await;
        assert_eq!(answer.status, StatusCode::OK);
        assert_counted(&answer, 2, remaining, Duration::ZERO, "its own count");
    }
    let refused = get_from(&server, FIRST_ADDRESS, LIST_PATH, working).await;
    assert_refused(&refused, 60, "the token's own limit");
}

// AC: AP-10.4
#[tokio::test]
async fn ap_10_4_a_limit_that_is_changed_or_taken_off_holds_at_once() {
    let server = SharingServer::start("v1-limit-changed").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let token = Some(made.token.as_str());
    set_limit(&server, json!(1)).await;
    let answer = v1_get(&server, LIST_PATH, token).await;
    assert_counted(&answer, 1, 0, Duration::ZERO, "the only one");
    let refused = v1_get(&server, LIST_PATH, token).await;
    assert_refused(&refused, 60, "a second one");

    set_limit(&server, json!(3)).await;
    let answer = v1_get(&server, LIST_PATH, token).await;
    assert_counted(&answer, 3, 1, Duration::ZERO, "a higher limit");
    set_limit(&server, json!(null)).await;
    let answer = v1_get(&server, LIST_PATH, token).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_not_counted(&answer, "no limit");
}
