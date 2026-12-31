//! Who has access to a diagram and who may read and change that (TM-04.3, TM-07) over the real router
//! and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use common::invitation_steps::{InvitedTo, NEW_EMAIL};
use common::sharing_server::{
    Answer, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, diagram_path, share_link_path,
    visibility_path,
};
use common::team_server::{MEMBER_USER_ID, TeamServer, grant_path, level_body};

/// An admin of the team.
const TEAM_ADMIN_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";

/// A plain member beside the one who signs in.
const COLLEAGUE_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000004";

/// A person outside the team with a grant.
const GUEST_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000005";

fn access_path() -> String {
    format!("{}/access", diagram_path())
}

fn member_grantee() -> String {
    format!("users/{MEMBER_USER_ID}")
}

fn assert_forbidden(answer: &Answer, case: &str) {
    assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
    assert_eq!(answer.error_code(), "forbidden", "{case}");
}

/// The library in the team, with an admin, the member, a colleague and a guest, who all have or get
/// their level in another way: the member views and edits by Everyone, the colleague has admin by
/// their own grant and comments by Reviewers, and the guest comments. Answers the ids of Everyone
/// and Reviewers.
async fn start_with_everybody(test_name: &str) -> (TeamServer, String, String) {
    let team_server = TeamServer::start(&format!("access-{test_name}")).await;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
        .add_person(TEAM_ADMIN_USER_ID, "admin@example.com", "admin")
        .await;
    team_server
        .add_person(COLLEAGUE_USER_ID, "colleague@example.com", "member")
        .await;
    team_server
        .add_guest(GUEST_USER_ID, "guest@example.com", "comment")
        .await;
    let everyone_id = team_server.everyone_group_id().await;
    let reviewers_id = team_server.create_group("Reviewers", None).await;
    team_server
        .join_group(&reviewers_id, COLLEAGUE_USER_ID)
        .await;
    for (grantee, level) in [
        (member_grantee(), "view"),
        (format!("users/{COLLEAGUE_USER_ID}"), "admin"),
        (format!("groups/{everyone_id}"), "edit"),
        (format!("groups/{reviewers_id}"), "comment"),
    ] {
        let granted = team_server.owner_grants(&grantee, level).await;
        assert_eq!(granted.status, StatusCode::OK, "{level}");
    }
    (team_server, everyone_id, reviewers_id)
}

