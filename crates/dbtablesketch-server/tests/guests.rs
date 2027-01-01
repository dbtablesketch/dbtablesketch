//! What a guest of a diagram can see and do (TM-06.3 to TM-06.6), over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The routes below a
//! diagram and a team come from the router's own tables, so a new one joins these tests by itself.
//! How somebody becomes a guest is in `diagram_invitations.rs`.

mod common;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::access::grants::repository::NOT_A_GUEST_MESSAGE;
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::access::route_rules::{DIAGRAM_PATH, ROUTE_RULES, RouteRule};
use dbtablesketch_server::features::teams::route_rules::{TEAM_PATH, TEAM_ROUTE_RULES};
use serde_json::{Value, json};

use common::diagram_requests::example_request;
use common::discussion_steps::{insert_thread, numbered_id};
use common::invitation_steps::{
    ACCEPT_PATH, InvitedTo, NEW_EMAIL, READ_PATH, assert_error, invitation_count, member_accepts,
    token_body,
};
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, diagram_path,
    fake_png, own_page_request,
};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TeamServer, grant_path};
use common::v1_proposals::add_proposal_sent_by;

/// A name that is in no answer by chance, as the short name of the test server's team could be.
const TEAM_NAME: &str = "Quartz Harbor Works";

/// The name of a user group with a grant on the library.
const GROUP_NAME: &str = "Quartz Reviewers";

/// The name everybody has whom [`TeamServer::add_person`] stores.
const COLLEAGUE_NAME: &str = "Mary Shaw";

const COLLEAGUE_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";
const COLLEAGUE_EMAIL: &str = "colleague@example.com";
const OTHER_GUEST_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000004";
const OTHER_GUEST_EMAIL: &str = "other-guest@example.com";

/// Another diagram of the team, which the guest has no part in.
const OTHER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-000000000711";

/// A diagram id nobody has.
const MISSING_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

/// The member's email as somebody else could write it.
const MEMBER_EMAIL_IN_OTHER_CASE: &str = "Grace@Example.com";

fn own_access_path() -> String {
    format!("{}/access/me", diagram_path())
}

fn member_grantee() -> String {
    format!("users/{MEMBER_USER_ID}")
}

fn library_copy(diagram_id: &str) -> String {
    LIBRARY_DOCUMENT.replace(LIBRARY_ID, diagram_id)
}

/// The member as a guest with comment on the library, which is in a team or its owner's own.
async fn start_with_guest(test_name: &str, is_in_team: bool) -> TeamServer {
    let team_server = TeamServer::start(&format!("guests-{test_name}")).await;
    if is_in_team {
        team_server.move_library_into_team().await;
    }
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    assert_eq!(team_server.member_level().await.as_deref(), Some("comment"));
    team_server
}

/// Uploads an image of the library as its owner.
async fn owner_uploads(team_server: &TeamServer, path: &str, content_type: &str, image: Vec<u8>) {
    let request = Request::builder()
        .method(Method::PUT)
        .uri(format!("{}{path}?revision=1", diagram_path()))
        .header(
            COOKIE,
            format!("dbtablesketch_session={}", team_server.server.owner_token),
        )
        .header(CONTENT_TYPE, content_type)
        .body(Body::from(image))
        .expect("the request is valid");
    let uploaded = team_server.server.send_request(request).await;
    assert_eq!(uploaded.status, StatusCode::NO_CONTENT, "{path}");
}

/// The ids of the diagrams a list of the member's holds.
async fn member_lists(team_server: &TeamServer, query: &str) -> Vec<Value> {
    let listed = team_server
        .member_sends(Method::GET, &format!("/api/diagrams{query}"), None)
        .await;
    assert_eq!(listed.status, StatusCode::OK, "{query}");
    let entries = listed.json();
    let entries = entries.as_array().expect("the diagrams are a list");
    entries.iter().map(|entry| entry["id"].clone()).collect()
}

async fn member_grant_count(team_server: &TeamServer) -> i64 {
    team_server
        .server
        .database
        .count(
            "SELECT COUNT(*) FROM diagram_user_grants WHERE user_id = ?",
            &[MEMBER_USER_ID],
        )
        .await
}

/// A team with everything a guest may not learn of, around the library they are a guest on.
struct SecretiveTeam {
    team_server: TeamServer,
    group_id: String,
    version_id: String,
    thread_id: String,
    proposal_id: String,
    share_id: String,
}

