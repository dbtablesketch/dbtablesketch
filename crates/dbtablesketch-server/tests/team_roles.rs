//! Teams, their members and the roles (TM-01.1, TM-01.7, TM-02.2 to TM-02.5) over the real router
//! and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). Until
//! diagrams are made in a team and people invited, the tests write both into the tables.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use serde_json::json;

use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, diagram_path,
};
use common::team_server::{MEMBER_USER_ID, TeamServer, role_body};

/// A second diagram, which the member makes.
const MEMBERS_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000702";

/// A third diagram, which is in another team.
const OTHER_TEAMS_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000703";

fn assert_error(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

fn library_with_id(diagram_id: &str) -> String {
    LIBRARY_DOCUMENT.replace(LIBRARY_ID, diagram_id)
}

fn members_path(team_server: &TeamServer, user_id: &str) -> String {
    team_server.team_path(&format!("/members/{user_id}"))
}

// AC: TM-01.1
#[tokio::test]
async fn tm_01_1_whoever_makes_a_team_owns_it_and_sees_only_the_teams_they_are_in() {
    let team_server = TeamServer::start("create").await;
    let created = team_server
        .member_sends(
            Method::POST,
            "/api/teams",
            Some(&json!({ "name": "  Library  " }).to_string()),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let library_team = created.json();
    let library_team_id = library_team["id"].as_str().expect("a team has an id");
    assert_eq!(
        library_team,
        json!({ "id": library_team_id, "name": "Library", "role": "owner" })
    );

    let members_teams = team_server
        .member_sends(Method::GET, "/api/teams", None)
        .await;
    assert_eq!(members_teams.status, StatusCode::OK);
    assert_eq!(members_teams.json(), json!([library_team]));

    team_server
        .change(
            "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'admin')",
            &[library_team_id, &team_server.owner_user_id],
        )
        .await;
    let owners_teams = team_server
        .owner_sends(Method::GET, "/api/teams", None)
        .await;
    assert_eq!(
        owners_teams.json(),
        json!([
            { "id": library_team_id, "name": "Library", "role": "admin" },
            { "id": team_server.team_id, "name": "Shop", "role": "owner" },
        ])
    );
}

// AC: TM-01.1
#[tokio::test]
async fn tm_01_1_a_new_team_has_the_group_everyone_that_gives_edit() {
    let team_server = TeamServer::start("everyone").await;
    let groups = team_server
        .server
        .database
        .text_rows(
            "SELECT name, default_level FROM user_groups WHERE team_id = ? AND is_everyone",
            &[&team_server.team_id],
        )
        .await;
    assert_eq!(groups, [["Everyone", "edit"]]);
    assert_eq!(
        team_server
            .server
            .database
            .count("SELECT COUNT(*) FROM user_groups", &[])
            .await,
        1
    );
}

// AC: TM-01.1
#[tokio::test]
async fn tm_01_1_a_team_name_has_1_to_100_characters_after_trimming() {
    let team_server = TeamServer::start("name").await;
    let longest_name = "ä".repeat(100);
    let contents_before = team_server.server.database.contents().await;
    let requests = [
        (Method::POST, "/api/teams".to_owned()),
        (Method::PATCH, team_server.team_path("")),
    ];
    for (method, path) in &requests {
        for (body, code) in [
            (json!({ "name": "   " }), "name_required"),
            (json!({}), "name_required"),
            (
                json!({ "name": format!("{longest_name}b") }),
                "name_too_long",
            ),
        ] {
            let answer = team_server
                .owner_sends(method.clone(), path, Some(&body.to_string()))
                .await;
            let case = format!("{method} {body}");
            assert_error(
                &answer,
                StatusCode::UNPROCESSABLE_ENTITY,
                "invalid_fields",
                &case,
            );
            assert_eq!(answer.json()["error"]["fields"]["name"]["code"], code);
        }
        let answer = team_server
            .owner_sends(method.clone(), path, Some("\"Shop\""))
            .await;
        assert_error(&answer, StatusCode::BAD_REQUEST, "invalid_json", path);
    }
    assert!(team_server.server.database.contents().await == contents_before);

    for (method, path) in &requests {
        let body = json!({ "name": format!(" {longest_name} ") }).to_string();
        let answer = team_server
            .owner_sends(method.clone(), path, Some(&body))
            .await;
        assert!(answer.status.is_success(), "{method}");
        assert_eq!(answer.json()["name"], json!(longest_name), "{method}");
    }
}

#[tokio::test]
async fn a_renamed_team_has_its_new_name_for_every_member() {
    let team_server = TeamServer::start("rename").await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let renamed = team_server
        .member_sends(
            Method::PATCH,
            &team_server.team_path(""),
            Some(&json!({ "name": " Store " }).to_string()),
        )
        .await;
    assert_eq!(renamed.status, StatusCode::OK);
    assert_eq!(
        renamed.json(),
        json!({ "id": team_server.team_id, "name": "Store", "role": "admin" })
    );
    let owners_answer = team_server
        .owner_sends(Method::GET, &team_server.team_path(""), None)
        .await;
    assert_eq!(
        owners_answer.json(),
        json!({ "id": team_server.team_id, "name": "Store", "role": "owner" })
    );
}

#[tokio::test]
async fn the_members_are_listed_by_name_with_their_email_and_role() {
    let team_server = TeamServer::start("members").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let members = team_server
        .member_sends(Method::GET, &team_server.team_path("/members"), None)
        .await;
    assert_eq!(members.status, StatusCode::OK);
    assert_eq!(
        members.json(),
        json!([
            {
                "user_id": team_server.owner_user_id,
                "name": OWNER_NAME,
                "email": OWNER_EMAIL,
                "role": "owner",
                "is_from_provider": false,
                "avatar_id": null,
            },
            {
                "user_id": MEMBER_USER_ID,
                "name": "Grace Hopper",
                "email": "grace@example.com",
                "role": "member",
                "is_from_provider": false,
                "avatar_id": null,
            },
        ])
    );
}

// AC: TM-02.2
#[tokio::test]
async fn tm_02_2_an_owner_or_admin_has_admin_on_every_diagram_and_a_member_only_what_grants_give() {
    let team_server = TeamServer::start("diagram-levels").await;
    team_server.move_library_into_team().await;
    team_server
        .change("UPDATE user_groups SET default_level = NULL", &[])
        .await;
    let member_path = members_path(&team_server, MEMBER_USER_ID);
    team_server.set_role(MEMBER_USER_ID, "member").await;
    assert_eq!(team_server.member_level().await, None);

    let give_role = async |role: &str| {
        let answer = team_server
            .owner_sends(Method::PATCH, &member_path, Some(&role_body(role)))
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{role}");
        assert_eq!(answer.json()["role"], role);
    };
    for role in ["admin", "owner"] {
        give_role(role).await;
        assert_eq!(
            team_server.member_level().await.as_deref(),
            Some("admin"),
            "{role}"
        );
        give_role("member").await;
        assert_eq!(team_server.member_level().await, None, "after {role}");
    }

    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    give_role("admin").await;
    assert_eq!(team_server.member_level().await.as_deref(), Some("admin"));
    give_role("member").await;
    assert_eq!(team_server.member_level().await.as_deref(), Some("comment"));
}

// AC: TM-02.3
#[tokio::test]
async fn tm_02_3_nobody_below_an_owner_makes_or_changes_one_or_raises_themselves() {
    let team_server = TeamServer::start("raise").await;
    let colleague_user_id = "0193b8a0-0000-7000-8000-000000000003";
    team_server
        .add_person(colleague_user_id, "mary@example.com", "member")
        .await;
    let owner_path = members_path(&team_server, &team_server.owner_user_id);
    let own_path = members_path(&team_server, MEMBER_USER_ID);
    let colleague_path = members_path(&team_server, colleague_user_id);
    let raise_to_owner = role_body("owner");
    let make_admin = role_body("admin");
    let make_member = role_body("member");

    let admins_requests = [
        (Method::PATCH, &colleague_path, Some(&raise_to_owner)),
        (Method::PATCH, &own_path, Some(&raise_to_owner)),
        (Method::PATCH, &owner_path, Some(&make_admin)),
        (Method::PATCH, &owner_path, Some(&make_member)),
        (Method::DELETE, &owner_path, None),
    ];
    let members_requests = [
        (Method::PATCH, &own_path, Some(&raise_to_owner)),
        (Method::PATCH, &own_path, Some(&make_admin)),
    ];
    for (role, requests) in [
        ("admin", admins_requests.as_slice()),
        ("member", members_requests.as_slice()),
    ] {
        team_server.set_role(MEMBER_USER_ID, role).await;
        let contents_before = team_server.server.database.contents().await;
        for (request_index, (method, path, body)) in requests.iter().enumerate() {
            let answer = team_server
                .member_sends(method.clone(), path, body.map(String::as_str))
                .await;
            let case = format!("{role}: request {request_index}, {method} {body:?}");
            assert_error(&answer, StatusCode::FORBIDDEN, "forbidden", &case);
        }
        assert!(
            team_server.server.database.contents().await == contents_before,
            "{role}"
        );
    }
}

#[tokio::test]
async fn an_unknown_role_and_somebody_who_is_not_in_the_team_change_nothing() {
    let team_server = TeamServer::start("unknown").await;
    let contents_before = team_server.server.database.contents().await;
    let owner_path = members_path(&team_server, &team_server.owner_user_id);
    for body in [role_body("Admin"), role_body(""), "{}".to_owned()] {
        let answer = team_server
            .owner_sends(Method::PATCH, &owner_path, Some(&body))
            .await;
        assert_error(
            &answer,
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_role",
            &body,
        );
    }
    // A user who has an account and an id nobody has answer alike.
    let mut refusals = Vec::new();
    for (user_id, case) in [(MEMBER_USER_ID, "with an account"), ("nobody", "unknown")] {
        let path = members_path(&team_server, user_id);
        let changed = team_server
            .owner_sends(Method::PATCH, &path, Some(&role_body("admin")))
            .await;
        let removed = team_server.owner_sends(Method::DELETE, &path, None).await;
        for answer in [changed, removed] {
            assert_error(&answer, StatusCode::NOT_FOUND, "not_found", case);
            refusals.push(answer);
        }
    }
    assert!(refusals.iter().all(|refusal| *refusal == refusals[0]));
    assert!(team_server.server.database.contents().await == contents_before);
}

// AC: TM-02.4
#[tokio::test]
async fn tm_02_4_the_last_owner_stays_until_there_is_another() {
    let team_server = TeamServer::start("last-owner").await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let own_path = members_path(&team_server, &team_server.owner_user_id);
    let leave_path = team_server.team_path("/members/me");
    let contents_before = team_server.server.database.contents().await;
    for (request_index, (method, path, body)) in [
        (Method::DELETE, &leave_path, None),
        (Method::DELETE, &own_path, None),
        (Method::PATCH, &own_path, Some(role_body("admin"))),
        (Method::PATCH, &own_path, Some(role_body("member"))),
    ]
    .into_iter()
    .enumerate()
    {
        let answer = team_server
            .owner_sends(method.clone(), path, body.as_deref())
            .await;
        let case = format!("request {request_index}, {method} {body:?}");
        assert_error(&answer, StatusCode::CONFLICT, "last_owner", &case);
    }
    assert!(team_server.server.database.contents().await == contents_before);

    team_server.set_role(MEMBER_USER_ID, "owner").await;
    let left = team_server
        .owner_sends(Method::DELETE, &leave_path, None)
        .await;
    assert_eq!(left.status, StatusCode::NO_CONTENT);
    assert_eq!(
        team_server.stored_roles().await,
        [[MEMBER_USER_ID.to_owned(), "owner".to_owned()]]
    );
}

/// Sends a request of each of the two owners while another transaction holds the team, so both
/// have started before either can go on, and answers both statuses, the lower one first.
async fn send_at_once(
    team_server: &TeamServer,
    method: Method,
    owners_path: &str,
    members_path: &str,
    body: Option<&str>,
) -> [StatusCode; 2] {
    let holding = team_server
        .server
        .database
        .execute_uncommitted(
            "UPDATE teams SET name = name WHERE id = ?",
            &[&team_server.team_id],
        )
        .await;
    let let_go_later = async {
        tokio::time::sleep(Duration::from_millis(300)).await;
        holding.commit().await;
    };
    let (owners_answer, members_answer, ()) = tokio::join!(
        team_server.owner_sends(method.clone(), owners_path, body),
        team_server.member_sends(method, members_path, body),
        let_go_later
    );
    let mut statuses = [owners_answer.status, members_answer.status];
    statuses.sort();
    statuses
}

// AC: TM-02.4
#[tokio::test]
async fn tm_02_4_of_two_owners_who_demote_each_other_at_once_one_is_left() {
    let team_server = TeamServer::start("race-demote").await;
    let owner_path = members_path(&team_server, &team_server.owner_user_id);
    let member_path = members_path(&team_server, MEMBER_USER_ID);
    for new_role in ["member", "admin", "member"] {
        team_server
            .set_role(&team_server.owner_user_id, "owner")
            .await;
        team_server.set_role(MEMBER_USER_ID, "owner").await;
        let statuses = send_at_once(
            &team_server,
            Method::PATCH,
            &member_path,
            &owner_path,
            Some(&role_body(new_role)),
        )
        .await;
        // Whoever came second is no owner any more.
        assert_eq!(statuses, [StatusCode::OK, StatusCode::FORBIDDEN]);
        assert_eq!(team_server.owner_count().await, 1, "{new_role}");
    }
}

// AC: TM-02.4
#[tokio::test]
async fn tm_02_4_of_two_owners_who_leave_or_remove_each_other_at_once_one_is_left() {
    let team_server = TeamServer::start("race-leave").await;
    let leave_path = team_server.team_path("/members/me");
    let owner_path = members_path(&team_server, &team_server.owner_user_id);
    let member_path = members_path(&team_server, MEMBER_USER_ID);
    for (owners_path, members_path, refusal) in [
        (&leave_path, &leave_path, StatusCode::CONFLICT),
        (&member_path, &owner_path, StatusCode::NOT_FOUND),
    ] {
        team_server
            .set_role(&team_server.owner_user_id, "owner")
            .await;
        team_server.set_role(MEMBER_USER_ID, "owner").await;
        let statuses = send_at_once(
            &team_server,
            Method::DELETE,
            owners_path,
            members_path,
            None,
        )
        .await;
        assert_eq!(statuses, [StatusCode::NO_CONTENT, refusal]);
        assert_eq!(team_server.stored_roles().await.len(), 1);
        assert_eq!(team_server.owner_count().await, 1);
    }
}

// AC: TM-02.5
#[tokio::test]
async fn tm_02_5_a_member_has_no_level_on_a_colleagues_diagram_except_through_a_grant() {
    let team_server = TeamServer::start("colleague").await;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    assert_eq!(team_server.member_level().await, None);
    team_server.grant_to_member(LIBRARY_ID, "edit").await;
    assert_eq!(team_server.member_level().await.as_deref(), Some("edit"));
}

/// The member with everything a membership can give in the team, and as much in another team: a
/// direct grant, a place in a user group, and invitations to the team and to a diagram. The
/// diagram they made is in the team.
async fn start_with_a_busy_member(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(test_name).await;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    team_server
        .change(
            "INSERT INTO teams (id, name) VALUES ('other', 'Other')",
            &[],
        )
        .await;
    team_server
        .change(
            "INSERT INTO team_members (team_id, user_id, role) VALUES ('other', ?, 'admin')",
            &[MEMBER_USER_ID],
        )
        .await;
    for (diagram_id, team_id) in [
        (MEMBERS_DIAGRAM_ID, team_server.team_id.as_str()),
        (OTHER_TEAMS_DIAGRAM_ID, "other"),
    ] {
        let created = team_server
            .member_sends(
                Method::POST,
                "/api/diagrams",
                Some(&library_with_id(diagram_id)),
            )
            .await;
        assert_eq!(created.status, StatusCode::CREATED);
        team_server
            .change(
                "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
                &[team_id, diagram_id],
            )
            .await;
        team_server.grant_to_member(diagram_id, "admin").await;
    }
    team_server.grant_to_member(LIBRARY_ID, "edit").await;

    for (group_id, team_id) in [
        ("editors", team_server.team_id.as_str()),
        ("other-editors", "other"),
    ] {
        team_server
            .change(
                "INSERT INTO user_groups (id, team_id, name, is_everyone) \
                 VALUES (?, ?, 'Editors', FALSE)",
                &[group_id, team_id],
            )
            .await;
        team_server
            .change(
                "INSERT INTO user_group_members (group_id, user_id) VALUES (?, ?)",
                &[group_id, MEMBER_USER_ID],
            )
            .await;
    }
    let owner_user_id = team_server.owner_user_id.as_str();
    for (invitation_id, invited_by, team_id) in [
        ("to-team", MEMBER_USER_ID, team_server.team_id.as_str()),
        ("to-other-team", MEMBER_USER_ID, "other"),
        ("of-the-owner", owner_user_id, team_server.team_id.as_str()),
    ] {
        team_server
            .change(
                "INSERT INTO invitations \
                 (id, token_hash, email, invited_by, expires_at, team_id, role) \
                 VALUES (?, ?, 'new@example.com', ?, '2026-12-20T09:30:00Z', ?, 'member')",
                &[invitation_id, invitation_id, invited_by, team_id],
            )
            .await;
    }
    // Those the member made, and those the owner made for the member's own email.
    for (invitation_id, email, invited_by, diagram_id) in [
        ("to-diagram", "new@example.com", MEMBER_USER_ID, LIBRARY_ID),
        (
            "to-other-diagram",
            "new@example.com",
            MEMBER_USER_ID,
            OTHER_TEAMS_DIAGRAM_ID,
        ),
        ("for-them", "Grace@Example.com", owner_user_id, LIBRARY_ID),
        (
            "for-them-elsewhere",
            MEMBER_EMAIL,
            owner_user_id,
            OTHER_TEAMS_DIAGRAM_ID,
        ),
        (
            "of-the-owner-to-diagram",
            "new@example.com",
            owner_user_id,
            LIBRARY_ID,
        ),
    ] {
        team_server
            .change(
                "INSERT INTO invitations \
                 (id, token_hash, email, invited_by, expires_at, diagram_id, level) \
                 VALUES (?, ?, ?, ?, '2026-12-20T09:30:00Z', ?, 'view')",
                &[invitation_id, invitation_id, email, invited_by, diagram_id],
            )
            .await;
    }
    team_server
}

async fn assert_the_membership_left_nothing(team_server: &TeamServer, case: &str) {
    for path in [
        team_server.team_path(""),
        team_server.team_path("/members"),
        diagram_path(),
        format!("/api/diagrams/{MEMBERS_DIAGRAM_ID}"),
    ] {
        let answer = team_server.member_sends(Method::GET, &path, None).await;
        assert_error(&answer, StatusCode::NOT_FOUND, "not_found", case);
    }
    let database = &team_server.server.database;
    let first_columns = async |sql: &'static str, values: &[&str]| -> Vec<String> {
        let rows = database.text_rows(sql, values).await;
        rows.into_iter().map(|row| row[0].clone()).collect()
    };
    assert_eq!(
        first_columns(
            "SELECT diagram_id FROM diagram_user_grants WHERE user_id = ?",
            &[MEMBER_USER_ID]
        )
        .await,
        [OTHER_TEAMS_DIAGRAM_ID],
        "{case}"
    );
    assert_eq!(
        first_columns(
            "SELECT group_id FROM user_group_members WHERE user_id = ?",
            &[MEMBER_USER_ID]
        )
        .await,
        ["other-editors"],
        "{case}"
    );
    // Sorted here: each database has its own order of texts.
    let mut kept_invitation_ids = first_columns("SELECT id FROM invitations", &[]).await;
    kept_invitation_ids.sort_unstable();
    assert_eq!(
        kept_invitation_ids,
        [
            "for-them-elsewhere",
            "of-the-owner",
            "of-the-owner-to-diagram",
            "to-other-diagram",
            "to-other-team"
        ],
        "{case}"
    );

    // The team still has the diagram they made.
    let kept_diagram = team_server
        .owner_sends(
            Method::GET,
            &format!("/api/diagrams/{MEMBERS_DIAGRAM_ID}"),
            None,
        )
        .await;
    assert_eq!(kept_diagram.status, StatusCode::OK, "{case}");
    assert_eq!(kept_diagram.json()["access"], "admin", "{case}");

    // Joining again brings no old grant back.
    team_server.set_role(MEMBER_USER_ID, "member").await;
    assert_eq!(team_server.member_level().await, None, "{case}");
    let own_diagram = team_server
        .member_sends(
            Method::GET,
            &format!("/api/diagrams/{MEMBERS_DIAGRAM_ID}"),
            None,
        )
        .await;
    assert_eq!(own_diagram.status, StatusCode::NOT_FOUND, "{case}");
}

// AC: TM-01.7
#[tokio::test]
async fn tm_01_7_a_removed_member_keeps_nothing_the_membership_gave() {
    let team_server = start_with_a_busy_member("removed").await;
    let removed = team_server
        .owner_sends(
            Method::DELETE,
            &members_path(&team_server, MEMBER_USER_ID),
            None,
        )
        .await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert_the_membership_left_nothing(&team_server, "removed").await;
}

// AC: TM-01.7
#[tokio::test]
async fn tm_01_7_a_member_who_leaves_keeps_nothing_the_membership_gave() {
    let team_server = start_with_a_busy_member("left").await;
    let left = team_server
        .member_sends(Method::DELETE, &team_server.team_path("/members/me"), None)
        .await;
    assert_eq!(left.status, StatusCode::NO_CONTENT);
    assert_the_membership_left_nothing(&team_server, "left").await;
}
