//! Deleting somebody else's account as the instance admin (SV-10.5) over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The person whose
//! account goes is the member of the test server. No assertion message prints anybody's id.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;
use serde_json::{Value, json};

use common::audit_log::{clear_audit_events, event_by, stored_events};
use common::invitation_steps::{READ_PATH, assert_error, send_signed_out, token_body, token_of};
use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL};
use common::team_server::{MEMBER_USER_ID, TEAM_NAME, TeamServer};
use common::user_requests::{USERS_PATH, make_member_an_admin, session_status};

const MARY_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";
const SHAW_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000004";
const PERSONAL_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000713";

fn user_path(user_id: &str) -> String {
    format!("{USERS_PATH}/{user_id}")
}

/// The admin's request to delete the member's account with these new owners.
async fn admin_deletes_member(server: &TeamServer, new_owners: Value) -> Answer {
    let body = json!({ "confirmation": MEMBER_EMAIL, "new_owners": new_owners }).to_string();
    server
        .owner_sends(Method::DELETE, &user_path(MEMBER_USER_ID), Some(&body))
        .await
}

async fn read_outlook(server: &TeamServer) -> Value {
    let path = format!("{}/deletion", user_path(MEMBER_USER_ID));
    let answer = server.owner_sends(Method::GET, &path, None).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

/// Makes a team the member owns, with these other members, and answers its id.
async fn member_creates_team(
    server: &TeamServer,
    name: &str,
    other_members: &[(&str, &str)],
) -> String {
    let created = server
        .member_sends(
            Method::POST,
            "/api/teams",
            Some(&json!({ "name": name }).to_string()),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let team_id = created.json()["id"]
        .as_str()
        .expect("a team has an id")
        .to_owned();
    for (user_id, role) in other_members {
        server
            .change(
                "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)",
                &[&team_id, user_id, role],
            )
            .await;
    }
    team_id
}

async fn leave_team(server: &TeamServer, team_id: &str, user_id: &str) {
    server
        .change(
            "DELETE FROM team_members WHERE team_id = ? AND user_id = ?",
            &[team_id, user_id],
        )
        .await;
}

/// The members of a team with their roles, in the order of their ids.
async fn roles_in(server: &TeamServer, team_id: &str) -> Vec<Vec<String>> {
    server
        .server
        .database
        .text_rows(
            "SELECT user_id, role FROM team_members WHERE team_id = ? ORDER BY user_id",
            &[team_id],
        )
        .await
}

async fn member_row_count(server: &TeamServer) -> i64 {
    server
        .server
        .database
        .count("SELECT COUNT(*) FROM users WHERE id = ?", &[MEMBER_USER_ID])
        .await
}

/// A server with two people beside the owner and the member, and the ids of the member's teams: one
/// that needs a new owner and one the member is alone in. In the server's own team the member has the
/// role `member`.
async fn start_with_teams(test_name: &str) -> (TeamServer, String, String) {
    let server = TeamServer::start(test_name).await;
    server.set_role(MEMBER_USER_ID, "member").await;
    server
        .add_person(MARY_USER_ID, "mary@example.com", "member")
        .await;
    server
        .add_person(SHAW_USER_ID, "shaw@example.com", "member")
        .await;
    let other_members = [(MARY_USER_ID, "admin"), (SHAW_USER_ID, "member")];
    let shared_team_id = member_creates_team(&server, "Warehouse", &other_members).await;
    let own_team_id = member_creates_team(&server, "Alone", &[]).await;
    (server, shared_team_id, own_team_id)
}

// AC: SV-10.5, SV-12.1, TM-01.9
#[tokio::test]
async fn sv_10_5_the_admin_deletes_an_account_and_its_team_gets_the_named_owner() {
    let (server, shared_team_id, own_team_id) = start_with_teams("admin-deletes").await;
    let database = &server.server.database;
    let created = server
        .member_sends(
            Method::POST,
            "/api/diagrams",
            Some(&LIBRARY_DOCUMENT.replacen(LIBRARY_ID, PERSONAL_DIAGRAM_ID, 1)),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);

    // The whole answer: the two other teams only count, and no email is in it.
    let expected_outlook = json!({
        "personal_diagram_count": 1,
        "deleted_team_count": 1,
        "ownerless_teams": [{
            "id": shared_team_id,
            "name": "Warehouse",
            "members": [
                { "id": MARY_USER_ID, "name": "Mary Shaw" },
                { "id": SHAW_USER_ID, "name": "Mary Shaw" },
            ],
        }],
    });
    assert!(read_outlook(&server).await == expected_outlook);

    clear_audit_events(database).await;
    let new_owners = json!({ (shared_team_id.as_str()): SHAW_USER_ID });
    let deleted = admin_deletes_member(&server, new_owners).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(member_row_count(&server).await, 0);
    let member_session = session_status(&server.server, &server.server.member_token).await;
    assert_eq!(member_session, StatusCode::UNAUTHORIZED);
    let diagram_ids = database.text_rows("SELECT id FROM diagrams", &[]).await;
    assert_eq!(diagram_ids, [[LIBRARY_ID]]);
    let team_names = database
        .text_rows("SELECT name FROM teams ORDER BY name", &[])
        .await;
    assert_eq!(team_names, [[TEAM_NAME], ["Warehouse"]]);
    assert!(
        roles_in(&server, &shared_team_id).await
            == [[MARY_USER_ID, "admin"], [SHAW_USER_ID, "owner"]]
    );

    let by_admin = |kind, team_id: &str, subject_id: &str, details| {
        event_by(&server.owner_user_id, kind, team_id, subject_id, details)
    };
    let left_as = |role: &str| json!({ "role": { "old": role, "new": null } });
    let expected_events = [
        by_admin(
            AuditKind::MemberRoleChanged,
            &shared_team_id,
            SHAW_USER_ID,
            json!({ "role": { "old": "member", "new": "owner" } }),
        ),
        by_admin(
            AuditKind::MemberLeft,
            &shared_team_id,
            MEMBER_USER_ID,
            left_as("owner"),
        ),
        by_admin(
            AuditKind::MemberLeft,
            &server.team_id,
            MEMBER_USER_ID,
            left_as("member"),
        ),
        by_admin(AuditKind::TeamDeleted, "", &own_team_id, json!({})),
        by_admin(AuditKind::AccountDeleted, "", MEMBER_USER_ID, json!({})),
    ];
    let events = stored_events(database).await;
    assert_eq!(events.len(), expected_events.len());
    for expected_event in &expected_events {
        assert!(events.contains(expected_event), "{}", expected_event.kind);
    }
}

// AC: SV-10.5, TM-01.9
#[tokio::test]
async fn sv_10_5_without_an_owner_who_is_in_the_team_now_nothing_is_deleted() {
    let (server, shared_team_id, own_team_id) = start_with_teams("admin-owners").await;
    let database = &server.server.database;
    let shared = shared_team_id.as_str();
    let contents_before = database.contents().await;

    let refused = admin_deletes_member(&server, json!({})).await;
    assert_error(&refused, StatusCode::CONFLICT, "last_owner", "no new owner");
    assert_eq!(refused.json()["error"]["teams"], json!(["Warehouse"]));

    for (new_owners, case) in [
        (json!({ shared: "nobody" }), "no account"),
        (json!({ shared: MEMBER_USER_ID }), "the person who goes"),
        (
            json!({ shared: server.owner_user_id }),
            "the admin, who is not in the team",
        ),
        (
            json!({ shared: MARY_USER_ID, (own_team_id.as_str()): MARY_USER_ID }),
            "a team nobody else is in",
        ),
        (
            json!({ shared: MARY_USER_ID, "missing": MARY_USER_ID }),
            "no team",
        ),
    ] {
        let refused = admin_deletes_member(&server, new_owners).await;
        let status = StatusCode::UNPROCESSABLE_ENTITY;
        assert_error(&refused, status, "not_in_team", case);
    }
    assert!(database.contents().await == contents_before);
}

// AC: SV-10.5
#[tokio::test]
async fn sv_10_5_a_member_who_leaves_between_the_two_requests_becomes_no_owner() {
    let (server, shared_team_id, _) = start_with_teams("admin-member-leaves").await;
    let database = &server.server.database;
    let new_owners = json!({ (shared_team_id.as_str()): SHAW_USER_ID });
    let outlook = read_outlook(&server).await;
    assert!(outlook["ownerless_teams"][0]["members"][1]["id"] == SHAW_USER_ID);

    leave_team(&server, &shared_team_id, SHAW_USER_ID).await;
    let contents_before = database.contents().await;
    let refused = admin_deletes_member(&server, new_owners.clone()).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    assert_error(&refused, status, "not_in_team", "one of two left");
    assert!(database.contents().await == contents_before);

    // The team would go now, which the admin has not been told.
    leave_team(&server, &shared_team_id, MARY_USER_ID).await;
    let contents_before = database.contents().await;
    let refused = admin_deletes_member(&server, new_owners).await;
    assert_error(&refused, status, "not_in_team", "everybody left");
    assert!(database.contents().await == contents_before);
}

// AC: SV-10.5
#[tokio::test]
async fn sv_10_5_a_team_with_another_owner_by_now_gets_no_second_one() {
    let (server, shared_team_id, _) = start_with_teams("admin-other-owner").await;
    server
        .change(
            "UPDATE team_members SET role = 'owner' WHERE team_id = ? AND user_id = ?",
            &[&shared_team_id, MARY_USER_ID],
        )
        .await;
    let new_owners = json!({ (shared_team_id.as_str()): SHAW_USER_ID });
    let deleted = admin_deletes_member(&server, new_owners).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert!(
        roles_in(&server, &shared_team_id).await
            == [[MARY_USER_ID, "owner"], [SHAW_USER_ID, "member"]]
    );
}

// AC: SV-10.5, AC-02.3
#[tokio::test]
async fn sv_10_5_a_failure_at_the_end_leaves_everything_as_it_was() {
    let (server, shared_team_id, _) = start_with_teams("admin-deletion-fails").await;
    let database = &server.server.database;
    database.refuse_user_deletes().await;
    let contents_before = database.contents().await;
    let new_owners = json!({ (shared_team_id.as_str()): MARY_USER_ID });
    let failed = admin_deletes_member(&server, new_owners).await;
    assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(database.contents().await == contents_before);
}

// AC: SV-10.5, SV-10.1, SV-10.4
#[tokio::test]
async fn sv_10_5_who_asks_whose_account_it_is_and_the_email_are_judged_first() {
    let (server, _, _) = start_with_teams("admin-refused").await;
    let database = &server.server.database;
    let owner_path = user_path(&server.owner_user_id);
    let member_path = user_path(MEMBER_USER_ID);
    let owner_token = Some(server.server.owner_token.as_str());
    let member_token = Some(server.server.member_token.as_str());
    let body = json!({ "confirmation": MEMBER_EMAIL }).to_string();
    let own_body = json!({ "confirmation": OWNER_EMAIL }).to_string();
    let send_all = async |requests: Vec<(&str, &str, Option<&str>, u16, &str)>| {
        let contents_before = database.contents().await;
        for (path, body, session_token, status, code) in requests {
            let answer = server
                .server
                .send(Method::DELETE, path, Some(body), session_token)
                .await;
            assert_eq!(answer.status.as_u16(), status, "{code}");
            assert_eq!(answer.error_code(), code);
        }
        assert!(database.contents().await == contents_before);
    };
    send_all(vec![
        (&member_path, &body, None, 401, "unauthenticated"),
        (&owner_path, &own_body, member_token, 403, "forbidden"),
        (&member_path, "{", owner_token, 400, "invalid_json"),
        (
            &member_path,
            "{}",
            owner_token,
            422,
            "confirmation_mismatch",
        ),
        (
            &member_path,
            &own_body,
            owner_token,
            422,
            "confirmation_mismatch",
        ),
        (
            "/api/instance/users/nobody",
            &body,
            owner_token,
            404,
            "not_found",
        ),
        (&owner_path, &own_body, owner_token, 409, "last_admin"),
    ])
    .await;

    for (user_id, session_token, status) in [
        (MEMBER_USER_ID, None, StatusCode::UNAUTHORIZED),
        (MEMBER_USER_ID, member_token, StatusCode::FORBIDDEN),
        ("nobody", owner_token, StatusCode::NOT_FOUND),
        (&server.owner_user_id, owner_token, StatusCode::CONFLICT),
    ] {
        let path = format!("{}/deletion", user_path(user_id));
        let answer = server
            .server
            .send(Method::GET, &path, None, session_token)
            .await;
        assert_eq!(answer.status, status);
    }

    // With a second admin one's own account still goes only through the account page.
    make_member_an_admin(&server.server).await;
    send_all(vec![(
        &owner_path,
        &own_body,
        owner_token,
        409,
        "own_account",
    )])
    .await;
}

// AC: SV-10.5, SV-10.2
#[tokio::test]
async fn sv_10_5_a_link_to_the_instance_the_person_kept_is_no_way_back_in() {
    let server = TeamServer::start("admin-kept-link").await;
    let made = server
        .owner_sends(
            Method::POST,
            "/api/instance/invitations",
            Some(&json!({ "email": MEMBER_EMAIL }).to_string()),
        )
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    // The email is compared without case.
    let body = json!({ "confirmation": " GRACE@example.com " }).to_string();
    let deleted = server
        .owner_sends(Method::DELETE, &user_path(MEMBER_USER_ID), Some(&body))
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let opened = send_signed_out(&server, READ_PATH, &token_body(&token_of(&made))).await;
    assert_error(
        &opened,
        StatusCode::NOT_FOUND,
        "invitation_not_found",
        "a kept link",
    );
}