impl SecretiveTeam {
    async fn start() -> Self {
        let team_server = start_with_guest("answers", true).await;
        team_server
            .change(
                "UPDATE teams SET name = ? WHERE id = ?",
                &[TEAM_NAME, &team_server.team_id],
            )
            .await;
        team_server
            .add_person(COLLEAGUE_USER_ID, COLLEAGUE_EMAIL, "member")
            .await;
        team_server
            .add_guest(OTHER_GUEST_USER_ID, OTHER_GUEST_EMAIL, "view")
            .await;
        let group_id = team_server.create_group(GROUP_NAME, None).await;
        for (grantee, level) in [
            (format!("users/{COLLEAGUE_USER_ID}"), "edit"),
            (format!("groups/{group_id}"), "view"),
        ] {
            let granted = team_server.owner_grants(&grantee, level).await;
            assert_eq!(granted.status, StatusCode::OK, "{grantee}");
        }
        for invited_to in [InvitedTo::Team, InvitedTo::Diagram] {
            let [right, _] = invited_to.rights();
            invited_to
                .owner_invites(&team_server, NEW_EMAIL, right)
                .await;
        }
        let version_id = team_server.server.tag_version("Reviewed", "", 1).await;
        let share_id = team_server.server.make_public().await;
        owner_uploads(&team_server, "/thumbnail", "image/webp", b"an image".into()).await;
        owner_uploads(&team_server, "/share-image", "image/png", fake_png(64, 1)).await;
        let made = team_server
            .owner_sends(
                Method::POST,
                &format!("/api/diagrams?team_id={}", team_server.team_id),
                Some(&library_copy(OTHER_DIAGRAM_ID)),
            )
            .await;
        assert_eq!(made.status, StatusCode::CREATED);
        // The guest's own, so an answer that names who started it tells nothing.
        let thread_id = numbered_id(0xd0);
        insert_thread(
            &team_server.server.database,
            &thread_id,
            LIBRARY_ID,
            MEMBER_USER_ID,
        )
        .await;
        // Theirs too, for the same reason.
        let proposal_id = numbered_id(0xe0);
        add_proposal_sent_by(&team_server.server, &proposal_id, MEMBER_USER_ID).await;
        Self {
            team_server,
            group_id,
            version_id,
            thread_id,
            proposal_id,
            share_id,
        }
    }

    /// The guest's request without a body, from a page of this server.
    async fn guest_sends(&self, method: Method, path: &str) -> Answer {
        let request = own_page_request(path, &self.team_server.server.member_token)
            .method(method)
            .body(Body::empty())
            .expect("the request is valid");
        self.team_server.server.send_request(request).await
    }

    /// The guest's request to discuss the library, with the body its line of the table asks for.
    async fn guest_discusses(&self, rule: &RouteRule, path: &str) -> Answer {
        let body = example_request(rule, LIBRARY_ID).body;
        let request = own_page_request(path, &self.team_server.server.member_token)
            .method(rule.method.clone())
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(body))
            .expect("the request is valid");
        self.team_server.server.send_request(request).await
    }

    /// A path of a route table with its ids filled in.
    fn filled_path(&self, base_path: &str, path: &str, diagram_id: &str, team_id: &str) -> String {
        let filled_path = format!("/api{base_path}{path}")
            .replace("{diagram_id}", diagram_id)
            .replace("{team_id}", team_id)
            .replace("{version_id}", &self.version_id)
            .replace("{thread_id}", &self.thread_id)
            // The discussion's one message has its id.
            .replace("{message_id}", &self.thread_id)
            .replace("{proposal_id}", &self.proposal_id)
            .replace("{user_id}", COLLEAGUE_USER_ID)
            .replace("{group_id}", &self.group_id)
            .replace("{folder_id}", "some-folder")
            .replace("{invitation_id}", "some-invitation");
        assert!(
            !filled_path.contains('{'),
            "fill in every id of {filled_path}"
        );
        filled_path
    }

    /// Checks that the answer holds nothing of the team and nobody's email or id but the guest's
    /// own. A version's author is a name, which its two routes may tell (TM-06.3).
    fn assert_tells_nothing(&self, answer: &Answer, case: &str, may_name_an_author: bool) {
        let text = format!(
            "{:?} {}",
            answer.headers,
            String::from_utf8_lossy(&answer.body)
        );
        for (secret, what) in [
            (TEAM_NAME, "the team's name"),
            (&self.team_server.team_id, "the team's id"),
            (GROUP_NAME, "a group's name"),
            (&self.group_id, "a group's id"),
            (OWNER_EMAIL, "the owner's email"),
            (&self.team_server.owner_user_id, "the owner's id"),
            (COLLEAGUE_EMAIL, "a colleague's email"),
            (COLLEAGUE_USER_ID, "a colleague's id"),
            (COLLEAGUE_NAME, "a colleague's name"),
            (OTHER_GUEST_EMAIL, "another guest's email"),
            (OTHER_GUEST_USER_ID, "another guest's id"),
            (NEW_EMAIL, "an invited person's email"),
        ] {
            assert!(!text.contains(secret), "{case} tells {what}");
        }
        assert!(
            may_name_an_author || !text.contains(OWNER_NAME),
            "{case} tells the owner's name"
        );
    }
}

