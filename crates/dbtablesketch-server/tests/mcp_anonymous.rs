//! `/mcp` without a token (MC-02.5): nobody gets in until the admin allows it, and then there is one tool and
//! no way to any other, over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a token.

mod common;

use std::sync::Arc;
use std::time::Duration;

use axum::body::Body;
use axum::http::header::{AUTHORIZATION, COOKIE, HeaderName, ORIGIN};
use axum::http::{HeaderValue, Method, Request, StatusCode};
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::features::mcp::revisions::LARGEST_MESSAGE_WITHOUT_A_TOKEN;
use dbtablesketch_server::features::mcp::schema_link::LONGEST_LINK;
use dbtablesketch_server::features::mcp::tool_list::tool_definitions;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};

use common::limit_steps::{
    FIRST_ADDRESS, SECOND_ADDRESS, SETTINGS_PATH, assert_counted, assert_refused, come_from,
    set_limit,
};
use common::mcp_answers::{call_tool_in_state, tool_answer_of};
use common::mcp_requests::{
    NEWEST_REVISION, REVISIONS_WITH_INITIALIZE, SPOKEN_REVISIONS, assert_mcp_answer,
    assert_mcp_error, initialize_message, mcp_message, mcp_request, send_mcp, tool_list_request,
};
use common::sharing_server::{Answer, SharingServer};
use common::v1_requests::{make_api_token, v1_get};

const OPEN_TOOL: &str = "visualize_schema";
const INVALID_PARAMETERS: i64 = -32602;

fn small_schema() -> Value {
    json!({ "ddl": "CREATE TABLE users (id int PRIMARY KEY);" })
}

async fn save_setting(server: &SharingServer, key: &str, value: bool) {
    let body = json!({ key: value }).to_string();
    let admin = Some(server.owner_token.as_str());
    let saved = server
        .send(Method::PUT, SETTINGS_PATH, Some(&body), admin)
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    assert_eq!(saved.json()[key], value);
}

fn with_header(mut request: Request<Body>, name: HeaderName, value: &str) -> Request<Body> {
    let value = HeaderValue::from_str(value).expect("the value is a header");
    request.headers_mut().insert(name, value);
    request
}

fn listed_names(answer: &Answer) -> Vec<String> {
    let result = &answer.json()["result"];
    assert_eq!(answer.status, StatusCode::OK);
    let tools = result["tools"].as_array().expect("a list of tools").iter();
    tools
        .map(|tool| tool["name"].as_str().expect("a name").to_owned())
        .collect()
}

// AC: MC-02.5
#[tokio::test]
async fn mc_02_5_nobody_gets_in_without_a_token_until_the_admin_allows_it() {
    let server = SharingServer::start("mcp-anonymous-off").await;
    let settings = server
        .send(Method::GET, SETTINGS_PATH, None, Some(&server.owner_token))
        .await;
    assert_eq!(settings.json()["mcp_anonymous"], false);
    let refused = async || {
        let call = json!({ "name": OPEN_TOOL, "arguments": small_schema() });
        let call = mcp_message(NEWEST_REVISION, "tools/call", call);
        for request in [
            tool_list_request(None),
            mcp_request(Some(NEWEST_REVISION), &call, None),
        ] {
            let answer = server.send_request(request).await;
            assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
            assert_eq!(answer.error_code(), "unauthenticated");
        }
    };
    refused().await;
    save_setting(&server, "mcp_anonymous", true).await;
    let answer = server.send_request(tool_list_request(None)).await;
    assert_eq!(listed_names(&answer), [OPEN_TOOL]);
    save_setting(&server, "mcp_anonymous", false).await;
    refused().await;
}

