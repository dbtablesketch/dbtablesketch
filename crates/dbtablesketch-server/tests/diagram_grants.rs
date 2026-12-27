//! Grants on a diagram to the members and user groups of its team and to its guests (TM-04) over the real router and
//! a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use serde_json::json;

use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID, diagram_path};
use common::team_server::{MEMBER_USER_ID, TeamServer, grant_path, level_body};

/// A user id nobody has.
const MISSING_USER_ID: &str = "0193b8a0-0000-7000-8000-0000000000fd";

fn assert_error(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

fn member_grantee() -> String {
    format!("users/{MEMBER_USER_ID}")
}

/// The library in the team, with the member in it and without any grant.
async fn start_with_member(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(&format!("grants-{test_name}")).await;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
}

async fn grant_count(team_server: &TeamServer) -> i64 {
    let database = &team_server.server.database;
    database
        .count("SELECT COUNT(*) FROM diagram_user_grants", &[])
        .await
        + database
            .count("SELECT COUNT(*) FROM diagram_group_grants", &[])
            .await
}

/// Gives, repeats, changes and takes a grant, and reads the member's level after each step.
async fn check_grants_to(team_server: &TeamServer, grantee: &str, id_field: &str) {
    // No message below names the grantee: what a failed test prints is a log, and no id goes there.
    let (_, grantee_id) = grantee.split_once('/').expect("a kind and an id");
    for level in ["view", "comment", "edit", "admin", "view"] {
        let granted = team_server.owner_grants(grantee, level).await;
        assert_eq!(granted.status, StatusCode::OK, "{level}");
        assert_eq!(
            granted.json(),
            json!({ id_field: grantee_id, "level": level })
        );
        assert_eq!(
            team_server.member_level().await.as_deref(),
            Some(level),
            "{level}"
        );

        let contents_before = team_server.server.database.contents().await;
        let repeated = team_server.owner_grants(grantee, level).await;
        assert_eq!(repeated, granted, "{level} again");
        assert!(
            team_server.server.database.contents().await == contents_before,
            "{level} again changed a table"
        );
    }
    assert_eq!(grant_count(team_server).await, 1);

    for case in ["with a grant", "without one"] {
        let removed = team_server
            .owner_sends(Method::DELETE, &grant_path(grantee), None)
            .await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT, "{case}");
        assert_eq!(team_server.member_level().await, None, "{case}");
        assert_eq!(grant_count(team_server).await, 0, "{case}");
    }
}

// AC: TM-04.1
#[tokio::test]
async fn tm_04_1_a_grant_to_a_person_holds_from_their_next_request() {
    let team_server = start_with_member("person").await;
    check_grants_to(&team_server, &member_grantee(), "user_id").await;
}

// AC: TM-04.1
#[tokio::test]
async fn tm_04_1_a_grant_to_a_group_holds_from_its_members_next_request() {
    let team_server = start_with_member("group").await;
    let group_id = team_server.create_group("Editors", None).await;
    team_server.join_group(&group_id, MEMBER_USER_ID).await;
    check_grants_to(&team_server, &format!("groups/{group_id}"), "group_id").await;
}

// AC: TM-04.1
#[tokio::test]
async fn tm_04_1_a_member_with_admin_gives_grants_and_loses_that_with_their_own() {
    let team_server = start_with_member("members-admin").await;
    let colleague_user_id = "0193b8a0-0000-7000-8000-000000000003";
    team_server
        .add_person(colleague_user_id, "mary@example.com", "member")
        .await;
    team_server.owner_grants(&member_grantee(), "admin").await;
    let colleague_path = grant_path(&format!("users/{colleague_user_id}"));
    let granted = team_server
        .member_sends(Method::PUT, &colleague_path, Some(&level_body("edit")))
        .await;
    assert_eq!(granted.status, StatusCode::OK);

    let given_up = team_server
        .member_sends(Method::DELETE, &grant_path(&member_grantee()), None)
        .await;
    assert_eq!(given_up.status, StatusCode::NO_CONTENT);
    let refused = team_server
        .member_sends(Method::DELETE, &colleague_path, None)
        .await;
    assert_error(
        &refused,
        StatusCode::NOT_FOUND,
        "not_found",
        "without a grant",
    );
    assert_eq!(grant_count(&team_server).await, 1);
}