// AC: TM-06.3
#[tokio::test]
async fn tm_06_3_no_answer_below_the_diagram_tells_a_guest_whose_it_is() {
    let team = SecretiveTeam::start().await;
    // What a guest reads first, so a request that changes something takes nothing away from it.
    let (reading_rules, other_rules): (Vec<_>, Vec<_>) = ROUTE_RULES
        .iter()
        .filter(|rule| rule.path != "/access/me")
        .partition(|rule| rule.method == Method::GET);
    assert!(!reading_rules.is_empty());
    for rule in reading_rules.into_iter().chain(other_rules) {
        let case = format!("{} {DIAGRAM_PATH}{}", rule.method, rule.path);
        let path = team.filled_path(DIAGRAM_PATH, rule.path, LIBRARY_ID, "");
        let answer = if rule.path.starts_with("/discussions") {
            team.guest_discusses(rule, &path).await
        } else {
            team.guest_sends(rule.method.clone(), &path).await
        };
        if rule.path == "/live" {
            // No WebSocket, which is asked after the level.
            assert_eq!(answer.status, StatusCode::UPGRADE_REQUIRED, "{case}");
        } else if rule.row.needed_level() <= AccessLevel::Comment {
            assert!(answer.status.is_success(), "{case}: {}", answer.status);
        } else {
            // Some requests are refused for the body they lack before the level is asked.
            assert!(answer.status.is_client_error(), "{case}: {}", answer.status);
        }
        if rule.method == Method::GET && rule.row.needed_level() > AccessLevel::Comment {
            assert_error(&answer, StatusCode::FORBIDDEN, "forbidden", &case);
        }
        let may_name_an_author = rule.method == Method::GET && rule.path.starts_with("/versions");
        team.assert_tells_nothing(&answer, &case, may_name_an_author);
    }
}

// AC: TM-06.3
#[tokio::test]
async fn tm_06_3_the_team_and_every_other_diagram_are_missing_to_a_guest() {
    let team = SecretiveTeam::start().await;
    let team_id = &team.team_server.team_id;
    let mut path_pairs = Vec::new();
    for rule in TEAM_ROUTE_RULES {
        if rule.method == Method::GET {
            path_pairs.push(
                [team_id.as_str(), MISSING_TEAM_ID]
                    .map(|team_id| team.filled_path(TEAM_PATH, rule.path, "", team_id)),
            );
        }
    }
    for rule in ROUTE_RULES {
        if rule.method == Method::GET {
            path_pairs.push(
                [OTHER_DIAGRAM_ID, MISSING_DIAGRAM_ID]
                    .map(|diagram_id| team.filled_path(DIAGRAM_PATH, rule.path, diagram_id, "")),
            );
        }
    }
    path_pairs.push(
        [team_id.as_str(), MISSING_TEAM_ID]
            .map(|team_id| format!("/api/diagrams?team_id={team_id}")),
    );
    for [path, missing_path] in path_pairs {
        let answer = team.guest_sends(Method::GET, &path).await;
        assert_error(&answer, StatusCode::NOT_FOUND, "not_found", &path);
        let missing_answer = team.guest_sends(Method::GET, &missing_path).await;
        // Status, headers and every byte of the body.
        assert!(
            answer == missing_answer,
            "{path} differs from a missing one"
        );
        team.assert_tells_nothing(&answer, &path, false);
    }
}

