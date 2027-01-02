//! The admin's limit at `/mcp`, whose count is the one of `/v1` (MC-06.1, MC-06.2), over the real router
//! and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a clock
//! the test moves. No assertion message prints a token.

mod common;

use std::net::IpAddr;

use axum::http::header::ORIGIN;
use axum::http::{HeaderValue, Method, StatusCode};
use serde_json::{Value, json};
use time::Duration;

use common::fixed_now;
use common::limit_steps::{
    FIRST_ADDRESS, SECOND_ADDRESS, SETTINGS_PATH, assert_counted, assert_not_counted,
    assert_refused, come_from, set_limit,
};
use common::mcp_requests::{
    NEWEST_REVISION, assert_mcp_answer, assert_without_session, mcp_message, mcp_request,
    tool_list_request,
};
use common::sharing_server::{Answer, SharingServer};
use common::v1_requests::{assert_v1_answer, make_api_token, v1_request};

const WRONG_TOKEN: &str = "dbts_pat_wrong";

/// The two doors one count is for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Door {
    V1,
    Mcp,
}

const DOORS: [Door; 2] = [Door::V1, Door::Mcp];

/// Asks for a list at this door from a client at this address.
async fn ask(server: &SharingServer, door: Door, address: IpAddr, token: Option<&str>) -> Answer {
    let mut request = match door {
        Door::V1 => v1_request(Method::GET, "/v1/diagrams", token),
        Door::Mcp => tool_list_request(token),
    };
    come_from(&mut request, address);
    let answer = server.send_request(request).await;
    match door {
        Door::V1 => assert_v1_answer(&answer, "/v1"),
        Door::Mcp => assert_without_session(&answer, "/mcp"),
    }
    answer
}

// AC: MC-06.1
#[tokio::test]
async fn mc_06_1_without_a_limit_no_answer_is_429_or_names_one() {
    let server = SharingServer::start("mcp-no-limit").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    // The clock stands still, so all of them are in one minute.
    for _ in 0..100 {
        for (token, status) in [
            (Some(made.token.as_str()), StatusCode::OK),
            (Some(WRONG_TOKEN), StatusCode::UNAUTHORIZED),
            (None, StatusCode::UNAUTHORIZED),
        ] {
            let answer = ask(&server, Door::Mcp, FIRST_ADDRESS, token).await;
            assert_eq!(answer.status, status);
            assert_not_counted(&answer, "without a limit");
        }
    }
}