// AC: TM-04.2
#[tokio::test]
async fn tm_04_2_nobody_outside_the_team_gets_a_grant_and_the_answer_tells_nothing_about_them() {
    let team_server = TeamServer::start("grants-outsiders").await;
    team_server
        .change(
            "INSERT INTO teams (id, name) VALUES ('other', 'Other')",
            &[],
        )
        .await;
    team_server
        .change(
            "INSERT INTO user_groups (id, team_id, name, is_everyone) \
             VALUES ('other-editors', 'other', 'Editors', FALSE)",
            &[],
        )
        .await;
    let own_group = format!("groups/{}", team_server.create_group("Editors", None).await);
    let grantees = [
        member_grantee(),
        format!("users/{MISSING_USER_ID}"),
        "groups/other-editors".to_owned(),
        "groups/no-group".to_owned(),
    ];
    // A personal diagram has no team, so not even its owner's group can be named there.
    for is_in_team in [false, true] {
        let mut refused_grantees = grantees.to_vec();
        if is_in_team {
            team_server.move_library_into_team().await;
        } else {
            refused_grantees.push(own_group.clone());
        }
        let contents_before = team_server.server.database.contents().await;
        let mut refusals = Vec::new();
        for (grantee_index, grantee) in refused_grantees.iter().enumerate() {
            let answer = team_server.owner_grants(grantee, "view").await;
            let case = format!("grantee {grantee_index}, in a team: {is_in_team}");
            assert_error(
                &answer,
                StatusCode::UNPROCESSABLE_ENTITY,
                "not_in_team",
                &case,
            );
            refusals.push(answer);
        }
        assert!(refusals.iter().all(|refusal| *refusal == refusals[0]));
        assert!(team_server.server.database.contents().await == contents_before);
    }
}

// AC: TM-04.2
#[tokio::test]
async fn tm_04_2_a_guest_can_be_named_on_a_personal_diagram_and_on_a_teams() {
    let team_server = TeamServer::start("grants-guest").await;
    team_server.grant_to_member(LIBRARY_ID, "view").await;
    for is_in_team in [false, true] {
        if is_in_team {
            team_server.move_library_into_team().await;
        }
        for level in ["comment", "view"] {
            let case = format!("{level}, in a team: {is_in_team}");
            let changed = team_server.owner_grants(&member_grantee(), level).await;
            assert_eq!(changed.status, StatusCode::OK, "{case}");
            assert_eq!(
                team_server.member_level().await.as_deref(),
                Some(level),
                "{case}"
            );
        }
    }
}

// The server's half of TM-06.5, whose other half is revoking a pending invitation.
#[tokio::test]
async fn a_guest_never_gets_more_than_comment_and_can_be_removed() {
    let team_server = TeamServer::start("grants-guest-level").await;
    team_server.move_library_into_team().await;
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    let contents_before = team_server.server.database.contents().await;
    for level in ["edit", "admin"] {
        let refused = team_server.owner_grants(&member_grantee(), level).await;
        assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY, "{level}");
        assert_eq!(
            refused.json(),
            json!({ "error": {
                "code": "guest_level",
                "message": "Guests can view or comment. To edit together, use a team.",
            } }),
            "{level}"
        );
    }
    assert!(team_server.server.database.contents().await == contents_before);

    let removed = team_server
        .owner_sends(Method::DELETE, &grant_path(&member_grantee()), None)
        .await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert_eq!(team_server.member_level().await, None);
    // Without the grant they are a stranger again, whom only an invitation lets in.
    let refused = team_server.owner_grants(&member_grantee(), "view").await;
    assert_error(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "not_in_team",
        "a guest who was removed",
    );
}

// AC: TM-04.2
#[tokio::test]
async fn tm_04_2_a_level_that_is_none_of_the_four_changes_nothing() {
    let team_server = start_with_member("invalid-level").await;
    team_server.owner_grants(&member_grantee(), "view").await;
    let contents_before = team_server.server.database.contents().await;
    for body in [
        level_body("none"),
        level_body("Edit"),
        json!({ "level": null }).to_string(),
        json!({ "level": 3 }).to_string(),
        "{}".to_owned(),
    ] {
        let answer = team_server
            .owner_sends(Method::PUT, &grant_path(&member_grantee()), Some(&body))
            .await;
        assert_error(
            &answer,
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_level",
            &body,
        );
    }
    let answer = team_server
        .owner_sends(
            Method::PUT,
            &grant_path(&member_grantee()),
            Some("\"edit\""),
        )
        .await;
    assert_error(&answer, StatusCode::BAD_REQUEST, "invalid_json", "a text");
    assert!(team_server.server.database.contents().await == contents_before);
}

