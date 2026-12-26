//! What deleting an account does to the person's teams (TM-01.9) over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use serde_json::json;

use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL};
use common::team_server::{MEMBER_USER_ID, TEAM_NAME, TeamServer};
use common::valid_password;

const COLLEAGUE_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";

/// Diagrams the member makes: in the shared team, in a team of their own and outside every team.
const SHARED_TEAM_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000711";
const OWN_TEAM_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000712";
const PERSONAL_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000713";

/// The member's request to delete their account, right in its password and confirmation.
async fn member_deletes_account(team_server: &TeamServer) -> Answer {
    let body = json!({ "password": valid_password(), "confirmation": MEMBER_EMAIL });
    team_server
        .member_sends(Method::DELETE, "/api/account", Some(&body.to_string()))
        .await
}

/// Makes a team the member is alone in.
async fn member_creates_team(team_server: &TeamServer, name: &str) -> String {
    let created = team_server
        .member_sends(
            Method::POST,
            "/api/teams",
            Some(&json!({ "name": name }).to_string()),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    created.json()["id"]
        .as_str()
        .expect("a team has an id")
        .to_owned()
}

async fn member_creates_diagram(team_server: &TeamServer, query: &str, diagram_id: &str) {
    let created = team_server
        .member_sends(
            Method::POST,
            &format!("/api/diagrams{query}"),
            Some(&LIBRARY_DOCUMENT.replacen(LIBRARY_ID, diagram_id, 1)),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
}

/// How many teams have nobody as an owner.
async fn ownerless_team_count(team_server: &TeamServer) -> i64 {
    team_server
        .server
        .database
        .count(
            "SELECT COUNT(*) FROM teams WHERE NOT EXISTS (SELECT 1 FROM team_members \
             WHERE team_members.team_id = teams.id AND team_members.role = 'owner')",
            &[],
        )
        .await
}

async fn member_row_count(team_server: &TeamServer) -> i64 {
    team_server
        .server
        .database
        .count("SELECT COUNT(*) FROM users WHERE id = ?", &[MEMBER_USER_ID])
        .await
}

// AC: TM-01.9
#[tokio::test]
async fn tm_01_9_teams_without_anybody_else_go_and_diagrams_in_others_stay_without_a_creator() {
    let team_server = TeamServer::start("account-teams").await;
    let database = &team_server.server.database;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let own_team_id = member_creates_team(&team_server, "Alone").await;
    let shared_query = format!("?team_id={}", team_server.team_id);
    member_creates_diagram(&team_server, &shared_query, SHARED_TEAM_DIAGRAM_ID).await;
    let own_query = format!("?team_id={own_team_id}");
    member_creates_diagram(&team_server, &own_query, OWN_TEAM_DIAGRAM_ID).await;
    member_creates_diagram(&team_server, "", PERSONAL_DIAGRAM_ID).await;
    // They are a guest on the owner's library too.
    team_server.grant_to_member(LIBRARY_ID, "view").await;

    let deleted = member_deletes_account(&team_server).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(member_row_count(&team_server).await, 0);
    let teams = database.text_rows("SELECT name FROM teams", &[]).await;
    assert_eq!(teams, [[TEAM_NAME]]);
    let diagrams = database
        .text_rows(
            "SELECT id, COALESCE(creator_user_id, 'nobody') FROM diagrams ORDER BY id",
            &[],
        )
        .await;
    assert!(
        diagrams
            == [
                [LIBRARY_ID, team_server.owner_user_id.as_str()],
                [SHARED_TEAM_DIAGRAM_ID, "nobody"],
            ],
        "the library and the shared team's diagram stay"
    );
    assert_eq!(
        database
            .count("SELECT COUNT(*) FROM diagram_user_grants", &[])
            .await,
        0
    );
    assert!(
        team_server.stored_roles().await
            == [[team_server.owner_user_id.clone(), "owner".to_owned()]]
    );
    let opened = team_server
        .owner_sends(
            Method::GET,
            &format!("/api/diagrams/{SHARED_TEAM_DIAGRAM_ID}"),
            None,
        )
        .await;
    assert_eq!(opened.status, StatusCode::OK);
}

// AC: TM-01.9
#[tokio::test]
async fn tm_01_9_the_only_owner_of_teams_with_other_members_keeps_the_account() {
    let team_server = TeamServer::start("account-last-owner").await;
    let database = &team_server.server.database;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    member_creates_team(&team_server, "Alone").await;
    let colleague_user_id = COLLEAGUE_USER_ID;
    team_server
        .add_person(colleague_user_id, "mary@example.com", "member")
        .await;
    for name in ["Warehouse", "archive"] {
        let team_id = member_creates_team(&team_server, name).await;
        team_server
            .change(
                "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'admin')",
                &[&team_id, colleague_user_id],
            )
            .await;
    }

    let contents_before = database.contents().await;
    let refused = member_deletes_account(&team_server).await;
    assert_eq!(refused.status, StatusCode::CONFLICT);
    assert_eq!(refused.error_code(), "last_owner");
    assert_eq!(
        refused.json()["error"]["teams"],
        json!(["archive", "Warehouse"])
    );
    assert!(database.contents().await == contents_before);

    team_server
        .change(
            "UPDATE team_members SET role = 'owner' WHERE user_id = ? AND role = 'admin'",
            &[colleague_user_id],
        )
        .await;
    let deleted = member_deletes_account(&team_server).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(member_row_count(&team_server).await, 0);
    assert_eq!(ownerless_team_count(&team_server).await, 0);
}

// AC: TM-01.9
#[tokio::test]
async fn tm_01_9_two_owners_who_go_at_the_same_moment_leave_one() {
    for is_deletion_first in [true, false] {
        let team_server = TeamServer::start(&format!("account-race-{is_deletion_first}")).await;
        team_server.set_role(MEMBER_USER_ID, "owner").await;
        team_server
            .add_person(COLLEAGUE_USER_ID, "mary@example.com", "member")
            .await;
        // Both requests start while another transaction holds the team.
        let holding = team_server
            .server
            .database
            .execute_uncommitted(
                "UPDATE teams SET name = name WHERE id = ?",
                &[&team_server.team_id],
            )
            .await;
        let head_start = Duration::from_millis(200);
        let deletion = async {
            if !is_deletion_first {
                tokio::time::sleep(head_start).await;
            }
            member_deletes_account(&team_server).await
        };
        let leave_path = team_server.team_path("/members/me");
        let leaving = async {
            if is_deletion_first {
                tokio::time::sleep(head_start).await;
            }
            team_server
                .owner_sends(Method::DELETE, &leave_path, None)
                .await
        };
        let let_go_later = async {
            tokio::time::sleep(Duration::from_millis(600)).await;
            holding.commit().await;
        };
        let (deleted, left, ()) = tokio::join!(deletion, leaving, let_go_later);
        let mut statuses = [deleted.status, left.status];
        statuses.sort();
        assert_eq!(
            statuses,
            [StatusCode::NO_CONTENT, StatusCode::CONFLICT],
            "deletion first: {is_deletion_first}"
        );
        assert_eq!(team_server.owner_count().await, 1);
    }
}

// AC: TM-01.9
#[tokio::test]
async fn tm_01_9_a_team_joined_during_the_deletion_is_left_too() {
    let team_server = TeamServer::start("account-race-join").await;
    let joining = team_server
        .server
        .database
        .execute_uncommitted(
            "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'member')",
            &[&team_server.team_id, MEMBER_USER_ID],
        )
        .await;
    let join_later = async {
        tokio::time::sleep(Duration::from_millis(400)).await;
        joining.commit().await;
    };
    let (deleted, ()) = tokio::join!(member_deletes_account(&team_server), join_later);
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(member_row_count(&team_server).await, 0);
    assert_eq!(team_server.owner_count().await, 1);
    assert_eq!(team_server.stored_roles().await.len(), 1);
}