// AC: MC-06.1, MC-06.2
#[tokio::test]
async fn mc_06_1_one_token_has_one_count_for_both_doors() {
    let server = SharingServer::start("mcp-limit-token").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let other = make_api_token(&server, &server.owner_token, None, "read").await;
    let token = Some(made.token.as_str());
    set_limit(&server, json!(10)).await;

    let mut remaining = 10;
    for _ in 0..5 {
        for door in DOORS {
            remaining -= 1;
            let answer = ask(&server, door, FIRST_ADDRESS, token).await;
            assert_eq!(answer.status, StatusCode::OK, "{door:?}");
            assert_counted(&answer, 10, remaining, Duration::ZERO, "the token");
        }
    }
    assert_eq!(remaining, 0);
    server.clock.set(fixed_now() + Duration::seconds(18));
    let contents_before = server.database.contents().await;
    for door in DOORS {
        // The token counts, wherever it comes from.
        for address in [FIRST_ADDRESS, SECOND_ADDRESS] {
            let refused = ask(&server, door, address, token).await;
            assert_refused(&refused, 42, "none is left");
            assert_counted(&refused, 10, 0, Duration::ZERO, "none is left");
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "a refusal changed the database"
    );
    let answer = ask(&server, Door::Mcp, FIRST_ADDRESS, Some(&other.token)).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_counted(&answer, 10, 9, Duration::seconds(18), "another token");

    server.clock.set(fixed_now() + Duration::minutes(1));
    let answer = ask(&server, Door::Mcp, FIRST_ADDRESS, token).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_counted(&answer, 10, 9, Duration::minutes(1), "the next minute");
}

// AC: MC-06.1, MC-06.2
#[tokio::test]
async fn mc_06_1_requests_without_a_working_token_share_the_count_of_their_address() {
    let server = SharingServer::start("mcp-limit-address").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    set_limit(&server, json!(10)).await;

    let mut remaining = 10;
    for request_number in 0..5 {
        let token = (request_number % 2 == 0).then_some(WRONG_TOKEN);
        for door in DOORS {
            remaining -= 1;
            let answer = ask(&server, door, FIRST_ADDRESS, token).await;
            assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{door:?}");
            assert_counted(&answer, 10, remaining, Duration::ZERO, "the address");
        }
    }
    for door in DOORS {
        for token in [Some(WRONG_TOKEN), None] {
            let refused = ask(&server, door, FIRST_ADDRESS, token).await;
            assert_refused(&refused, 60, "none is left");
            assert_counted(&refused, 10, 0, Duration::ZERO, "none is left");
        }
    }
    let elsewhere = ask(&server, Door::Mcp, SECOND_ADDRESS, None).await;
    assert_eq!(elsewhere.status, StatusCode::UNAUTHORIZED);
    assert_counted(&elsewhere, 10, 9, Duration::ZERO, "another address");
    let working = ask(&server, Door::Mcp, FIRST_ADDRESS, Some(&made.token)).await;
    assert_eq!(working.status, StatusCode::OK);
    assert_counted(&working, 10, 9, Duration::ZERO, "a working token");
}

// AC: MC-06.2
#[tokio::test]
async fn mc_06_2_above_the_limit_no_tool_runs() {
    let server = SharingServer::start("mcp-limit-tool").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    set_limit(&server, json!(1)).await;
    let arguments = json!({ "dialect": "mysql", "part": "types" });
    let call = json!({ "name": "get_dialect_rules", "arguments": arguments });
    let message = mcp_message(NEWEST_REVISION, "tools/call", call);
    let call = || mcp_request(Some(NEWEST_REVISION), &message, Some(&made.token));

    let answered = server.send_request(call()).await;
    assert_mcp_answer(&answered, "the one request");
    assert_eq!(answered.json()["result"]["isError"], false);
    let refused = server.send_request(call()).await;
    assert_without_session(&refused, "none is left");
    assert_refused(&refused, 60, "none is left");
    assert!(refused.json().get("result").is_none());
}

// AC: MC-06.2
#[tokio::test]
async fn mc_06_2_every_counted_answer_has_the_headers_and_what_is_refused_before_counts_for_nobody()
{
    let server = SharingServer::start("mcp-limit-answers").await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let token = Some(made.token.as_str());
    set_limit(&server, json!(100)).await;

    let message = |method: &str| mcp_message(NEWEST_REVISION, method, json!({}));
    let mut wrong_method = tool_list_request(token);
    *wrong_method.method_mut() = Method::GET;
    let mut remaining = 100;
    for (request, status) in [
        (tool_list_request(token), StatusCode::OK),
        (
            mcp_request(Some(NEWEST_REVISION), &message("no/such/method"), token),
            StatusCode::NOT_FOUND,
        ),
        (
            mcp_request(None, &message("tools/list"), token),
            StatusCode::BAD_REQUEST,
        ),
        (wrong_method, StatusCode::METHOD_NOT_ALLOWED),
    ] {
        remaining -= 1;
        let answer = server.send_request(request).await;
        assert_eq!(answer.status, status);
        assert_counted(&answer, 100, remaining, Duration::ZERO, status.as_str());
    }

    let mut from_elsewhere = tool_list_request(token);
    let another_site = HeaderValue::from_static("https://elsewhere.example.org");
    from_elsewhere.headers_mut().insert(ORIGIN, another_site);
    let refused = server.send_request(from_elsewhere).await;
    assert_eq!(refused.error_code(), "cross_origin");
    assert_not_counted(&refused, "another site");

    for (is_open, code) in [(false, Some("api_closed")), (true, None)] {
        let body: Value = json!({ "api_open": is_open });
        let saved = server
            .send(
                Method::PUT,
                SETTINGS_PATH,
                Some(&body.to_string()),
                Some(&server.owner_token),
            )
            .await;
        assert_eq!(saved.status, StatusCode::OK);
        let answer = server.send_request(tool_list_request(token)).await;
        match code {
            Some(code) => {
                assert_eq!(answer.error_code(), code);
                assert_not_counted(&answer, code);
            }
            None => {
                assert_mcp_answer(&answer, "opened again");
                assert_counted(&answer, 100, remaining - 1, Duration::ZERO, "opened again");
            }
        }
    }
}