// AC: TM-06.3
#[tokio::test]
async fn tm_06_3_no_answer_outside_the_two_tables_tells_a_guest_about_the_team() {
    let team = SecretiveTeam::start().await;
    let shared_path = format!("/api/shared/{}", team.share_id);
    // Every other `GET` of the API. A new one that names people or teams joins this list.
    for (path, status) in [
        ("/api/health".to_owned(), StatusCode::OK),
        ("/api/setup".to_owned(), StatusCode::CONFLICT),
        ("/api/playground".to_owned(), StatusCode::OK),
        ("/api/auth/session".to_owned(), StatusCode::OK),
        ("/api/account".to_owned(), StatusCode::OK),
        ("/api/account/tokens".to_owned(), StatusCode::OK),
        ("/api/account/assistant-key".to_owned(), StatusCode::OK),
        ("/api/teams".to_owned(), StatusCode::OK),
        ("/api/diagrams".to_owned(), StatusCode::OK),
        ("/api/folders".to_owned(), StatusCode::OK),
        ("/api/diagrams?shared=true".to_owned(), StatusCode::OK),
        ("/api/instance/public".to_owned(), StatusCode::OK),
        ("/api/instance/settings".to_owned(), StatusCode::FORBIDDEN),
        ("/api/instance/email".to_owned(), StatusCode::FORBIDDEN),
        (
            "/api/instance/update-check".to_owned(),
            StatusCode::FORBIDDEN,
        ),
        ("/api/instance/audit".to_owned(), StatusCode::FORBIDDEN),
        (
            "/api/instance/audit/people".to_owned(),
            StatusCode::FORBIDDEN,
        ),
        (
            "/api/instance/audit/export".to_owned(),
            StatusCode::FORBIDDEN,
        ),
        (shared_path.clone(), StatusCode::OK),
        (format!("{shared_path}/image.png"), StatusCode::OK),
        (format!("{shared_path}/versions"), StatusCode::OK),
        (
            format!("{shared_path}/versions/{}", team.version_id),
            StatusCode::OK,
        ),
    ] {
        let answer = team
            .team_server
            .member_sends(Method::GET, &path, None)
            .await;
        let case = path.replace(&team.share_id, "<share id>");
        assert_eq!(answer.status, status, "{case}");
        team.assert_tells_nothing(&answer, &case, false);
    }
    let teams = team
        .team_server
        .member_sends(Method::GET, "/api/teams", None)
        .await;
    assert_eq!(teams.json(), json!([]));
    assert_eq!(
        member_lists(&team.team_server, "").await,
        Vec::<Value>::new()
    );
    assert_eq!(
        member_lists(&team.team_server, "?shared=true").await,
        [json!(LIBRARY_ID)]
    );

    // The link names who made it, and no team.
    let token = InvitedTo::Diagram
        .owner_invites(&team.team_server, MEMBER_EMAIL, "comment")
        .await;
    for path in [READ_PATH, ACCEPT_PATH] {
        let answer = team
            .team_server
            .member_sends(Method::POST, path, Some(&token_body(&token)))
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{path}");
        let case = format!("POST {path}");
        // The page shows the inviter's name (TM-01.3), here the owner's.
        team.assert_tells_nothing(&answer, &case, path == READ_PATH);
    }
}

