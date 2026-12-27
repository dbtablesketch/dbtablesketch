//! Folders over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): making, renaming, deleting and listing them, and
//! putting a diagram into one (DM-02.1 to DM-02.3, DM-02.5).

mod common;

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use common::sharing_server::{Answer, LIBRARY_DOCUMENT, LIBRARY_ID};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TeamServer};

const OWN_FOLDERS: &str = "/api/folders";

/// A folder id nobody has.
const MISSING_FOLDER_ID: &str = "0193b8a0-0000-7000-8000-0000000000fb";

fn assert_error(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

fn name_body(name: &str) -> String {
    json!({ "name": name }).to_string()
}

fn folder_body(folder_id: Option<&str>) -> String {
    json!({ "folder_id": folder_id }).to_string()
}

fn diagram_folder_path(diagram_id: &str) -> String {
    format!("/api/diagrams/{diagram_id}/folder")
}

/// A diagram id that ends in `number`.
fn diagram_id(number: usize) -> String {
    format!("0193b8a0-0000-7000-8000-0000000008{number:02}")
}

/// Makes a folder as the owner and answers its id.
async fn owner_creates(team_server: &TeamServer, folders_path: &str, name: &str) -> String {
    let created = team_server
        .owner_sends(Method::POST, folders_path, Some(&name_body(name)))
        .await;
    assert_eq!(created.status, StatusCode::CREATED, "{name}");
    created.json()["id"]
        .as_str()
        .expect("a folder has an id")
        .to_owned()
}

/// Makes diagrams with the names `Diagram 1`, `Diagram 2` and so on in the team as the owner.
async fn create_team_diagrams(team_server: &TeamServer, diagram_count: usize) {
    for number in 1..=diagram_count {
        let document = LIBRARY_DOCUMENT.replacen(LIBRARY_ID, &diagram_id(number), 1);
        let path = format!("/api/diagrams?team_id={}", team_server.team_id);
        let created = team_server
            .owner_sends(Method::POST, &path, Some(&document))
            .await;
        assert_eq!(created.status, StatusCode::CREATED, "diagram {number}");
        team_server
            .change(
                "UPDATE diagrams SET name = ? WHERE id = ?",
                &[&format!("Diagram {number}"), &diagram_id(number)],
            )
            .await;
    }
}

/// The folder, revision and `updated_at` a diagram is stored with, an empty text for no folder.
async fn stored_place(team_server: &TeamServer, diagram_id: &str) -> Vec<String> {
    team_server
        .server
        .database
        .text_rows(
            "SELECT COALESCE(folder_id, ''), CAST(revision AS TEXT), updated_at \
             FROM diagrams WHERE id = ?",
            &[diagram_id],
        )
        .await
        .remove(0)
}

/// The names of a list of folders, in its order.
fn listed_names(folders: &Value) -> Vec<&str> {
    folders
        .as_array()
        .expect("the list is an array")
        .iter()
        .map(|folder| folder["name"].as_str().expect("a folder has a name"))
        .collect()
}

// AC: DM-02.1
#[tokio::test]
async fn dm_02_1_a_name_is_free_once_in_each_place_without_regard_to_case() {
    let team_server = TeamServer::start("folder-names").await;
    let team_folders = team_server.team_path("/folders");
    for folders_path in [OWN_FOLDERS, &team_folders] {
        let created = team_server
            .owner_sends(
                Method::POST,
                folders_path,
                Some(&name_body("  Übersicht  ")),
            )
            .await;
        assert_eq!(created.status, StatusCode::CREATED, "{folders_path}");
        let folder = created.json();
        assert_eq!(
            folder,
            json!({ "id": folder["id"], "name": "Übersicht" }),
            "{folders_path}"
        );
        let archive_id = owner_creates(&team_server, folders_path, "archive").await;

        let contents_before = team_server.server.database.contents().await;
        let archive_path = format!("{folders_path}/{archive_id}");
        for (method, path) in [
            (Method::POST, folders_path),
            (Method::PATCH, archive_path.as_str()),
        ] {
            let case = format!("{method} {path}");
            for (body, status, code) in [
                (
                    name_body("ÜBERSICHT"),
                    StatusCode::CONFLICT,
                    "folder_name_taken",
                ),
                (
                    name_body("   "),
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "invalid_fields",
                ),
                (
                    name_body(&"é".repeat(101)),
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "invalid_fields",
                ),
                (
                    "{}".to_owned(),
                    StatusCode::UNPROCESSABLE_ENTITY,
                    "invalid_fields",
                ),
                ("[".to_owned(), StatusCode::BAD_REQUEST, "invalid_json"),
            ] {
                let refused = team_server
                    .owner_sends(method.clone(), path, Some(&body))
                    .await;
                assert_error(&refused, status, code, &case);
            }
        }
        assert!(team_server.server.database.contents().await == contents_before);

        // A folder may write its own name differently, and the longest name fits.
        for name in ["Archive", &"é".repeat(100)] {
            let renamed = team_server
                .owner_sends(Method::PATCH, &archive_path, Some(&name_body(name)))
                .await;
            assert_eq!(renamed.status, StatusCode::OK);
            assert_eq!(renamed.json(), json!({ "id": archive_id, "name": name }));
        }
    }
}

// AC: DM-02.1
#[tokio::test]
async fn dm_02_1_of_two_folders_made_at_the_same_moment_with_one_name_one_is_refused() {
    let team_server = TeamServer::start("folder-race").await;
    let team_folders = team_server.team_path("/folders");
    for folders_path in [OWN_FOLDERS, &team_folders] {
        for round in 0..5 {
            let (first_body, second_body) = (
                name_body(&format!("Round {round}")),
                name_body(&format!("ROUND {round}")),
            );
            let (first, second) = tokio::join!(
                team_server.owner_sends(Method::POST, folders_path, Some(&first_body)),
                team_server.owner_sends(Method::POST, folders_path, Some(&second_body)),
            );
            let mut statuses = [first.status, second.status];
            statuses.sort();
            assert_eq!(
                statuses,
                [StatusCode::CREATED, StatusCode::CONFLICT],
                "{folders_path}, round {round}"
            );
        }
    }
}

// AC: DM-02.2
#[tokio::test]
async fn dm_02_2_a_plain_member_runs_the_folders_of_the_team() {
    let team_server = TeamServer::start("folder-member").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let folders_path = team_server.team_path("/folders");
    let owners_folder_id = owner_creates(&team_server, &folders_path, "zebra").await;
    let created = team_server
        .member_sends(Method::POST, &folders_path, Some(&name_body("Mine")))
        .await;
    assert_eq!(created.status, StatusCode::CREATED);

    let owners_folder_path = format!("{folders_path}/{owners_folder_id}");
    let renamed = team_server
        .member_sends(
            Method::PATCH,
            &owners_folder_path,
            Some(&name_body("apples")),
        )
        .await;
    assert_eq!(renamed.status, StatusCode::OK);
    let listed = team_server
        .member_sends(Method::GET, &folders_path, None)
        .await;
    assert_eq!(listed_names(&listed.json()), ["apples", "Mine"]);

    let deleted = team_server
        .member_sends(Method::DELETE, &owners_folder_path, None)
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let listed = team_server
        .owner_sends(Method::GET, &folders_path, None)
        .await;
    assert_eq!(listed_names(&listed.json()), ["Mine"]);
}

// AC: DM-02.2
#[tokio::test]
async fn dm_02_2_to_an_outsider_and_a_guest_the_folders_of_a_team_are_missing() {
    let team_server = TeamServer::start("folder-outsider").await;
    team_server.move_library_into_team().await;
    let folder_id = owner_creates(&team_server, &team_server.team_path("/folders"), "Plans").await;
    for case in ["an outsider", "a guest"] {
        if case == "a guest" {
            team_server.grant_to_member(LIBRARY_ID, "comment").await;
        }
        let contents_before = team_server.server.database.contents().await;
        for (method, rest, body) in [
            (Method::GET, String::new(), None),
            (Method::POST, String::new(), Some(name_body("Plans"))),
            (
                Method::PATCH,
                format!("/{folder_id}"),
                Some(name_body("Mine")),
            ),
            (Method::DELETE, format!("/{folder_id}"), None),
        ] {
            let request_case = format!("{method} by {case}");
            let send = async |team_id: &str| {
                let path = format!("/api/teams/{team_id}/folders{rest}");
                team_server
                    .member_sends(method.clone(), &path, body.as_deref())
                    .await
            };
            let refused = send(&team_server.team_id).await;
            assert_error(&refused, StatusCode::NOT_FOUND, "not_found", &request_case);
            assert!(refused == send(MISSING_TEAM_ID).await, "{request_case}");
        }
        assert!(
            team_server.server.database.contents().await == contents_before,
            "{case} changed a table"
        );
    }
}

// AC: DM-02.2
#[tokio::test]
async fn dm_02_2_a_folder_is_found_only_in_its_own_place() {
    let team_server = TeamServer::start("folder-places").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let team_folders = team_server.team_path("/folders");
    let own_folder_id = owner_creates(&team_server, OWN_FOLDERS, "Private plans").await;
    let team_folder_id = owner_creates(&team_server, &team_folders, "Team plans").await;
    let contents_before = team_server.server.database.contents().await;
    for (case, token, folders_path, folder_id) in [
        (
            "another person",
            &team_server.server.member_token,
            OWN_FOLDERS,
            &own_folder_id,
        ),
        (
            "their own folder in the team",
            &team_server.server.owner_token,
            &team_folders,
            &own_folder_id,
        ),
        (
            "the team's folder as their own",
            &team_server.server.owner_token,
            OWN_FOLDERS,
            &team_folder_id,
        ),
    ] {
        for (method, body) in [
            (Method::PATCH, Some(name_body("Changed"))),
            (Method::DELETE, None),
        ] {
            let send = async |folder_id: &str| {
                let path = format!("{folders_path}/{folder_id}");
                team_server
                    .server
                    .send(method.clone(), &path, body.as_deref(), Some(token))
                    .await
            };
            let refused = send(folder_id).await;
            assert_error(&refused, StatusCode::NOT_FOUND, "not_found", case);
            assert!(refused == send(MISSING_FOLDER_ID).await, "{case}");
        }
    }
    assert!(team_server.server.database.contents().await == contents_before);

    let members_own = team_server
        .member_sends(Method::GET, OWN_FOLDERS, None)
        .await;
    assert_eq!(members_own.status, StatusCode::OK);
    assert_eq!(members_own.json(), json!([]));
    let owners_own = team_server
        .owner_sends(Method::GET, OWN_FOLDERS, None)
        .await;
    assert_eq!(
        owners_own.json(),
        json!([{
            "id": own_folder_id,
            "name": "Private plans",
            "diagram_count": 0,
            "has_other_diagrams": false,
        }])
    );
}

// AC: DM-02.3
#[tokio::test]
async fn dm_02_3_putting_a_diagram_into_a_folder_needs_edit_and_is_no_save() {
    let team_server = TeamServer::start("folder-levels").await;
    team_server.move_library_into_team().await;
    let folder_id = owner_creates(&team_server, &team_server.team_path("/folders"), "Plans").await;
    let path = diagram_folder_path(LIBRARY_ID);
    let body = folder_body(Some(&folder_id));
    let place_before = stored_place(&team_server, LIBRARY_ID).await;
    let contents_before = team_server.server.database.contents().await;

    let refused = team_server
        .member_sends(Method::PUT, &path, Some(&body))
        .await;
    assert_error(&refused, StatusCode::NOT_FOUND, "not_found", "no level");
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let refused = team_server
        .member_sends(Method::PUT, &path, Some(&body))
        .await;
    assert_error(&refused, StatusCode::NOT_FOUND, "not_found", "a member");
    let contents_after = team_server.server.database.contents().await;
    assert!(contents_after["diagrams"] == contents_before["diagrams"]);

    for level in ["view", "comment", "edit", "admin"] {
        team_server
            .change(
                "DELETE FROM diagram_user_grants WHERE user_id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
        team_server.grant_to_member(LIBRARY_ID, level).await;
        let contents_before = team_server.server.database.contents().await;
        let answer = team_server
            .member_sends(Method::PUT, &path, Some(&body))
            .await;
        if ["view", "comment"].contains(&level) {
            assert_error(&answer, StatusCode::FORBIDDEN, "forbidden", level);
            assert!(
                team_server.server.database.contents().await == contents_before,
                "{level} changed a table"
            );
            continue;
        }
        assert_eq!(answer.status, StatusCode::NO_CONTENT, "{level}");
        assert_eq!(
            stored_place(&team_server, LIBRARY_ID).await,
            [folder_id.as_str(), &place_before[1], &place_before[2]],
            "{level}"
        );
        let taken_out = team_server
            .member_sends(Method::PUT, &path, Some(&folder_body(None)))
            .await;
        assert_eq!(taken_out.status, StatusCode::NO_CONTENT, "{level}");
        assert_eq!(
            stored_place(&team_server, LIBRARY_ID).await,
            place_before,
            "{level}"
        );
    }
}

// AC: DM-02.3
#[tokio::test]
async fn dm_02_3_a_folder_of_another_place_is_refused_as_one_that_does_not_exist() {
    let team_server = TeamServer::start("folder-elsewhere").await;
    let team_folders = team_server.team_path("/folders");
    let own_folder_id = owner_creates(&team_server, OWN_FOLDERS, "Own").await;
    let team_folder_id = owner_creates(&team_server, &team_folders, "Team").await;
    team_server
        .change(
            "INSERT INTO folders (id, owner_user_id, name) VALUES ('members-folder', ?, 'Hers')",
            &[MEMBER_USER_ID],
        )
        .await;
    let path = diagram_folder_path(LIBRARY_ID);
    for (case, fitting_folder_id, other_folder_id) in [
        ("a personal diagram", &own_folder_id, &team_folder_id),
        ("a team's diagram", &team_folder_id, &own_folder_id),
    ] {
        if case == "a team's diagram" {
            team_server
                .change("UPDATE diagrams SET folder_id = NULL", &[])
                .await;
            team_server.move_library_into_team().await;
        }
        let put = async |folder_id: &str| {
            team_server
                .owner_sends(Method::PUT, &path, Some(&folder_body(Some(folder_id))))
                .await
        };
        assert_eq!(put(fitting_folder_id).await.status, StatusCode::NO_CONTENT);
        let contents_before = team_server.server.database.contents().await;
        let missing = put(MISSING_FOLDER_ID).await;
        assert_error(
            &missing,
            StatusCode::UNPROCESSABLE_ENTITY,
            "folder_not_found",
            case,
        );
        for folder_id in [other_folder_id, "members-folder"] {
            assert!(put(folder_id).await == missing, "{case}");
        }
        // A request that forgot the field takes the diagram out of nothing.
        let without_folder = team_server
            .owner_sends(Method::PUT, &path, Some("{}"))
            .await;
        assert_error(
            &without_folder,
            StatusCode::BAD_REQUEST,
            "invalid_json",
            case,
        );
        assert!(
            team_server.server.database.contents().await == contents_before,
            "{case}: a refusal changed a table"
        );
    }
}

// AC: DM-02.3
#[tokio::test]
async fn dm_02_3_the_lists_name_each_diagrams_folder_but_not_to_a_guest() {
    let team_server = TeamServer::start("folder-lists").await;
    create_team_diagrams(&team_server, 2).await;
    let own_folder_id = owner_creates(&team_server, OWN_FOLDERS, "Own").await;
    let team_folder_id =
        owner_creates(&team_server, &team_server.team_path("/folders"), "Team").await;
    for (diagram_id, folder_id) in [
        (LIBRARY_ID.to_owned(), &own_folder_id),
        (diagram_id(1), &team_folder_id),
    ] {
        let answer = team_server
            .owner_sends(
                Method::PUT,
                &diagram_folder_path(&diagram_id),
                Some(&folder_body(Some(folder_id))),
            )
            .await;
        assert_eq!(answer.status, StatusCode::NO_CONTENT);
    }
    let own_list = team_server
        .owner_sends(Method::GET, "/api/diagrams", None)
        .await
        .json();
    assert_eq!(own_list[0]["folder_id"], own_folder_id.as_str());
    let team_list = team_server
        .owner_sends(
            Method::GET,
            &format!("/api/diagrams?team_id={}", team_server.team_id),
            None,
        )
        .await
        .json();
    for listed in team_list.as_array().expect("the list is an array") {
        let expected = if listed["id"] == diagram_id(1).as_str() {
            json!(team_folder_id)
        } else {
            Value::Null
        };
        assert_eq!(listed.get("folder_id"), Some(&expected));
    }

    team_server.grant_to_member(&diagram_id(1), "comment").await;
    let shared = team_server
        .member_sends(Method::GET, "/api/diagrams?shared=true", None)
        .await;
    let shared_list = shared.json();
    assert_eq!(shared_list.as_array().map(Vec::len), Some(1));
    assert_eq!(shared_list[0].get("folder_id"), None);
    let shared_text = String::from_utf8_lossy(&shared.body).into_owned();
    assert!(!shared_text.contains(&team_folder_id));
}

// AC: DM-02.5
#[tokio::test]
async fn dm_02_5_a_folder_counts_only_what_the_person_can_open() {
    let team_server = TeamServer::start("folder-counts").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let folders_path = team_server.team_path("/folders");
    create_team_diagrams(&team_server, 6).await;
    let plans_id = owner_creates(&team_server, &folders_path, "Plans").await;
    let secrets_id = owner_creates(&team_server, &folders_path, "Secrets").await;
    let empty_id = owner_creates(&team_server, &folders_path, "Empty").await;
    for number in 1..=6 {
        let folder_id = if number == 6 { &secrets_id } else { &plans_id };
        let answer = team_server
            .owner_sends(
                Method::PUT,
                &diagram_folder_path(&diagram_id(number)),
                Some(&folder_body(Some(folder_id))),
            )
            .await;
        assert_eq!(answer.status, StatusCode::NO_CONTENT, "diagram {number}");
    }
    for number in [4, 5, 6] {
        team_server
            .change(
                "DELETE FROM diagram_group_grants WHERE diagram_id = ?",
                &[&diagram_id(number)],
            )
            .await;
    }
    // A second way to the same diagram counts it once.
    team_server.grant_to_member(&diagram_id(1), "admin").await;

    let expected_list = |plans: (i64, bool), secrets: (i64, bool)| {
        json!([
            {
                "id": empty_id, "name": "Empty",
                "diagram_count": 0, "has_other_diagrams": false,
            },
            {
                "id": plans_id, "name": "Plans",
                "diagram_count": plans.0, "has_other_diagrams": plans.1,
            },
            {
                "id": secrets_id, "name": "Secrets",
                "diagram_count": secrets.0, "has_other_diagrams": secrets.1,
            },
        ])
    };
    let owners_list = team_server
        .owner_sends(Method::GET, &folders_path, None)
        .await;
    assert_eq!(owners_list.json(), expected_list((5, false), (1, false)));
    let members_list = team_server
        .member_sends(Method::GET, &folders_path, None)
        .await;
    assert_eq!(members_list.json(), expected_list((3, true), (0, true)));

    let team_list_path = format!("/api/diagrams?team_id={}", team_server.team_id);
    let members_diagrams = team_server
        .member_sends(Method::GET, &team_list_path, None)
        .await;
    for answer in [&members_list, &members_diagrams] {
        let answer_text = String::from_utf8_lossy(&answer.body);
        for number in [4, 5, 6] {
            assert!(
                !answer_text.contains(&format!("Diagram {number}")),
                "an answer names diagram {number}"
            );
        }
    }
}

// AC: DM-02.6
#[tokio::test]
async fn dm_02_6_deleting_a_folder_leaves_its_diagrams_in_the_place() {
    let team_server = TeamServer::start("folder-delete").await;
    create_team_diagrams(&team_server, 1).await;
    for (folders_path, diagram_id) in [
        (OWN_FOLDERS.to_owned(), LIBRARY_ID.to_owned()),
        (team_server.team_path("/folders"), diagram_id(1)),
    ] {
        let diagrams_before = team_server.server.database.contents().await["diagrams"].clone();
        let folder_id = owner_creates(&team_server, &folders_path, "Plans").await;
        let put = team_server
            .owner_sends(
                Method::PUT,
                &diagram_folder_path(&diagram_id),
                Some(&folder_body(Some(&folder_id))),
            )
            .await;
        assert_eq!(put.status, StatusCode::NO_CONTENT);
        assert_eq!(stored_place(&team_server, &diagram_id).await[0], folder_id);
        let deleted = team_server
            .owner_sends(Method::DELETE, &format!("{folders_path}/{folder_id}"), None)
            .await;
        assert_eq!(deleted.status, StatusCode::NO_CONTENT);
        let diagrams_after = team_server.server.database.contents().await["diagrams"].clone();
        assert!(diagrams_after == diagrams_before, "{folders_path}");
    }
}

// AC: DM-02.6
#[tokio::test]
async fn dm_02_6_a_folder_deleted_at_the_same_moment_leaves_the_diagram_without_one() {
    let team_server = TeamServer::start("folder-delete-race").await;
    create_team_diagrams(&team_server, 1).await;
    for (folders_path, diagram_id) in [
        (OWN_FOLDERS.to_owned(), LIBRARY_ID.to_owned()),
        (team_server.team_path("/folders"), diagram_id(1)),
    ] {
        let path = diagram_folder_path(&diagram_id);
        for round in 0..5 {
            let folder_id = owner_creates(&team_server, &folders_path, "Plans").await;
            let folder_path = format!("{folders_path}/{folder_id}");
            let body = folder_body(Some(&folder_id));
            let (first_put, deleted, second_put) = tokio::join!(
                team_server.owner_sends(Method::PUT, &path, Some(&body)),
                team_server.owner_sends(Method::DELETE, &folder_path, None),
                team_server.owner_sends(Method::PUT, &path, Some(&body)),
            );
            let case = format!("{folders_path}, round {round}");
            assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{case}");
            for put in [first_put, second_put] {
                if put.status != StatusCode::NO_CONTENT {
                    assert_error(
                        &put,
                        StatusCode::UNPROCESSABLE_ENTITY,
                        "folder_not_found",
                        &case,
                    );
                }
            }
            assert_eq!(
                stored_place(&team_server, &diagram_id).await[0],
                "",
                "{case}"
            );
        }
    }
}
