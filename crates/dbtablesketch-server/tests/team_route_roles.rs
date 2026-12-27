//! Every route below one team, sent by people of each kind (TM-02.1) and by the instance admin
//! without a part in the team (TM-03.7), over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The routes come from the router's own
//! table, `TEAM_ROUTE_RULES`; a line there without a request here fails every test of this file.

mod common;

use axum::http::StatusCode;
use dbtablesketch_server::features::teams::role::{
    ROLE_TOO_LOW_MESSAGE, TEAM_NOT_FOUND_MESSAGE, TeamRole,
};
use dbtablesketch_server::features::teams::route_rules::{
    TEAM_PATH, TEAM_ROUTE_RULES, TeamRouteRule,
};
use serde_json::json;

use common::sharing_server::LIBRARY_ID;
use common::team_requests::{example_request, member_sends, start_with_colleagues};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TeamServer};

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