async fn read_list(team_server: &TeamServer) -> Value {
    let answer = team_server
        .owner_sends(Method::GET, &access_path(), None)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

/// Asks the level function about every person in the list and compares.
async fn assert_levels_are_the_real_ones(team_server: &TeamServer, access_list: &Value) {
    let access = team_server.server.database.state().access;
    for kind in ["managers", "people"] {
        let listed_people = access_list[kind].as_array().expect("a list of people");
        for (person_index, person) in listed_people.iter().enumerate() {
            let user_id = person["user_id"].as_str().expect("a person has an id");
            let level = access
                .find_level(user_id, LIBRARY_ID)
                .await
                .expect("the level is read");
            // The message names no person: what a failed test prints is a log.
            assert!(
                person["level"].as_str() == level.map(|level| level.as_str()),
                "the level of number {person_index} of {kind}"
            );
        }
    }
}

// AC: TM-04.3
#[tokio::test]
async fn tm_04_3_the_list_has_everybodys_real_level_and_where_it_comes_from() {
    let (team_server, everyone_id, reviewers_id) = start_with_everybody("list").await;
    let access_list = read_list(&team_server).await;
    let expected_list = json!({
        "team_id": team_server.team_id,
        "managers": [
            {
                "user_id": team_server.owner_user_id,
                "name": OWNER_NAME,
                "email": OWNER_EMAIL,
                "is_guest": false,
                "granted_level": null,
                "level": "admin",
                "source": { "kind": "team_role", "role": "owner" },
                "avatar_id": null,
            },
            {
                "user_id": TEAM_ADMIN_USER_ID,
                "name": "Mary Shaw",
                "email": "admin@example.com",
                "is_guest": false,
                "granted_level": null,
                "level": "admin",
                "source": { "kind": "team_role", "role": "admin" },
                "avatar_id": null,
            },
        ],
        "people": [
            {
                "user_id": MEMBER_USER_ID,
                "name": "Grace Hopper",
                "email": MEMBER_EMAIL,
                "is_guest": false,
                "granted_level": "view",
                "level": "edit",
                "source": { "kind": "group", "group_id": everyone_id, "name": "Everyone" },
                "avatar_id": null,
            },
            {
                "user_id": COLLEAGUE_USER_ID,
                "name": "Mary Shaw",
                "email": "colleague@example.com",
                "is_guest": false,
                "granted_level": "admin",
                "level": "admin",
                "source": { "kind": "grant" },
                "avatar_id": null,
            },
            {
                "user_id": GUEST_USER_ID,
                "name": "Mary Shaw",
                "email": "guest@example.com",
                "is_guest": true,
                "granted_level": "comment",
                "level": "comment",
                "source": { "kind": "grant" },
                "avatar_id": null,
            },
        ],
        "groups": [
            { "group_id": everyone_id, "name": "Everyone", "is_everyone": true, "level": "edit" },
            {
                "group_id": reviewers_id,
                "name": "Reviewers",
                "is_everyone": false,
                "level": "comment",
            },
        ],
        "invitations": [],
    });
    assert!(access_list == expected_list, "the list is another one");
    assert_levels_are_the_real_ones(&team_server, &access_list).await;
}

// AC: TM-04.3
#[tokio::test]
async fn tm_04_3_the_level_in_the_list_follows_the_groups_and_the_roles() {
    let (team_server, everyone_id, reviewers_id) = start_with_everybody("follows").await;
    let source_of_member = async || {
        let access_list = read_list(&team_server).await;
        assert_levels_are_the_real_ones(&team_server, &access_list).await;
        access_list["people"][0]["source"]["name"]
            .as_str()
            .map(str::to_owned)
    };
    assert_eq!(source_of_member().await.as_deref(), Some("Everyone"));

    team_server.join_group(&reviewers_id, MEMBER_USER_ID).await;
    team_server
        .owner_sends(
            Method::DELETE,
            &grant_path(&format!("groups/{everyone_id}")),
            None,
        )
        .await;
    assert_eq!(source_of_member().await.as_deref(), Some("Reviewers"));

    // The same level by their own grant is theirs, whatever the group gives.
    team_server.owner_grants(&member_grantee(), "comment").await;
    assert_eq!(source_of_member().await, None);

    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let access_list = read_list(&team_server).await;
    assert_levels_are_the_real_ones(&team_server, &access_list).await;
    assert_eq!(access_list["managers"].as_array().map(Vec::len), Some(3));
    assert_eq!(access_list["people"].as_array().map(Vec::len), Some(2));
}

// AC: TM-04.3
#[tokio::test]
async fn tm_04_3_a_personal_diagram_has_its_owner_and_its_guests() {
    let team_server = TeamServer::start("access-personal").await;
    team_server.grant_to_member(LIBRARY_ID, "view").await;
    let access_list = read_list(&team_server).await;
    assert_eq!(access_list["team_id"], Value::Null);
    assert_eq!(access_list["groups"], json!([]));
    assert_eq!(access_list["managers"].as_array().map(Vec::len), Some(1));
    assert_eq!(
        access_list["managers"][0]["source"],
        json!({ "kind": "owner" })
    );
    assert_eq!(access_list["managers"][0]["is_guest"], false);
    assert_eq!(access_list["people"].as_array().map(Vec::len), Some(1));
    assert_eq!(access_list["people"][0]["is_guest"], true);
    assert_levels_are_the_real_ones(&team_server, &access_list).await;
}

// AC: TM-07.1
#[tokio::test]
async fn tm_07_1_with_edit_nobody_reads_or_changes_who_has_access() {
    let (team_server, everyone_id, reviewers_id) = start_with_everybody("edit").await;
    // Edit by their own grant, besides the one Everyone gives.
    team_server.owner_grants(&member_grantee(), "edit").await;
    team_server.server.make_public().await;
    let invitations_path = InvitedTo::Diagram.invitations_path(&team_server);
    InvitedTo::Diagram
        .owner_invites(&team_server, NEW_EMAIL, "view")
        .await;
    let invitation_id = team_server
        .server
        .database
        .text("SELECT id FROM invitations", &[])
        .await;
    let contents_before = team_server.server.database.contents().await;

    let mut requests = vec![
        (Method::GET, access_path(), None),
        (
            Method::PUT,
            visibility_path(),
            Some(json!({ "visibility": "private" }).to_string()),
        ),
        (Method::POST, share_link_path(), None),
        (
            Method::POST,
            invitations_path.clone(),
            Some(InvitedTo::Diagram.invite_body("guest-to-be@example.com", "view")),
        ),
        (
            Method::DELETE,
            format!("{invitations_path}/{invitation_id}"),
            None,
        ),
    ];
    for grantee in [
        member_grantee(),
        format!("users/{COLLEAGUE_USER_ID}"),
        format!("users/{TEAM_ADMIN_USER_ID}"),
        format!("users/{GUEST_USER_ID}"),
        format!("groups/{everyone_id}"),
        format!("groups/{reviewers_id}"),
    ] {
        let path = grant_path(&grantee);
        for level in ["admin", "view"] {
            requests.push((Method::PUT, path.clone(), Some(level_body(level))));
        }
        requests.push((Method::DELETE, path, None));
    }
    for (request_index, (method, path, body)) in requests.into_iter().enumerate() {
        let case = format!("request {request_index}, {method}");
        let answer = team_server
            .member_sends(method, &path, body.as_deref())
            .await;
        assert_forbidden(&answer, &case);
    }

    assert!(team_server.server.database.contents().await == contents_before);
    assert_eq!(team_server.member_level().await.as_deref(), Some("edit"));
}

// AC: TM-07.3
#[tokio::test]
async fn tm_07_3_without_any_grant_the_teams_owners_and_admins_still_have_admin() {
    let (team_server, everyone_id, reviewers_id) = start_with_everybody("no-grants").await;
    for grantee in [
        member_grantee(),
        format!("users/{COLLEAGUE_USER_ID}"),
        format!("users/{GUEST_USER_ID}"),
        format!("groups/{everyone_id}"),
        format!("groups/{reviewers_id}"),
    ] {
        let removed = team_server
            .owner_sends(Method::DELETE, &grant_path(&grantee), None)
            .await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT);
    }
    let access_list = read_list(&team_server).await;
    assert_eq!(access_list["people"], json!([]));
    assert_eq!(access_list["groups"], json!([]));
    assert_eq!(access_list["managers"].as_array().map(Vec::len), Some(2));
    assert_levels_are_the_real_ones(&team_server, &access_list).await;
    assert_eq!(team_server.member_level().await, None);
}

