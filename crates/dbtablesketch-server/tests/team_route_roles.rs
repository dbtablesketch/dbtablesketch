//! Every route below one team, sent by people of each kind (TM-02.1) and by the instance admin
//! without a part in the team (TM-03.7), over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The routes come from the router's own
//! table, `TEAM_ROUTE_RULES`; a line there without a request here fails every test of this file.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::teams::role::{
    ROLE_TOO_LOW_MESSAGE, TEAM_NOT_FOUND_MESSAGE, TeamRole,
};
use dbtablesketch_server::features::teams::route_rules::{
    TEAM_PATH, TEAM_ROUTE_RULES, TeamRightsRow, TeamRouteRule,
};
use serde_json::json;

use common::sharing_server::{Answer, LIBRARY_ID};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TEAM_NAME, TeamServer, role_body};

/// Another member of the team, whom the requests of row B5 are about.
const COLLEAGUE_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";

/// A second owner, whom the requests of row B6 are about.
const SECOND_OWNER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000004";

/// A group of the team with the colleague in it.
const EDITORS_GROUP_ID: &str = "editors";

/// A group of the team without members, so a refused request to join it can be seen to do nothing.
const EMPTY_GROUP_ID: &str = "empty";

/// A pending invitation to the team, so a refused request to revoke it can be seen to do nothing.
const INVITATION_ID: &str = "pending";

/// A valid body for a line of the table and what it answers whoever may send it. A new line needs
/// one here.
fn example_request(rule: &TeamRouteRule) -> (Option<String>, StatusCode) {
    match (rule.method.as_str(), rule.path) {
        ("GET", "" | "/members" | "/groups" | "/invitations") => (None, StatusCode::OK),
        ("PATCH", "") => (
            Some(json!({ "name": "Renamed" }).to_string()),
            StatusCode::OK,
        ),
        ("DELETE", "") => (
            Some(json!({ "confirmation": TEAM_NAME }).to_string()),
            StatusCode::NO_CONTENT,
        ),
        ("PATCH", "/members/{user_id}") => (Some(role_body("admin")), StatusCode::OK),
        ("DELETE", "/members/me" | "/members/{user_id}") => (None, StatusCode::NO_CONTENT),
        ("POST", "/groups") => (
            Some(json!({ "name": "Reviewers", "default_level": "comment" }).to_string()),
            StatusCode::CREATED,
        ),
        ("PATCH", "/groups/{group_id}") => (
            Some(json!({ "name": "Writers", "default_level": null }).to_string()),
            StatusCode::OK,
        ),
        ("DELETE", "/groups/{group_id}")
        | ("PUT" | "DELETE", "/groups/{group_id}/members/{user_id}") => {
            (None, StatusCode::NO_CONTENT)
        }
        ("POST", "/invitations") => (
            Some(json!({ "email": "new@example.com", "role": "member" }).to_string()),
            StatusCode::CREATED,
        ),
        ("DELETE", "/invitations/{invitation_id}") => (None, StatusCode::NO_CONTENT),
        (method, path) => panic!("add a request for {method} {TEAM_PATH}{path} to this test"),
    }
}

async fn start_with_colleagues(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(&format!("routes-{test_name}")).await;
    team_server
        .add_person(COLLEAGUE_USER_ID, "mary@example.com", "member")
        .await;
    team_server
        .add_person(SECOND_OWNER_USER_ID, "shaw@example.com", "owner")
        .await;
    for (group_id, name) in [(EDITORS_GROUP_ID, "Editors"), (EMPTY_GROUP_ID, "Empty")] {
        team_server
            .change(
                "INSERT INTO user_groups (id, team_id, name, default_level, is_everyone) \
                 VALUES (?, ?, ?, 'edit', FALSE)",
                &[group_id, &team_server.team_id, name],
            )
            .await;
    }
    team_server
        .change(
            "INSERT INTO user_group_members (group_id, user_id) VALUES (?, ?)",
            &[EDITORS_GROUP_ID, COLLEAGUE_USER_ID],
        )
        .await;
    team_server
        .change(
            "INSERT INTO invitations (id, token_hash, email, invited_by, expires_at, team_id, role) \
             VALUES (?, 'hash', 'invited@example.com', ?, '2026-12-20T09:30:00Z', ?, 'member')",
            &[
                INVITATION_ID,
                &team_server.owner_user_id,
                &team_server.team_id,
            ],
        )
        .await;
    team_server
}

/// The member's request for this line of the table on this team.
async fn member_sends(team_server: &TeamServer, rule: &TeamRouteRule, team_id: &str) -> Answer {
    let concerned_user_id = if rule.row == TeamRightsRow::ManageOwners {
        SECOND_OWNER_USER_ID
    } else {
        COLLEAGUE_USER_ID
    };
    let group_id = if rule.method == Method::PUT {
        EMPTY_GROUP_ID
    } else {
        EDITORS_GROUP_ID
    };
    let path = format!("/api{TEAM_PATH}{}", rule.path)
        .replace("{team_id}", team_id)
        .replace("{group_id}", group_id)
        .replace("{invitation_id}", INVITATION_ID)
        .replace("{user_id}", concerned_user_id);
    assert!(!path.contains('{'), "fill in every id of {path}");
    let (body, _) = example_request(rule);
    team_server
        .member_sends(rule.method.clone(), &path, body.as_deref())
        .await
}