// AC: MC-02.5
#[tokio::test]
async fn mc_02_5_without_a_token_one_tool_runs_and_every_other_name_is_unknown() {
    let server = SharingServer::start("mcp-anonymous-on").await;
    save_setting(&server, "mcp_anonymous", true).await;
    let contents_before = server.database.contents().await;
    for revision in SPOKEN_REVISIONS {
        let answer = send_mcp(&server, revision, "tools/list", json!({}), None).await;
        assert_eq!(listed_names(&answer), [OPEN_TOOL], "{revision}");
        let call = json!({ "name": OPEN_TOOL, "arguments": small_schema() });
        let answer = send_mcp(&server, revision, "tools/call", call, None).await;
        let text = tool_answer_of(&answer).success(revision);
        assert!(text.contains("#ddl=CREATE%20TABLE"), "{text}");
    }
    for revision in REVISIONS_WITH_INITIALIZE {
        let opening = mcp_request(None, &initialize_message(revision), None);
        let answer = server.send_request(opening).await;
        assert_mcp_answer(&answer, revision);
        assert_eq!(answer.status, StatusCode::OK, "{revision}");

        let call_of = async |name: &str| {
            let call = json!({ "name": name, "arguments": {} });
            let answer = send_mcp(&server, revision, "tools/call", call, None).await;
            assert_mcp_error(&answer, StatusCode::OK, INVALID_PARAMETERS, name);
            answer.json()["error"].clone()
        };
        let unknown = call_of("no_such_tool").await;
        let names = tool_definitions().iter().map(|tool| tool.name.as_str());
        for name in names.filter(|name| *name != OPEN_TOOL) {
            assert_eq!(call_of(name).await, unknown, "{name}");
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "a call without a token changed the database"
    );
}

// AC: MC-02.5
#[tokio::test]
async fn mc_02_5_a_token_that_does_not_work_is_never_taken_for_none() {
    let server = SharingServer::start("mcp-anonymous-tokens").await;
    save_setting(&server, "mcp_anonymous", true).await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    let unknown_token = format!("Bearer dbts_pat_{}", "0a".repeat(32));
    let basic = format!("Basic {}", made.token);
    for authorization in [
        &unknown_token,
        "Bearer wrong",
        "Bearer ",
        "Bearer",
        "",
        &basic,
    ] {
        let request = with_header(tool_list_request(None), AUTHORIZATION, authorization);
        let answer = server.send_request(request).await;
        assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
        assert!(answer.json().get("result").is_none());
    }

    // A token that works has its whole list, and a session is worth nothing here.
    let answer = server
        .send_request(tool_list_request(Some(&made.token)))
        .await;
    let names = listed_names(&answer);
    assert!(names.len() > 1);
    assert!(names.contains(&OPEN_TOOL.to_owned()));
    let session = format!("dbtablesketch_session={}", server.owner_token);
    let request = with_header(tool_list_request(None), COOKIE, &session);
    let answer = server.send_request(request).await;
    assert_eq!(listed_names(&answer), [OPEN_TOOL]);
}

// AC: MC-02.5, MC-01.5, MC-01.6
#[tokio::test]
async fn mc_02_5_the_other_doors_stay_closed() {
    let server = SharingServer::start("mcp-anonymous-doors").await;
    save_setting(&server, "mcp_anonymous", true).await;
    let of_v1 = v1_get(&server, "/v1/diagrams", None).await;
    assert_eq!(of_v1.status, StatusCode::UNAUTHORIZED);
    let another_site = "https://elsewhere.example.org";
    let request = with_header(tool_list_request(None), ORIGIN, another_site);
    let refused = server.send_request(request).await;
    assert_eq!(refused.error_code(), "cross_origin");
    save_setting(&server, "api_open", false).await;
    let refused = server.send_request(tool_list_request(None)).await;
    assert_eq!(refused.error_code(), "api_closed");
}

// AC: MC-02.5, MC-06.1, MC-06.2
#[tokio::test]
async fn mc_02_5_requests_without_a_token_count_for_their_address() {
    let server = SharingServer::start("mcp-anonymous-limit").await;
    save_setting(&server, "mcp_anonymous", true).await;
    set_limit(&server, json!(2)).await;
    let call = json!({ "name": OPEN_TOOL, "arguments": small_schema() });
    let message = mcp_message(NEWEST_REVISION, "tools/call", call);
    let ask = async |address| {
        let mut request = mcp_request(Some(NEWEST_REVISION), &message, None);
        come_from(&mut request, address);
        server.send_request(request).await
    };
    for remaining in [1, 0] {
        let answer = ask(FIRST_ADDRESS).await;
        tool_answer_of(&answer).success("below the limit");
        assert_counted(&answer, 2, remaining, time::Duration::ZERO, "the address");
    }
    let refused = ask(FIRST_ADDRESS).await;
    assert_refused(&refused, 60, "none is left");
    assert!(refused.json().get("result").is_none());
    let elsewhere = ask(SECOND_ADDRESS).await;
    assert_counted(&elsewhere, 2, 1, time::Duration::ZERO, "another address");
}

// AC: MC-02.5, MC-06.3
#[tokio::test]
async fn mc_06_3_without_a_token_it_waits_in_the_same_queue() {
    let server = SharingServer::start("mcp-anonymous-queue").await;
    save_setting(&server, "mcp_anonymous", true).await;
    let places = Arc::new(ImportPlaces::new(1, Duration::from_millis(20)));
    let call = || {
        let state = AppState {
            import_places: places.clone(),
            ..server.state()
        };
        call_tool_in_state(state, OPEN_TOOL, small_schema(), None)
    };
    let taken_place = places.take().await.expect("a place");
    call().await.refusal("busy", "no place");
    drop(taken_place);
    call().await.success("a place");
}

// AC: MC-02.5
#[tokio::test]
async fn mc_02_5_without_a_token_a_message_has_a_smaller_limit_that_every_link_fits_in() {
    let server = SharingServer::start("mcp-anonymous-size").await;
    save_setting(&server, "mcp_anonymous", true).await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    // As a program writes it that escapes every character.
    let longest_text = "\\u0061".repeat(LONGEST_LINK);
    assert!(longest_text.len() < LARGEST_MESSAGE_WITHOUT_A_TOKEN / 3 * 2);

    let schema = json!({ "ddl": "a".repeat(LARGEST_MESSAGE_WITHOUT_A_TOKEN) });
    let call = json!({ "name": OPEN_TOOL, "arguments": schema });
    let message = mcp_message(NEWEST_REVISION, "tools/call", call);
    let send = async |token| {
        let request = mcp_request(Some(NEWEST_REVISION), &message, token);
        server.send_request(request).await
    };
    let stranger = send(None).await;
    assert_eq!(stranger.status, StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(stranger.error_code(), "diagram_too_large");
    let person = tool_answer_of(&send(Some(made.token.as_str())).await);
    person.refusal("link_too_long", "with a token");
}
