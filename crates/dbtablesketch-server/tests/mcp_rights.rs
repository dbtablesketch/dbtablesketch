//! What a token opens at `/mcp` and what it does not (MC-03.7, AP-01.5): every tool of `mcp/tools.json`
//! with the wrong rights, over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). `v1_rights.rs` does the same for `/v1`. No assertion message
//! prints a token.

mod common;

use axum::body::Body;
use axum::http::header::{COOKIE, HOST, SET_COOKIE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::api_tokens::api_token::ApiTokenScope;
use dbtablesketch_server::features::mcp::tool_list::{ToolDefinition, tool_definitions};
use serde_json::json;
use time::Duration;

use common::diagram_requests::MISSING_DIAGRAM_ID;
use common::fixed_now;
use common::mcp_answers::{call_tool, tool_answer_of};
use common::mcp_requests::{
    MCP_PATH, NEWEST_REVISION, assert_without_session, example_arguments, mcp_message, mcp_request,
};
use common::sharing_server::{LIBRARY_ID, SharingServer};
use common::team_server::{MEMBER_USER_ID, TeamServer, grant_path};
use common::v1_diagrams::delete_diagram;
use common::v1_proposals::add_example_proposal;
use common::v1_requests::make_api_token;

/// The arguments of a tool that name a diagram or a proposal, by the schema of its input.
fn id_arguments(definition: &ToolDefinition) -> Vec<&str> {
    let properties = definition.input_schema["properties"].as_object();
    properties
        .expect("the schema has properties")
        .keys()
        .map(String::as_str)
        .filter(|name| name.ends_with("_id"))
        .collect()
}

/// Whether the tool answers about something that its call names.
fn asks_for_an_id(definition: &ToolDefinition) -> bool {
    !id_arguments(definition).is_empty()
}

/// Calls every tool with a `read_write` token that must not find the library: one that asks for an id
/// answers with the text it has for an unknown one, any other does not name the library, and nothing
/// changes.
async fn assert_library_is_missing(server: &SharingServer, token: &str, case: &str) {
    // The first call stores when the token was used, and those after it at the same time do not.
    let list = call_tool(server, "list_diagrams", json!({}), token).await;
    list.success(case);
    let contents_before = server.database.contents().await;
    for definition in tool_definitions() {
        let tool_name = definition.name.as_str();
        let case = format!("{tool_name}: {case}");
        let arguments = example_arguments(tool_name);
        if !asks_for_an_id(definition) {
            // One that writes makes something new, so it names no other and is not called.
            if definition.scope == ApiTokenScope::Read {
                let answer = call_tool(server, tool_name, arguments, token).await;
                let text = answer.success(&case);
                assert!(!text.contains(LIBRARY_ID), "{case}");
            }
            continue;
        }
        let answer = call_tool(server, tool_name, arguments.clone(), token).await;
        let hidden = answer.refusal("not_found", &case);
        for id_argument in id_arguments(definition) {
            let mut unknown_arguments = arguments.clone();
            assert!(unknown_arguments[id_argument].is_string(), "{case}");
            unknown_arguments[id_argument] = json!(MISSING_DIAGRAM_ID);
            let answer = call_tool(server, tool_name, unknown_arguments, token).await;
            let unknown = answer.refusal("not_found", &case);
            assert_eq!(hidden, unknown, "{case} answers as an unknown id");
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "{case} changed the database"
    );
}

/// Calls every tool that asks for an id, and the list, as somebody with this level on the library.
async fn assert_library_is_there(server: &SharingServer, token: &str, level: &str) {
    let list = call_tool(server, "list_diagrams", json!({}), token).await;
    assert!(list.success(level).contains(LIBRARY_ID), "{level}");
    for definition in tool_definitions()
        .iter()
        .filter(|tool| asks_for_an_id(tool))
    {
        let tool_name = definition.name.as_str();
        let case = format!("{tool_name} with {level}");
        let answer = call_tool(server, tool_name, example_arguments(tool_name), token).await;
        if definition.scope == ApiTokenScope::ReadWrite && level == "view" {
            answer.refusal("forbidden", &case);
        } else {
            answer.success(&case);
        }
    }
}

// AC: MC-03.7
#[tokio::test]
async fn mc_03_7_a_diagram_without_a_level_or_of_another_place_is_an_unknown_one() {
    let team_server = TeamServer::start("mcp-rights-places").await;
    let server = &team_server.server;
    add_example_proposal(server).await;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let second_team = team_server
        .owner_sends(Method::POST, "/api/teams", Some(r#"{ "name": "Second" }"#))
        .await;
    assert_eq!(second_team.status, StatusCode::CREATED);
    let second_team = second_team.json();
    let second_team_id = second_team["id"].as_str();
    let owner_token = server.owner_token.as_str();
    let member_token = server.member_token.as_str();
    let owners_own = make_api_token(server, owner_token, None, "read_write").await;
    let owners_team = make_api_token(server, owner_token, team_id, "read_write").await;
    let owners_second = make_api_token(server, owner_token, second_team_id, "read_write").await;
    let members_own = make_api_token(server, member_token, None, "read_write").await;
    let members_team = make_api_token(server, member_token, team_id, "read_write").await;

    // The library is the owner's own.
    for (token, case) in [
        (&owners_team, "one's own diagram with a team's token"),
        (&members_own, "another person's diagram"),
    ] {
        assert_library_is_missing(server, &token.token, case).await;
    }
    team_server.grant_to_member(LIBRARY_ID, "admin").await;
    for (token, case) in [
        (&members_own, "a guest's diagram with a Personal token"),
        (&members_team, "a guest's diagram with a team's token"),
    ] {
        assert_library_is_missing(server, &token.token, case).await;
    }
    team_server
        .change("DELETE FROM diagram_user_grants", &[])
        .await;

    // Now it is the first team's, where the member has no level on it.
    team_server.move_library_into_team().await;
    for (token, case) in [
        (&owners_own, "a team's diagram with a Personal token"),
        (&owners_second, "a diagram of another team"),
        (&members_team, "a diagram without a level"),
    ] {
        assert_library_is_missing(server, &token.token, case).await;
    }
    assert_library_is_there(server, &owners_team.token, "admin").await;
}

// AC: MC-03.7
#[tokio::test]
async fn mc_03_7_a_right_that_ended_counts_from_the_next_call_on() {
    let team_server = TeamServer::start("mcp-rights-levels").await;
    let server = &team_server.server;
    add_example_proposal(server).await;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    let made = make_api_token(server, &server.member_token, team_id, "read_write").await;
    let token = made.token.as_str();
    let grantee = format!("users/{MEMBER_USER_ID}");

    assert_library_is_missing(server, token, "before any level").await;
    for level in ["view", "admin", "comment", "edit", "view"] {
        let granted = team_server.owner_grants(&grantee, level).await;
        assert!(granted.status.is_success(), "{level}");
        assert_library_is_there(server, token, level).await;
    }
    let removed = team_server
        .owner_sends(Method::DELETE, &grant_path(&grantee), None)
        .await;
    assert!(removed.status.is_success());
    assert_library_is_missing(server, token, "a level that ended").await;

    // An admin of the team has every level there, for as long as they are one.
    let give_role = async |role: &str| {
        let path = team_server.team_path(&format!("/members/{MEMBER_USER_ID}"));
        let body = json!({ "role": role }).to_string();
        let answer = team_server
            .owner_sends(Method::PATCH, &path, Some(&body))
            .await;
        assert!(answer.status.is_success(), "{role}");
    };
    give_role("admin").await;
    assert_library_is_there(server, token, "admin").await;
    give_role("member").await;
    assert_library_is_missing(server, token, "a role that ended").await;

    give_role("admin").await;
    assert_library_is_there(server, token, "admin").await;
    delete_diagram(server, &json!({ "id": LIBRARY_ID })).await;
    assert_library_is_missing(server, token, "a deleted diagram").await;
}

// AC: MC-03.7
#[tokio::test]
async fn mc_03_7_an_instance_admins_token_opens_nothing_more() {
    let team_server = TeamServer::start("mcp-rights-admin").await;
    let server = &team_server.server;
    add_example_proposal(server).await;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
        .change(
            "UPDATE users SET role = 'admin' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let own = make_api_token(server, &server.member_token, None, "read_write").await;
    let of_team = make_api_token(server, &server.member_token, team_id, "read_write").await;
    assert_library_is_missing(server, &own.token, "another person's").await;
    team_server.move_library_into_team().await;
    for token in [&own, &of_team] {
        assert_library_is_missing(server, &token.token, "a team's").await;
    }
}

// AC: AP-01.5
#[tokio::test]
async fn ap_01_5_a_session_opens_nothing_at_mcp_and_is_not_renewed_there() {
    let server = SharingServer::start("mcp-cookie").await;
    add_example_proposal(&server).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let session_cookie = format!("dbtablesketch_session={}", server.owner_token);
    // Late enough that a request to the app renews the session.
    server.clock.set(fixed_now() + Duration::days(2));
    let sessions = async || server.database.contents().await["sessions"].clone();
    let sessions_before = sessions().await;

    let list = (
        "the list",
        mcp_message(NEWEST_REVISION, "tools/list", json!({})),
    );
    let calls = tool_definitions().iter().map(|definition| {
        let tool_name = definition.name.as_str();
        let call = json!({ "name": tool_name, "arguments": example_arguments(tool_name) });
        (tool_name, mcp_message(NEWEST_REVISION, "tools/call", call))
    });
    for (name, message) in std::iter::once(list).chain(calls) {
        for token in [None, Some(made.token.as_str())] {
            let has_token = token.is_some();
            let case = format!("{name}, with a token: {has_token}");
            let mut request = mcp_request(Some(NEWEST_REVISION), &message, token);
            let cookie = session_cookie.parse().expect("the cookie is a header");
            request.headers_mut().insert(COOKIE, cookie);
            let answer = server.send_request(request).await;
            assert_without_session(&answer, &case);
            if !has_token {
                assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
                assert_eq!(answer.error_code(), "unauthenticated", "{case}");
            } else if message["method"] == "tools/call" {
                tool_answer_of(&answer).success(&case);
            } else {
                assert_eq!(answer.status, StatusCode::OK, "{case}");
            }
        }
    }
    for method in [Method::GET, Method::DELETE] {
        let request = Request::builder()
            .method(method.clone())
            .uri(MCP_PATH)
            .header(HOST, "localhost")
            .header(COOKIE, &session_cookie)
            .body(Body::empty())
            .expect("the request is valid");
        let answer = server.send_request(request).await;
        assert_without_session(&answer, method.as_str());
        assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{method}");
    }
    assert!(
        sessions().await == sessions_before,
        "a request to /mcp changed a session"
    );

    let session_token = Some(server.owner_token.as_str());
    let answer = server
        .send(Method::GET, "/api/auth/session", None, session_token)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    assert!(answer.header(SET_COOKIE).is_some(), "the app renews it");
}