// AC: TM-04.6
#[tokio::test]
async fn tm_04_6_two_admins_who_change_different_entries_at_once_both_keep_their_change() {
    let team_server = start_with_member("two-admins").await;
    let colleague_user_id = "0193b8a0-0000-7000-8000-000000000003";
    team_server
        .add_person(colleague_user_id, "mary@example.com", "member")
        .await;
    team_server.owner_grants(&member_grantee(), "admin").await;
    let colleague_path = grant_path(&format!("users/{colleague_user_id}"));
    let group_id = team_server.create_group("Editors", None).await;
    let group_path = grant_path(&format!("groups/{group_id}"));
    let database = &team_server.server.database;
    let diagrams_before = database.contents().await["diagrams"].clone();

    for (colleague_level, group_level) in [("view", "comment"), ("edit", "view")] {
        // Holds the diagram's row, so both requests have started before either can go on.
        let holding = database
            .execute_uncommitted(
                "UPDATE diagrams SET name = name WHERE id = ?",
                &[LIBRARY_ID],
            )
            .await;
        let colleague_body = level_body(colleague_level);
        let group_body = level_body(group_level);
        let let_go_later = async {
            tokio::time::sleep(Duration::from_millis(300)).await;
            holding.commit().await;
        };
        let (by_owner, by_member, ()) = tokio::join!(
            team_server.owner_sends(Method::PUT, &colleague_path, Some(&colleague_body)),
            team_server.member_sends(Method::PUT, &group_path, Some(&group_body)),
            let_go_later,
        );
        assert_eq!(by_owner.status, StatusCode::OK, "{colleague_level}");
        assert_eq!(by_member.status, StatusCode::OK, "{group_level}");
        let stored_colleague_level = database
            .text(
                "SELECT level FROM diagram_user_grants WHERE user_id = ?",
                &[colleague_user_id],
            )
            .await;
        let stored_group_level = database
            .text(
                "SELECT level FROM diagram_group_grants WHERE group_id = ?",
                &[&group_id],
            )
            .await;
        assert_eq!(stored_colleague_level, colleague_level);
        assert_eq!(stored_group_level, group_level);
    }
    assert!(database.contents().await["diagrams"] == diagrams_before);
}

// AC: TM-04.6
#[tokio::test]
async fn tm_04_6_a_grant_leaves_the_diagrams_row_as_it_is_and_does_not_stop_a_save() {
    let team_server = start_with_member("revision").await;
    let group_id = team_server.create_group("Editors", None).await;
    let diagrams_before = team_server.server.database.contents().await["diagrams"].clone();
    for grantee in [member_grantee(), format!("groups/{group_id}")] {
        let granted = team_server.owner_grants(&grantee, "edit").await;
        assert_eq!(granted.status, StatusCode::OK);
        let removed = team_server
            .owner_sends(Method::DELETE, &grant_path(&grantee), None)
            .await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT);
    }
    assert!(team_server.server.database.contents().await["diagrams"] == diagrams_before);
    let saved = team_server
        .owner_sends(
            Method::PUT,
            &format!("{}?base_revision=1", diagram_path()),
            Some(LIBRARY_DOCUMENT),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
}

// AC: TM-01.7
#[tokio::test]
async fn tm_01_7_a_grant_at_the_moment_of_a_removal_leaves_nothing_behind() {
    let team_server = start_with_member("race-removal").await;
    let path = grant_path(&member_grantee());
    let body = level_body("edit");
    for is_removal_first in [true, false, true, false] {
        team_server.set_role(MEMBER_USER_ID, "member").await;
        let [removed, granted] = team_server
            .remove_member_during(is_removal_first, &path, Some(&body))
            .await;
        assert_eq!(removed, StatusCode::NO_CONTENT);
        // Whichever came first, the grant went with the membership or was never given.
        assert!(
            [StatusCode::OK, StatusCode::UNPROCESSABLE_ENTITY].contains(&granted),
            "{granted}"
        );
        assert_eq!(
            team_server
                .server
                .database
                .count(
                    "SELECT COUNT(*) FROM diagram_user_grants WHERE diagram_id = ?",
                    &[LIBRARY_ID]
                )
                .await,
            0,
            "removal first: {is_removal_first}, the grant answered {granted}"
        );
    }
}