// AC: TM-06.4
#[tokio::test]
async fn tm_06_4_a_guest_stars_and_copies_a_diagram_and_ends_their_own_access() {
    for is_in_team in [false, true] {
        let case = format!("in a team: {is_in_team}");
        let team_server = start_with_guest("leave", is_in_team).await;
        assert_eq!(
            member_lists(&team_server, "?shared=true").await,
            [json!(LIBRARY_ID)],
            "{case}"
        );
        let starred = team_server
            .member_sends(Method::PUT, &format!("{}/favorite", diagram_path()), None)
            .await;
        assert_eq!(starred.status, StatusCode::NO_CONTENT, "{case}");
        let copied = team_server
            .member_sends(
                Method::POST,
                "/api/diagrams",
                Some(&library_copy(OTHER_DIAGRAM_ID)),
            )
            .await;
        assert_eq!(copied.status, StatusCode::CREATED, "{case}");

        // A link the guest kept is no way back in, and another person's stays.
        let kept_token = InvitedTo::Diagram
            .owner_invites(&team_server, MEMBER_EMAIL_IN_OTHER_CASE, "view")
            .await;
        InvitedTo::Diagram
            .owner_invites(&team_server, NEW_EMAIL, "view")
            .await;
        let left = team_server
            .member_sends(Method::DELETE, &own_access_path(), None)
            .await;
        assert_eq!(left.status, StatusCode::NO_CONTENT, "{case}");
        assert!(left.body.is_empty(), "{case}");

        assert_eq!(team_server.member_level().await, None, "{case}");
        assert_eq!(member_grant_count(&team_server).await, 0, "{case}");
        assert_eq!(
            member_lists(&team_server, "?shared=true").await,
            Vec::<Value>::new(),
            "{case}"
        );
        assert_eq!(
            member_lists(&team_server, "").await,
            [json!(OTHER_DIAGRAM_ID)],
            "{case}"
        );
        assert_eq!(invitation_count(&team_server).await, 1, "{case}");
        let refused = member_accepts(&team_server, &kept_token).await;
        assert_error(
            &refused,
            StatusCode::NOT_FOUND,
            "invitation_not_found",
            &case,
        );

        let left_again = team_server
            .member_sends(Method::DELETE, &own_access_path(), None)
            .await;
        let missing = team_server
            .member_sends(
                Method::DELETE,
                &own_access_path().replace(LIBRARY_ID, MISSING_DIAGRAM_ID),
                None,
            )
            .await;
        assert_error(&left_again, StatusCode::NOT_FOUND, "not_found", &case);
        assert!(left_again == missing, "{case}: differs from a missing one");
    }
}

// AC: TM-06.4
#[tokio::test]
async fn tm_06_4_nobody_but_a_guest_leaves_a_diagram_and_everybody_keeps_their_level() {
    let team_server = TeamServer::start("guests-no-guest").await;
    let assert_refused = async |answer: Answer, case: &str| {
        assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
        assert_eq!(
            answer.json(),
            json!({ "error": { "code": "forbidden", "message": NOT_A_GUEST_MESSAGE } }),
            "{case}"
        );
    };
    let contents_before = team_server.server.database.contents().await;
    let answer = team_server
        .owner_sends(Method::DELETE, &own_access_path(), None)
        .await;
    assert_refused(answer, "the owner of a personal diagram").await;
    assert!(team_server.server.database.contents().await == contents_before);

    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let everyone_grantee = format!("groups/{}", team_server.everyone_group_id().await);
    let granted = team_server.owner_grants(&everyone_grantee, "view").await;
    assert_eq!(granted.status, StatusCode::OK);
    for (role, granted_level, level) in [
        ("member", None, "view"),
        ("member", Some("comment"), "comment"),
        ("member", Some("admin"), "admin"),
        ("admin", None, "admin"),
        ("owner", Some("view"), "admin"),
    ] {
        let case = format!("{role} with {granted_level:?}");
        team_server.set_role(MEMBER_USER_ID, role).await;
        team_server
            .change("DELETE FROM diagram_user_grants", &[])
            .await;
        if let Some(granted_level) = granted_level {
            team_server.grant_to_member(LIBRARY_ID, granted_level).await;
        }
        let contents_before = team_server.server.database.contents().await;
        let answer = team_server
            .member_sends(Method::DELETE, &own_access_path(), None)
            .await;
        assert_refused(answer, &case).await;
        assert!(
            team_server.server.database.contents().await == contents_before,
            "{case} changed a table"
        );
        assert_eq!(
            team_server.member_level().await.as_deref(),
            Some(level),
            "{case}"
        );
    }
}

