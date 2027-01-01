//! A team's user groups (TM-05.1 to TM-05.6) over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). Diagrams are made in the team through
//! the repository, until a request can.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::diagrams::repository::{
    CreateOutcome, DiagramListFields, NewDiagram,
};
use serde_json::{Value, json};

use common::fixed_now;
use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID};
use common::team_server::{MEMBER_USER_ID, TeamServer, grant_path};

/// A user id nobody has.
const MISSING_USER_ID: &str = "0193b8a0-0000-7000-8000-0000000000fd";

/// Somebody with an account who is not in the team.
const OUTSIDER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000005";

const FIRST_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000711";
const SECOND_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000712";

fn assert_error(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

fn group_path(team_server: &TeamServer, group_id: &str) -> String {
    team_server.team_path(&format!("/groups/{group_id}"))
}

fn group_member_path(team_server: &TeamServer, group_id: &str, user_id: &str) -> String {
    team_server.team_path(&format!("/groups/{group_id}/members/{user_id}"))
}

async fn start_with_member(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(&format!("groups-{test_name}")).await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
}

/// The groups as the member sees them.
async fn listed_groups(team_server: &TeamServer) -> Value {
    let answer = team_server
        .member_sends(Method::GET, &team_server.team_path("/groups"), None)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

async fn everyone_group_id(team_server: &TeamServer) -> String {
    team_server
        .server
        .database
        .text(
            "SELECT id FROM user_groups WHERE team_id = ? AND is_everyone",
            &[&team_server.team_id],
        )
        .await
}

async fn owner_changes_group(team_server: &TeamServer, group_id: &str, change: Value) -> Answer {
    team_server
        .owner_sends(
            Method::PATCH,
            &group_path(team_server, group_id),
            Some(&change.to_string()),
        )
        .await
}

/// Makes a diagram in the team as this person.
async fn create_in_team(
    team_server: &TeamServer,
    creator_user_id: &str,
    diagram_id: &str,
) -> Result<CreateOutcome, AppError> {
    let new_diagram = NewDiagram {
        id: diagram_id.to_owned(),
        creator_user_id: creator_user_id.to_owned(),
        team_id: Some(team_server.team_id.clone()),
        document: LIBRARY_DOCUMENT.replace(LIBRARY_ID, diagram_id),
        list_fields: DiagramListFields {
            name: "Library".to_owned(),
            description: String::new(),
            dialect: "postgresql".to_owned(),
            table_count: 7,
            is_locked: false,
        },
        created_at: fixed_now(),
    };
    let diagrams = &team_server.server.database.database.diagrams;
    diagrams.create(new_diagram).await
}

/// The grants of groups on a diagram, as names and levels by name.
async fn group_grants(team_server: &TeamServer, diagram_id: &str) -> Vec<Vec<String>> {
    team_server
        .server
        .database
        .text_rows(
            "SELECT user_groups.name, diagram_group_grants.level FROM diagram_group_grants \
             JOIN user_groups ON user_groups.id = diagram_group_grants.group_id \
             WHERE diagram_group_grants.diagram_id = ? ORDER BY user_groups.name",
            &[diagram_id],
        )
        .await
}

/// The level the member reads on this diagram, `None` when it is a missing one to them.
async fn member_level_on(team_server: &TeamServer, diagram_id: &str) -> Option<String> {
    let path = format!("/api/diagrams/{diagram_id}");
    let answer = team_server.member_sends(Method::GET, &path, None).await;
    if answer.status == StatusCode::NOT_FOUND {
        return None;
    }
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["access"].as_str().map(str::to_owned)
}

// AC: TM-05.1
#[tokio::test]
async fn tm_05_1_everyone_gives_edit_and_always_holds_exactly_the_teams_members() {
    let team_server = TeamServer::start("groups-everyone").await;
    let everyone_id = everyone_group_id(&team_server).await;
    let everyone_with = |member_user_ids: &[&str]| {
        json!([{
            "id": everyone_id,
            "name": "Everyone",
            "default_level": "edit",
            "is_everyone": true,
            "member_user_ids": member_user_ids,
            "diagram_count": 0,
        }])
    };
    let owners_list = async || {
        team_server
            .owner_sends(Method::GET, &team_server.team_path("/groups"), None)
            .await
            .json()
    };
    let owner_user_id = team_server.owner_user_id.as_str();
    assert_eq!(owners_list().await, everyone_with(&[owner_user_id]));

    team_server.set_role(MEMBER_USER_ID, "member").await;
    let mut both_user_ids = [owner_user_id, MEMBER_USER_ID];
    both_user_ids.sort_unstable();
    assert_eq!(owners_list().await, everyone_with(&both_user_ids));

    let removed = team_server
        .owner_sends(
            Method::DELETE,
            &team_server.team_path(&format!("/members/{MEMBER_USER_ID}")),
            None,
        )
        .await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert_eq!(owners_list().await, everyone_with(&[owner_user_id]));
}

// AC: TM-05.1
#[tokio::test]
async fn tm_05_1_only_the_default_level_of_everyone_can_be_changed() {
    let team_server = start_with_member("built-in").await;
    let everyone_id = everyone_group_id(&team_server).await;
    let everyone_path = group_path(&team_server, &everyone_id);
    let member_path = group_member_path(&team_server, &everyone_id, MEMBER_USER_ID);
    let renaming = json!({ "name": "All", "default_level": "view" }).to_string();
    let contents_before = team_server.server.database.contents().await;
    for (request_index, (method, path, body)) in [
        (Method::PATCH, &everyone_path, Some(renaming.as_str())),
        (Method::DELETE, &everyone_path, None),
        (Method::PUT, &member_path, None),
        (Method::DELETE, &member_path, None),
    ]
    .into_iter()
    .enumerate()
    {
        let case = format!("request {request_index}, {method}");
        let answer = team_server.owner_sends(method, path, body).await;
        assert_error(&answer, StatusCode::CONFLICT, "built_in_group", &case);
    }
    assert!(team_server.server.database.contents().await == contents_before);

    for default_level in [json!(null), json!("comment")] {
        let changed = owner_changes_group(
            &team_server,
            &everyone_id,
            json!({ "default_level": default_level }),
        )
        .await;
        assert_eq!(changed.status, StatusCode::OK);
        assert_eq!(
            changed.json(),
            json!({
                "id": everyone_id,
                "name": "Everyone",
                "default_level": default_level,
                "is_everyone": true,
            })
        );
        assert_eq!(
            listed_groups(&team_server).await[0]["default_level"],
            default_level
        );
    }
}

// AC: TM-05.2
#[tokio::test]
async fn tm_05_2_owners_and_admins_run_the_groups_and_every_member_sees_them() {
    let team_server = start_with_member("run").await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let groups_path = team_server.team_path("/groups");
    let created = team_server
        .member_sends(
            Method::POST,
            &groups_path,
            Some(&json!({ "name": "  Writers  " }).to_string()),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let group = created.json();
    let group_id = group["id"].as_str().expect("a group has an id").to_owned();
    assert_eq!(
        group,
        json!({
            "id": group_id,
            "name": "Writers",
            "default_level": null,
            "is_everyone": false,
        })
    );
    team_server.create_group("Authors", Some("view")).await;

    // One field at a time leaves the other as it is.
    for (change, name, default_level) in [
        (json!({ "name": "Editors" }), "Editors", json!(null)),
        (
            json!({ "default_level": "comment" }),
            "Editors",
            json!("comment"),
        ),
        (json!({ "name": "editors" }), "editors", json!("comment")),
        (json!({ "default_level": null }), "editors", json!(null)),
        (json!({}), "editors", json!(null)),
    ] {
        let changed = team_server
            .member_sends(
                Method::PATCH,
                &group_path(&team_server, &group_id),
                Some(&change.to_string()),
            )
            .await;
        assert_eq!(changed.status, StatusCode::OK, "{change}");
        assert_eq!(changed.json()["name"], name, "{change}");
        assert_eq!(changed.json()["default_level"], default_level, "{change}");
    }

    let member_path = group_member_path(&team_server, &group_id, MEMBER_USER_ID);
    let names_and_editors = async || {
        let groups = listed_groups(&team_server).await;
        let groups = groups.as_array().expect("a list").clone();
        let names: Vec<Value> = groups.iter().map(|group| group["name"].clone()).collect();
        (names, groups[2]["member_user_ids"].clone())
    };
    for _ in 0..2 {
        let joined = team_server
            .member_sends(Method::PUT, &member_path, None)
            .await;
        assert_eq!(joined.status, StatusCode::NO_CONTENT);
        assert_eq!(
            names_and_editors().await,
            (
                vec![json!("Everyone"), json!("Authors"), json!("editors")],
                json!([MEMBER_USER_ID])
            )
        );
    }
    for _ in 0..2 {
        let left = team_server
            .member_sends(Method::DELETE, &member_path, None)
            .await;
        assert_eq!(left.status, StatusCode::NO_CONTENT);
        assert_eq!(names_and_editors().await.1, json!([]));
    }
    let deleted = team_server
        .member_sends(Method::DELETE, &group_path(&team_server, &group_id), None)
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let groups = listed_groups(&team_server).await;
    assert_eq!(groups.as_array().map(Vec::len), Some(2));
}

// AC: TM-05.2
#[tokio::test]
async fn tm_05_2_a_name_has_1_to_100_characters_and_is_the_teams_only_one_in_any_case() {
    let team_server = start_with_member("names").await;
    let group_id = team_server.create_group("Ärzte", None).await;
    let other_group_id = team_server.create_group("Editors", None).await;
    let groups_path = team_server.team_path("/groups");
    let other_path = group_path(&team_server, &other_group_id);
    let requests = [(Method::POST, &groups_path), (Method::PATCH, &other_path)];
    let contents_before = team_server.server.database.contents().await;
    for (method, path) in &requests {
        for name in ["Ärzte", "ärzte", " ÄRZTE ", "everyone"] {
            let answer = team_server
                .owner_sends(
                    method.clone(),
                    path,
                    Some(&json!({ "name": name }).to_string()),
                )
                .await;
            let case = format!("{method} {name}");
            assert_error(&answer, StatusCode::CONFLICT, "group_name_taken", &case);
        }
        for (name, code) in [
            ("  ".to_owned(), "name_required"),
            ("ä".repeat(101), "name_too_long"),
        ] {
            let answer = team_server
                .owner_sends(
                    method.clone(),
                    path,
                    Some(&json!({ "name": name }).to_string()),
                )
                .await;
            assert_error(
                &answer,
                StatusCode::UNPROCESSABLE_ENTITY,
                "invalid_fields",
                code,
            );
            assert_eq!(answer.json()["error"]["fields"]["name"]["code"], code);
        }
        for default_level in [json!("none"), json!(1)] {
            let body = json!({ "name": "Readers", "default_level": default_level }).to_string();
            let answer = team_server
                .owner_sends(method.clone(), path, Some(&body))
                .await;
            assert_error(
                &answer,
                StatusCode::UNPROCESSABLE_ENTITY,
                "invalid_level",
                &body,
            );
        }
    }
    assert!(team_server.server.database.contents().await == contents_before);

    let renamed = owner_changes_group(&team_server, &group_id, json!({ "name": "ÄRZTE" })).await;
    assert_eq!(renamed.status, StatusCode::OK);
    assert_eq!(renamed.json()["name"], "ÄRZTE");
    // Another team may use the name.
    let other_team = team_server
        .owner_sends(Method::POST, "/api/teams", Some("{\"name\":\"Other\"}"))
        .await
        .json();
    let other_team_id = other_team["id"].as_str().expect("a team has an id");
    let created = team_server
        .owner_sends(
            Method::POST,
            &format!("/api/teams/{other_team_id}/groups"),
            Some("{\"name\":\"Editors\"}"),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
}

#[tokio::test]
async fn a_group_of_another_team_is_missing_as_an_unknown_one() {
    let team_server = start_with_member("other-team").await;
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
    let contents_before = team_server.server.database.contents().await;
    let mut refusals = Vec::new();
    for group_id in ["other-editors", "no-group"] {
        refusals.push(owner_changes_group(&team_server, group_id, json!({ "name": "Mine" })).await);
        let path = group_path(&team_server, group_id);
        refusals.push(team_server.owner_sends(Method::DELETE, &path, None).await);
        let member_path = group_member_path(&team_server, group_id, MEMBER_USER_ID);
        for method in [Method::PUT, Method::DELETE] {
            refusals.push(team_server.owner_sends(method, &member_path, None).await);
        }
    }
    for refusal in &refusals {
        assert_error(
            refusal,
            StatusCode::NOT_FOUND,
            "not_found",
            "another team's",
        );
        assert_eq!(refusal, &refusals[0]);
    }
    assert!(team_server.server.database.contents().await == contents_before);
}

// AC: TM-05.3
#[tokio::test]
async fn tm_05_3_nobody_outside_the_team_gets_into_a_group_not_even_a_guest() {
    let team_server = start_with_member("outsiders").await;
    let group_id = team_server.create_group("Editors", None).await;
    team_server.move_library_into_team().await;
    team_server.grant_to_member(LIBRARY_ID, "view").await;
    // The member becomes a guest: a grant on one diagram, and no place in the team.
    team_server
        .change(
            "DELETE FROM team_members WHERE user_id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    team_server
        .add_person(OUTSIDER_USER_ID, "mary@example.com", "member")
        .await;
    team_server
        .change(
            "DELETE FROM team_members WHERE user_id = ?",
            &[OUTSIDER_USER_ID],
        )
        .await;
    let contents_before = team_server.server.database.contents().await;
    let mut refusals = Vec::new();
    for (user_id, case) in [
        (MEMBER_USER_ID, "a guest"),
        (OUTSIDER_USER_ID, "an outsider"),
        (MISSING_USER_ID, "an unknown user"),
    ] {
        let answer = team_server
            .owner_sends(
                Method::PUT,
                &group_member_path(&team_server, &group_id, user_id),
                None,
            )
            .await;
        assert_error(
            &answer,
            StatusCode::UNPROCESSABLE_ENTITY,
            "not_in_team",
            case,
        );
        refusals.push(answer);
    }
    assert!(refusals.iter().all(|refusal| *refusal == refusals[0]));
    assert!(team_server.server.database.contents().await == contents_before);
}

// AC: TM-05.4
#[tokio::test]
async fn tm_05_4_a_new_diagram_gets_the_defaults_and_a_later_change_touches_no_old_one() {
    let team_server = start_with_member("defaults").await;
    let everyone_id = everyone_group_id(&team_server).await;
    let readers_id = team_server.create_group("Readers", None).await;
    team_server.create_group("Reviewers", Some("comment")).await;
    let owner_user_id = team_server.owner_user_id.clone();
    create_in_team(&team_server, &owner_user_id, FIRST_DIAGRAM_ID)
        .await
        .expect("an owner makes a diagram in the team");
    let first_grants = [["Everyone", "edit"], ["Reviewers", "comment"]];
    assert_eq!(
        group_grants(&team_server, FIRST_DIAGRAM_ID).await,
        first_grants
    );
    assert_eq!(
        member_level_on(&team_server, FIRST_DIAGRAM_ID)
            .await
            .as_deref(),
        Some("edit")
    );

    for (group_id, default_level) in [(&everyone_id, json!(null)), (&readers_id, json!("admin"))] {
        let changed = owner_changes_group(
            &team_server,
            group_id,
            json!({ "default_level": default_level }),
        )
        .await;
        assert_eq!(changed.status, StatusCode::OK);
    }
    assert_eq!(
        group_grants(&team_server, FIRST_DIAGRAM_ID).await,
        first_grants
    );

    create_in_team(&team_server, &owner_user_id, SECOND_DIAGRAM_ID)
        .await
        .expect("an owner makes a diagram in the team");
    assert_eq!(
        group_grants(&team_server, SECOND_DIAGRAM_ID).await,
        [["Readers", "admin"], ["Reviewers", "comment"]]
    );
    assert_eq!(member_level_on(&team_server, SECOND_DIAGRAM_ID).await, None);
}

// AC: TM-02.5
#[tokio::test]
async fn tm_02_5_the_creator_of_a_teams_diagram_gets_admin_and_an_outsider_makes_none() {
    let team_server = start_with_member("creator").await;
    let everyone_id = everyone_group_id(&team_server).await;
    owner_changes_group(&team_server, &everyone_id, json!({ "default_level": null })).await;
    create_in_team(&team_server, MEMBER_USER_ID, FIRST_DIAGRAM_ID)
        .await
        .expect("a member makes a diagram in the team");
    let grants = team_server
        .server
        .database
        .text_rows(
            "SELECT diagram_id, user_id, level FROM diagram_user_grants",
            &[],
        )
        .await;
    assert_eq!(grants, [[FIRST_DIAGRAM_ID, MEMBER_USER_ID, "admin"]]);
    assert_eq!(
        member_level_on(&team_server, FIRST_DIAGRAM_ID)
            .await
            .as_deref(),
        Some("admin")
    );

    // A taken id changes no grant, and somebody outside the team finds no team.
    let contents_before = team_server.server.database.contents().await;
    let owner_user_id = team_server.owner_user_id.clone();
    let taken = create_in_team(&team_server, &owner_user_id, FIRST_DIAGRAM_ID).await;
    assert!(matches!(taken, Ok(CreateOutcome::AlreadyExists)));
    let refused = create_in_team(&team_server, MISSING_USER_ID, SECOND_DIAGRAM_ID).await;
    assert!(matches!(refused, Err(AppError::NotFound { .. })));
    assert!(team_server.server.database.contents().await == contents_before);
}

// AC: TM-05.5
#[tokio::test]
async fn tm_05_5_a_place_in_a_group_counts_from_the_next_request_and_ends_with_the_group() {
    let team_server = start_with_member("levels").await;
    team_server.move_library_into_team().await;
    let editors_id = team_server.create_group("Editors", None).await;
    let reviewers_id = team_server.create_group("Reviewers", None).await;
    for (group_id, level) in [(&editors_id, "edit"), (&reviewers_id, "comment")] {
        let granted = team_server
            .owner_grants(&format!("groups/{group_id}"), level)
            .await;
        assert_eq!(granted.status, StatusCode::OK);
    }
    assert_eq!(team_server.member_level().await, None);
    team_server.join_group(&reviewers_id, MEMBER_USER_ID).await;
    assert_eq!(team_server.member_level().await.as_deref(), Some("comment"));
    team_server.join_group(&editors_id, MEMBER_USER_ID).await;
    assert_eq!(team_server.member_level().await.as_deref(), Some("edit"));
    let left = team_server
        .owner_sends(
            Method::DELETE,
            &group_member_path(&team_server, &editors_id, MEMBER_USER_ID),
            None,
        )
        .await;
    assert_eq!(left.status, StatusCode::NO_CONTENT);
    assert_eq!(team_server.member_level().await.as_deref(), Some("comment"));

    // Deleting a group takes its grants along, and what other sources give stays.
    team_server.join_group(&editors_id, MEMBER_USER_ID).await;
    let deleted = team_server
        .owner_sends(Method::DELETE, &group_path(&team_server, &editors_id), None)
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(team_server.member_level().await.as_deref(), Some("comment"));
    assert_eq!(
        group_grants(&team_server, LIBRARY_ID).await,
        [["Reviewers", "comment"]]
    );
    assert_eq!(
        team_server
            .server
            .database
            .count(
                "SELECT COUNT(*) FROM user_group_members WHERE group_id = ?",
                &[&editors_id]
            )
            .await,
        0
    );
    let regranted = team_server
        .owner_sends(
            Method::PUT,
            &grant_path(&format!("groups/{editors_id}")),
            Some("{\"level\":\"edit\"}"),
        )
        .await;
    assert_error(
        &regranted,
        StatusCode::UNPROCESSABLE_ENTITY,
        "not_in_team",
        "a deleted group",
    );
}

// AC: TM-05.6
#[tokio::test]
async fn tm_05_6_owners_and_admins_see_how_many_diagrams_a_group_has_access_to() {
    let team_server = start_with_member("diagram-count").await;
    let editors_id = team_server.create_group("Editors", None).await;
    team_server.create_group("Reviewers", None).await;
    for diagram_id in [FIRST_DIAGRAM_ID, SECOND_DIAGRAM_ID] {
        create_in_team(&team_server, &team_server.owner_user_id, diagram_id)
            .await
            .expect("the owner makes a diagram in the team");
    }
    let granted = team_server
        .owner_sends(
            Method::PUT,
            &format!("/api/diagrams/{FIRST_DIAGRAM_ID}/access/groups/{editors_id}"),
            Some("{\"level\":\"view\"}"),
        )
        .await;
    assert_eq!(granted.status, StatusCode::OK);

    let names_and_counts = async || {
        let groups = listed_groups(&team_server).await;
        let groups = groups.as_array().expect("a list").clone();
        groups
            .iter()
            .map(|group| (group["name"].clone(), group.get("diagram_count").cloned()))
            .collect::<Vec<_>>()
    };
    let counted = |everyone: i64, editors: i64| {
        vec![
            (json!("Everyone"), Some(json!(everyone))),
            (json!("Editors"), Some(json!(editors))),
            (json!("Reviewers"), Some(json!(0))),
        ]
    };
    for role in ["admin", "owner"] {
        team_server.set_role(MEMBER_USER_ID, role).await;
        // Everyone has edit on each new diagram by default.
        assert_eq!(names_and_counts().await, counted(2, 1), "{role}");
    }
    let deleted = team_server
        .owner_sends(
            Method::DELETE,
            &format!("/api/diagrams/{FIRST_DIAGRAM_ID}"),
            None,
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_eq!(names_and_counts().await, counted(1, 0));

    // A plain member may not be able to open them all, so the list does not tell them.
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let shown_counts: Vec<_> = names_and_counts()
        .await
        .into_iter()
        .map(|(_, diagram_count)| diagram_count)
        .collect();
    assert_eq!(shown_counts, [None, None, None]);
}

// AC: TM-01.7
#[tokio::test]
async fn tm_01_7_a_place_in_a_group_at_the_moment_of_a_removal_leaves_nothing_behind() {
    let team_server = start_with_member("race-removal").await;
    let group_id = team_server.create_group("Editors", None).await;
    let path = group_member_path(&team_server, &group_id, MEMBER_USER_ID);
    for is_removal_first in [true, false, true, false] {
        team_server.set_role(MEMBER_USER_ID, "member").await;
        let [removed, joined] = team_server
            .remove_member_during(is_removal_first, &path, None)
            .await;
        assert_eq!(removed, StatusCode::NO_CONTENT);
        assert!(
            [StatusCode::NO_CONTENT, StatusCode::UNPROCESSABLE_ENTITY].contains(&joined),
            "{joined}"
        );
        assert_eq!(
            team_server
                .server
                .database
                .count("SELECT COUNT(*) FROM user_group_members", &[])
                .await,
            0,
            "removal first: {is_removal_first}, joining answered {joined}"
        );
    }
}
