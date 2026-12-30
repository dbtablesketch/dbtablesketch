//! What a token opens and what it does not (AP-01.4, AP-01.5): every route of `/v1`'s own table with
//! the wrong rights, and each of the two doors with the key of the other, over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion
//! message prints a token.

mod common;

use axum::body::Body;
use axum::http::header::{AUTHORIZATION, CONTENT_TYPE, COOKIE, SET_COOKIE, WWW_AUTHENTICATE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::api::route_rules::TokenRightsRow;
use dbtablesketch_server::features::api_tokens::api_token::ApiTokenScope;
use dbtablesketch_server::features::diagrams::service::DIAGRAM_NOT_FOUND_MESSAGE;
use dbtablesketch_server::features::proposals::repository::PROPOSAL_NOT_FOUND_MESSAGE;
use serde_json::{Value, json};
use time::Duration;

use common::diagram_requests::MISSING_DIAGRAM_ID;
use common::fixed_now;
use common::sharing_server::{LIBRARY_ID, SharingServer};
use common::signed_in_routes::every_signed_in_request;
use common::team_server::{MEMBER_USER_ID, TeamServer, grant_path};
use common::v1_proposals::{EXAMPLE_PROPOSAL_ID, add_example_proposal};
use common::v1_requests::{
    assert_v1_answer, example_path, example_request, make_api_token, routes_with_token, v1_get,
    v1_library_path,
};

const SECOND_TEAM_ID: &str = "second-team";

/// Sends every line of the table with a `read_write` token that must not find the library: each route below
/// a diagram or a proposal answers as for an unknown id, any other one does not name it, and nothing
/// changes. The one that makes a diagram names no other and changes something, so it is not sent.
async fn assert_library_is_missing(server: &SharingServer, token: &str, case: &str) {
    // The first request stores when the token was used, and those after it at the same time do not.
    v1_get(server, "/v1/diagrams", Some(token)).await;
    let contents_before = server.database.contents().await;
    for rule in routes_with_token().filter(|rule| rule.row != TokenRightsRow::CreateDiagram) {
        let path = example_path(rule);
        let case = format!("{} {path}: {case}", rule.method);
        let answer = server
            .send_request(example_request(rule, Some(token)))
            .await;
        assert_v1_answer(&answer, &case);
        let (known_id, missing_id, message) = if rule.path.contains("{diagram_id}") {
            (LIBRARY_ID, MISSING_DIAGRAM_ID, DIAGRAM_NOT_FOUND_MESSAGE)
        } else if rule.path.contains("{proposal_id}") {
            (
                EXAMPLE_PROPOSAL_ID,
                MISSING_DIAGRAM_ID,
                PROPOSAL_NOT_FOUND_MESSAGE,
            )
        } else {
            let text = String::from_utf8_lossy(&answer.body);
            assert!(!text.contains(LIBRARY_ID), "{case}");
            continue;
        };
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
        assert_eq!(
            answer.json(),
            json!({ "error": { "code": "not_found", "message": message } }),
            "{case}"
        );
        let mut missing_request = example_request(rule, Some(token));
        let missing_path = path.replace(known_id, missing_id);
        *missing_request.uri_mut() = missing_path.parse().expect("the path is an address");
        let missing = server.send_request(missing_request).await;
        assert!(answer == missing, "{case} answers as an unknown id");
    }
    assert!(
        server.database.contents().await == contents_before,
        "{case} changed the database"
    );
}

/// The library's level at both routes that show it, `None` when neither does.
async fn library_level(server: &SharingServer, token: &str) -> Option<String> {
    let one = v1_get(server, &v1_library_path(), Some(token)).await;
    let list = v1_get(server, "/v1/diagrams", Some(token)).await;
    assert_eq!(list.status, StatusCode::OK);
    let list = list.json();
    let listed: Option<&Value> = list["data"]
        .as_array()
        .expect("a list")
        .iter()
        .find(|diagram| diagram["id"] == LIBRARY_ID);
    if one.status == StatusCode::NOT_FOUND {
        assert_eq!(listed, None);
        return None;
    }
    assert_eq!(one.status, StatusCode::OK);
    let one = one.json()["data"].clone();
    assert_eq!(listed, Some(&one));
    let access = one["access"].as_str().expect("access is a level");
    Some(access.to_owned())
}

// AC: AP-01.4
#[tokio::test]
async fn ap_01_4_a_read_token_opens_only_the_routes_that_need_read() {
    let server = SharingServer::start("v1-scopes").await;
    add_example_proposal(&server).await;
    let made = make_api_token(&server, &server.owner_token, None, "read").await;
    for rule in routes_with_token() {
        let path = example_path(rule);
        let case = format!("{} {path}", rule.method);
        let request = example_request(rule, Some(&made.token));
        let answer = server.send_request(request).await;
        assert_v1_answer(&answer, &case);
        if rule.row.needed_scope() == Some(ApiTokenScope::Read) {
            assert!(answer.status.is_success(), "{case}");
            continue;
        }
        assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
        assert_eq!(answer.error_code(), "insufficient_scope", "{case}");
        assert_eq!(
            answer.header(WWW_AUTHENTICATE),
            Some(r#"Bearer error="insufficient_scope", scope="read_write""#),
            "{case}"
        );
    }
}

// AC: AP-01.4
#[tokio::test]
async fn ap_01_4_a_diagram_without_a_level_or_of_another_place_is_a_missing_one() {
    let team_server = TeamServer::start("v1-rights-places").await;
    let server = &team_server.server;
    add_example_proposal(server).await;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
        .change(
            "INSERT INTO teams (id, name) VALUES (?, 'Second')",
            &[SECOND_TEAM_ID],
        )
        .await;
    for user_id in [team_server.owner_user_id.as_str(), MEMBER_USER_ID] {
        team_server
            .change(
                "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'owner')",
                &[SECOND_TEAM_ID, user_id],
            )
            .await;
    }
    let owner_token = server.owner_token.as_str();
    let member_token = server.member_token.as_str();
    let owners_own = make_api_token(server, owner_token, None, "read_write").await;
    let owners_team = make_api_token(server, owner_token, team_id, "read_write").await;
    let owners_second =
        make_api_token(server, owner_token, Some(SECOND_TEAM_ID), "read_write").await;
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
    let level = library_level(server, &owners_team.token).await;
    assert_eq!(level.as_deref(), Some("admin"));
}

// AC: AP-01.4
#[tokio::test]
async fn ap_01_4_a_level_counts_from_the_next_request_on() {
    let team_server = TeamServer::start("v1-rights-levels").await;
    let server = &team_server.server;
    add_example_proposal(server).await;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    let made = make_api_token(server, &server.member_token, team_id, "read_write").await;
    let grantee = format!("users/{MEMBER_USER_ID}");

    assert_eq!(library_level(server, &made.token).await, None);
    for level in ["view", "admin", "comment", "edit", "view"] {
        let granted = team_server.owner_grants(&grantee, level).await;
        assert!(granted.status.is_success(), "{level}");
        let answered = library_level(server, &made.token).await;
        assert_eq!(answered.as_deref(), Some(level));
    }
    let removed = team_server
        .owner_sends(Method::DELETE, &grant_path(&grantee), None)
        .await;
    assert!(removed.status.is_success());
    assert_library_is_missing(server, &made.token, "a level that ended").await;

    // An admin of the team has every level there, for as long as they are one.
    for (role, level) in [("admin", Some("admin")), ("member", None)] {
        let answer = team_server
            .owner_sends(
                Method::PATCH,
                &team_server.team_path(&format!("/members/{MEMBER_USER_ID}")),
                Some(&json!({ "role": role }).to_string()),
            )
            .await;
        assert!(answer.status.is_success(), "{role}");
        let answered = library_level(server, &made.token).await;
        assert_eq!(answered.as_deref(), level, "{role}");
    }
}

// AC: AP-01.4
#[tokio::test]
async fn ap_01_4_an_instance_admins_token_opens_nothing_more() {
    let team_server = TeamServer::start("v1-rights-instance-admin").await;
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
async fn ap_01_5_a_token_opens_no_route_of_the_app() {
    // The tokens of the team's owner, who is the instance's admin, so a session would open every route.
    let team_server = TeamServer::start("v1-token-at-api").await;
    team_server.move_library_into_team().await;
    let server = &team_server.server;
    let team_id = Some(team_server.team_id.as_str());
    let own = make_api_token(server, &server.owner_token, None, "read_write").await;
    let of_team = make_api_token(server, &server.owner_token, team_id, "read_write").await;

    let contents_before = server.database.contents().await;
    for (method, path) in every_signed_in_request(&team_server.team_id) {
        for (place, token) in [("Personal", &own.token), ("a team's", &of_team.token)] {
            for (header_name, header_value) in [
                (AUTHORIZATION, format!("Bearer {token}")),
                (COOKIE, format!("dbtablesketch_session={token}")),
            ] {
                let case = format!("{method} {path} with {place} token in {header_name}");
                let request = Request::builder()
                    .method(method.clone())
                    .uri(&path)
                    .header(header_name, header_value)
                    .header(CONTENT_TYPE, "application/json")
                    .body(Body::from("{}"))
                    .expect("the request is valid");
                let answer = server.send_request(request).await;
                assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
                assert_eq!(answer.error_code(), "unauthenticated", "{case}");
            }
        }
    }
    assert!(
        server.database.contents().await == contents_before,
        "no request changed a table"
    );
    let level = library_level(server, &of_team.token).await;
    assert_eq!(level.as_deref(), Some("admin"));
}

// AC: AP-01.5
#[tokio::test]
async fn ap_01_5_a_session_opens_nothing_at_v1_and_is_not_renewed_there() {
    let server = SharingServer::start("v1-cookie").await;
    add_example_proposal(&server).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let session_cookie = format!("dbtablesketch_session={}", server.owner_token);
    // Late enough that a request to the app renews the session.
    server.clock.set(fixed_now() + Duration::days(2));
    let sessions = async || server.database.contents().await["sessions"].clone();
    let sessions_before = sessions().await;

    for rule in routes_with_token() {
        let path = example_path(rule);
        for token in [None, Some(made.token.as_str())] {
            let has_token = token.is_some();
            let case = format!("{} {path}, with a token: {has_token}", rule.method);
            let mut request = example_request(rule, token);
            let cookie = session_cookie.parse().expect("the cookie is a header");
            request.headers_mut().insert(COOKIE, cookie);
            // This also checks that the answer sets no cookie.
            let answer = server.send_request(request).await;
            assert_v1_answer(&answer, &case);
            if has_token {
                assert!(answer.status.is_success(), "{case}");
            } else {
                assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
                assert_eq!(answer.error_code(), "unauthenticated", "{case}");
            }
        }
    }
    assert!(
        sessions().await == sessions_before,
        "a request to /v1 changed a session"
    );

    let answer = server
        .send(
            Method::GET,
            "/api/auth/session",
            None,
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    assert!(answer.header(SET_COOKIE).is_some(), "the app renews it");
}