// AC: TM-07.3
#[tokio::test]
async fn tm_07_3_a_grant_or_a_removal_aimed_at_an_owner_or_admin_leaves_their_level() {
    let team_server = TeamServer::start("access-managers").await;
    team_server.move_library_into_team().await;
    // The one who tries has admin by a grant only.
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.owner_grants(&member_grantee(), "admin").await;
    team_server
        .add_person(TEAM_ADMIN_USER_ID, "admin@example.com", "admin")
        .await;
    let managers_before = read_list(&team_server).await["managers"].clone();

    for (role, user_id) in [
        ("owner", team_server.owner_user_id.as_str()),
        ("admin", TEAM_ADMIN_USER_ID),
    ] {
        let path = grant_path(&format!("users/{user_id}"));
        let granted = team_server
            .member_sends(Method::PUT, &path, Some(&level_body("view")))
            .await;
        assert_eq!(granted.status, StatusCode::OK, "{role}");
        let access_list = read_list(&team_server).await;
        assert_levels_are_the_real_ones(&team_server, &access_list).await;
        assert_eq!(
            access_list["managers"].as_array().map(Vec::len),
            Some(2),
            "{role}"
        );

        let removed = team_server.member_sends(Method::DELETE, &path, None).await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT, "{role}");
        let managers = read_list(&team_server).await["managers"].clone();
        assert!(managers == managers_before, "{role}");
    }
}

// AC: TM-07.3
#[tokio::test]
async fn tm_07_3_an_admin_who_removes_their_own_grant_loses_the_level_at_the_next_request() {
    let team_server = TeamServer::start("access-own-grant").await;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let everyone_grantee = format!("groups/{}", team_server.everyone_group_id().await);
    team_server.owner_grants(&everyone_grantee, "view").await;
    team_server.owner_grants(&member_grantee(), "admin").await;
    let listed = team_server
        .member_sends(Method::GET, &access_path(), None)
        .await;
    assert_eq!(listed.status, StatusCode::OK);

    let removed = team_server
        .member_sends(Method::DELETE, &grant_path(&member_grantee()), None)
        .await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    let refused = team_server
        .member_sends(Method::GET, &access_path(), None)
        .await;
    assert_forbidden(&refused, "the list without the grant");
    assert_eq!(team_server.member_level().await.as_deref(), Some("view"));
}