fn case_name(rule: &TeamRouteRule, sender: &str) -> String {
    format!(
        "{} {TEAM_PATH}{} ({:?}) by {sender}",
        rule.method, rule.path, rule.row
    )
}

/// Sends every line of the table with this role: refused below the row's role, done from it on.
/// Refused requests share a server, since they change nothing; each other one has its own.
async fn check_every_route_with(role: TeamRole) {
    let refusing_server = start_with_colleagues(&format!("{}-refused", role.as_str())).await;
    refusing_server
        .set_role(MEMBER_USER_ID, role.as_str())
        .await;
    for rule in TEAM_ROUTE_RULES {
        let case = case_name(rule, role.as_str());
        if role < rule.row.needed_role() {
            let contents_before = refusing_server.server.database.contents().await;
            let answer = member_sends(&refusing_server, rule, &refusing_server.team_id).await;
            assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
            assert_eq!(
                answer.json(),
                json!({ "error": { "code": "forbidden", "message": ROLE_TOO_LOW_MESSAGE } }),
                "{case}"
            );
            let contents_after = refusing_server.server.database.contents().await;
            assert!(contents_after == contents_before, "{case} changed a table");
            continue;
        }
        let allowing_server = start_with_colleagues(&format!("{}-allowed", role.as_str())).await;
        allowing_server
            .set_role(MEMBER_USER_ID, role.as_str())
            .await;
        let answer = member_sends(&allowing_server, rule, &allowing_server.team_id).await;
        let (_, allowed_status) = example_request(rule);
        assert_eq!(answer.status, allowed_status, "{case}");
    }
}

/// Every line of the table answers the member as a team that does not exist, in its status, its
/// headers and every byte of its body, and changes nothing.
async fn check_every_route_is_missing_on(team_server: &TeamServer, sender: &str) {
    for rule in TEAM_ROUTE_RULES {
        let case = case_name(rule, sender);
        let contents_before = team_server.server.database.contents().await;
        let answer = member_sends(team_server, rule, &team_server.team_id).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
        assert_eq!(
            answer.json(),
            json!({ "error": { "code": "not_found", "message": TEAM_NOT_FOUND_MESSAGE } }),
            "{case}"
        );
        let missing_answer = member_sends(team_server, rule, MISSING_TEAM_ID).await;
        assert_eq!(answer, missing_answer, "{case}");
        let contents_after = team_server.server.database.contents().await;
        assert!(contents_after == contents_before, "{case} changed a table");
    }
}

// AC: TM-02.1
#[tokio::test]
async fn tm_02_1_to_an_outsider_every_route_answers_as_for_an_unknown_team() {
    let team_server = start_with_colleagues("outsider").await;
    check_every_route_is_missing_on(&team_server, "an outsider").await;
}

// AC: TM-02.1
#[tokio::test]
async fn tm_02_1_to_a_guest_of_a_diagram_every_route_answers_as_for_an_unknown_team() {
    let team_server = start_with_colleagues("guest").await;
    team_server.move_library_into_team().await;
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    assert_eq!(team_server.member_level().await.as_deref(), Some("comment"));
    check_every_route_is_missing_on(&team_server, "a guest").await;
}

// AC: TM-02.1
#[tokio::test]
async fn tm_02_1_to_a_member_every_route_answers_as_its_row_says() {
    check_every_route_with(TeamRole::Member).await;
}

// AC: TM-07.2
#[tokio::test]
async fn tm_07_2_admin_on_a_diagram_gives_a_member_nothing_of_rows_b5_and_b6() {
    let team_server = start_with_colleagues("diagram-admin").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    team_server.grant_to_member(LIBRARY_ID, "admin").await;
    assert_eq!(team_server.member_level().await.as_deref(), Some("admin"));
    let contents_before = team_server.server.database.contents().await;
    for rule in TEAM_ROUTE_RULES {
        if rule.row.needed_role() == TeamRole::Member {
            continue;
        }
        let case = case_name(rule, "a member with admin on a diagram");
        let answer = member_sends(&team_server, rule, &team_server.team_id).await;
        assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
        assert_eq!(answer.error_code(), "forbidden", "{case}");
    }
    assert!(team_server.server.database.contents().await == contents_before);
}

// AC: TM-02.1
#[tokio::test]
async fn tm_02_1_to_an_admin_every_route_answers_as_its_row_says() {
    check_every_route_with(TeamRole::Admin).await;
}

// AC: TM-02.1
#[tokio::test]
async fn tm_02_1_to_an_owner_every_route_answers_as_its_row_says() {
    check_every_route_with(TeamRole::Owner).await;
}

// AC: TM-03.7
#[tokio::test]
async fn tm_03_7_the_instance_admin_without_a_part_in_a_team_finds_it_on_no_route() {
    let team_server = start_with_colleagues("instance-admin").await;
    team_server
        .change(
            "UPDATE users SET role = 'admin' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    check_every_route_is_missing_on(&team_server, "the instance admin").await;
}