// AC: TM-06.5
#[tokio::test]
async fn tm_06_5_an_admin_changes_a_guest_and_removes_them_with_the_link_they_kept() {
    for is_in_team in [false, true] {
        let case = format!("in a team: {is_in_team}");
        let team_server = start_with_guest("remove", is_in_team).await;
        for level in ["view", "comment"] {
            let changed = team_server.owner_grants(&member_grantee(), level).await;
            assert_eq!(changed.status, StatusCode::OK, "{case}, {level}");
            assert_eq!(
                team_server.member_level().await.as_deref(),
                Some(level),
                "{case}"
            );
        }
        let refused = team_server.owner_grants(&member_grantee(), "edit").await;
        assert_error(
            &refused,
            StatusCode::UNPROCESSABLE_ENTITY,
            "guest_level",
            &case,
        );
        assert_eq!(team_server.member_level().await.as_deref(), Some("comment"));

        let kept_token = InvitedTo::Diagram
            .owner_invites(&team_server, MEMBER_EMAIL_IN_OTHER_CASE, "comment")
            .await;
        InvitedTo::Diagram
            .owner_invites(&team_server, NEW_EMAIL, "view")
            .await;
        let removed = team_server
            .owner_sends(Method::DELETE, &grant_path(&member_grantee()), None)
            .await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT, "{case}");
        assert_eq!(team_server.member_level().await, None, "{case}");
        assert_eq!(invitation_count(&team_server).await, 1, "{case}");
        let refused = member_accepts(&team_server, &kept_token).await;
        assert_error(
            &refused,
            StatusCode::NOT_FOUND,
            "invitation_not_found",
            &case,
        );
        assert_eq!(member_grant_count(&team_server).await, 0, "{case}");

        // The admin can invite them again.
        let new_token = InvitedTo::Diagram
            .owner_invites(&team_server, MEMBER_EMAIL, "view")
            .await;
        let accepted = member_accepts(&team_server, &new_token).await;
        assert_eq!(accepted.status, StatusCode::OK, "{case}");
        assert_eq!(team_server.member_level().await.as_deref(), Some("view"));
    }
}

// AC: TM-06.5
#[tokio::test]
async fn tm_06_5_removing_the_grant_of_a_member_or_of_nobody_leaves_the_invitations() {
    let team_server = TeamServer::start("guests-member-grant").await;
    team_server.move_library_into_team().await;
    InvitedTo::Diagram
        .owner_invites(&team_server, MEMBER_EMAIL, "view")
        .await;
    for (role, granted_level) in [(None, None), (Some("member"), Some("edit"))] {
        if let Some(role) = role {
            team_server.set_role(MEMBER_USER_ID, role).await;
        }
        if let Some(granted_level) = granted_level {
            team_server.grant_to_member(LIBRARY_ID, granted_level).await;
        }
        let removed = team_server
            .owner_sends(Method::DELETE, &grant_path(&member_grantee()), None)
            .await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT, "{role:?}");
        assert_eq!(member_grant_count(&team_server).await, 0, "{role:?}");
        assert_eq!(invitation_count(&team_server).await, 1, "{role:?}");
    }
}

// AC: TM-06.6
#[tokio::test]
async fn tm_06_6_a_guest_who_joins_the_team_keeps_the_grant_until_they_leave_it() {
    let team_server = start_with_guest("join", true).await;
    let token = InvitedTo::Team
        .owner_invites(&team_server, MEMBER_EMAIL, "member")
        .await;
    let joined = member_accepts(&team_server, &token).await;
    assert_eq!(joined.status, StatusCode::OK);

    // The same grant, and now they are a member: no guest in the list of who has access or in their
    // own lists, with levels no guest gets, and with a team to leave in place of the diagram.
    assert_eq!(team_server.member_level().await.as_deref(), Some("comment"));
    let access_list = team_server
        .owner_sends(Method::GET, &format!("{}/access", diagram_path()), None)
        .await;
    assert_eq!(access_list.status, StatusCode::OK);
    let person = access_list.json()["people"][0].clone();
    assert_eq!(person["user_id"], MEMBER_USER_ID);
    assert_eq!(person["is_guest"], false);
    assert_eq!(person["granted_level"], "comment");
    assert_eq!(
        member_lists(&team_server, "?shared=true").await,
        Vec::<Value>::new()
    );
    assert_eq!(
        member_lists(&team_server, &format!("?team_id={}", team_server.team_id)).await,
        [json!(LIBRARY_ID)]
    );
    let refused = team_server
        .member_sends(Method::DELETE, &own_access_path(), None)
        .await;
    assert_error(&refused, StatusCode::FORBIDDEN, "forbidden", "a member");
    let raised = team_server.owner_grants(&member_grantee(), "edit").await;
    assert_eq!(raised.status, StatusCode::OK);
    assert_eq!(team_server.member_level().await.as_deref(), Some("edit"));

    let left = team_server
        .member_sends(Method::DELETE, &team_server.team_path("/members/me"), None)
        .await;
    assert_eq!(left.status, StatusCode::NO_CONTENT);
    assert_eq!(team_server.member_level().await, None);
    assert_eq!(member_grant_count(&team_server).await, 0);
    assert_eq!(
        member_lists(&team_server, "?shared=true").await,
        Vec::<Value>::new()
    );
}
