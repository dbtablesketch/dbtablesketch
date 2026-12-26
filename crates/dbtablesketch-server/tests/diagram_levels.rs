//! A person's level on a diagram (TM-03.2, TM-03.3) over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set): each source of decision
//! D24's table, the highest of several, and what each level lets through. The tests write teams
//! and grants straight into the tables.

mod common;

use std::time::Duration;

use axum::body::Body;
use axum::http::header::{COOKIE, ETAG, IF_NONE_MATCH};
use axum::http::{Method, Request, StatusCode};
use serde_json::{Value, json};

use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer, diagram_path, share_link_path,
    visibility_path,
};

/// The member the server has beside the owner, whose level the tests change.
const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// A diagram id nobody has.
const MISSING_DIAGRAM_PATH: &str = "/api/diagrams/0193b8a0-0000-7000-8000-0000000000ff";

/// The library of the server's owner, with a member whose level on it the test decides.
struct LevelServer {
    server: SharingServer,
}

impl LevelServer {
    async fn start(test_name: &str) -> Self {
        Self {
            server: SharingServer::start(&format!("levels-{test_name}")).await,
        }
    }

    /// The same with the library in the team `team`, which has a group Everyone and the groups
    /// `reviewers` and `editors`, all without members or grants.
    async fn start_with_team(test_name: &str) -> Self {
        let levels = Self::start(test_name).await;
        levels
            .change("INSERT INTO teams (id, name) VALUES ('team', 'Shop')", &[])
            .await;
        levels
            .change(
                "INSERT INTO user_groups (id, team_id, name, is_everyone) VALUES \
                 ('everyone', 'team', 'Everyone', TRUE), \
                 ('reviewers', 'team', 'Reviewers', FALSE), \
                 ('editors', 'team', 'Editors', FALSE)",
                &[],
            )
            .await;
        levels
            .change(
                "UPDATE diagrams SET team_id = 'team', owner_user_id = NULL WHERE id = ?",
                &[LIBRARY_ID],
            )
            .await;
        levels
    }

    async fn change(&self, sql: &'static str, values: &[&str]) {
        self.server.database.execute(sql, values).await;
    }

    async fn join_team(&self, role: &str) {
        self.change(
            "INSERT INTO team_members (team_id, user_id, role) VALUES ('team', ?, ?)",
            &[MEMBER_USER_ID, role],
        )
        .await;
    }

    async fn join_group(&self, group_id: &str) {
        self.change(
            "INSERT INTO user_group_members (group_id, user_id) VALUES (?, ?)",
            &[group_id, MEMBER_USER_ID],
        )
        .await;
    }

    async fn grant_to_group(&self, group_id: &str, level: &str) {
        self.change(
            "INSERT INTO diagram_group_grants (diagram_id, group_id, level) VALUES (?, ?, ?)",
            &[LIBRARY_ID, group_id, level],
        )
        .await;
    }

    /// Gives the member this level as their only direct grant.
    async fn grant_to_member(&self, level: &str) {
        self.change(
            "DELETE FROM diagram_user_grants WHERE user_id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
        self.change(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
            &[LIBRARY_ID, MEMBER_USER_ID, level],
        )
        .await;
    }

    async fn member_sends(&self, method: Method, path: &str, body: Option<&str>) -> Answer {
        self.server
            .send(method, path, body, Some(&self.server.member_token))
            .await
    }

    async fn member_saves(&self, base_revision: i64) -> Answer {
        self.member_sends(
            Method::PUT,
            &format!("{}?base_revision={base_revision}", diagram_path()),
            Some(LIBRARY_DOCUMENT),
        )
        .await
    }

    /// The level the member reads as `access`, `None` when the diagram is a missing one to them.
    async fn member_level(&self) -> Option<String> {
        let answer = self.member_sends(Method::GET, &diagram_path(), None).await;
        if answer.status == StatusCode::NOT_FOUND {
            return None;
        }
        assert_eq!(answer.status, StatusCode::OK);
        let access = answer.json()["access"].clone();
        Some(access.as_str().expect("access is a level").to_owned())
    }

    async fn stored_revision(&self) -> i64 {
        let revision = self
            .server
            .database
            .text(
                "SELECT CAST(revision AS TEXT) FROM diagrams WHERE id = ?",
                &[LIBRARY_ID],
            )
            .await;
        revision.parse().expect("a revision is a number")
    }

    async fn version_count(&self) -> i64 {
        self.server
            .database
            .count("SELECT COUNT(*) FROM diagram_versions", &[])
            .await
    }
}

fn assert_forbidden(answer: &Answer, case: &str) {
    assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
    assert_eq!(answer.error_code(), "forbidden", "{case}");
}

fn versions_path() -> String {
    format!("{}/versions", diagram_path())
}

// AC: TM-03.2
#[tokio::test]
async fn tm_03_2_the_owner_of_a_personal_diagram_has_admin_and_another_user_none() {
    let levels = LevelServer::start("owner").await;
    assert_eq!(levels.server.owner_diagram().await["access"], "admin");
    assert_eq!(levels.member_level().await, None);
}

// AC: TM-03.2
#[tokio::test]
async fn tm_03_2_a_teams_owner_and_admin_have_admin_and_a_plain_member_none() {
    let levels = LevelServer::start_with_team("team-roles").await;
    for (role, expected_level) in [
        ("owner", Some("admin")),
        ("admin", Some("admin")),
        ("member", None),
    ] {
        levels
            .change("DELETE FROM team_members WHERE team_id = 'team'", &[])
            .await;
        levels.join_team(role).await;
        assert_eq!(
            levels.member_level().await.as_deref(),
            expected_level,
            "{role}"
        );
    }
}

// AC: TM-03.2
#[tokio::test]
async fn tm_03_2_a_role_in_another_team_gives_nothing() {
    let levels = LevelServer::start_with_team("another-team").await;
    levels
        .change(
            "INSERT INTO teams (id, name) VALUES ('other', 'Other')",
            &[],
        )
        .await;
    levels
        .change(
            "INSERT INTO team_members (team_id, user_id, role) VALUES ('other', ?, 'owner')",
            &[MEMBER_USER_ID],
        )
        .await;
    // Everyone of the diagram's team is not everyone of the other one.
    levels.grant_to_group("everyone", "edit").await;
    assert_eq!(levels.member_level().await, None);
}

// AC: TM-03.2
#[tokio::test]
async fn tm_03_2_a_direct_grant_gives_its_level_to_a_member_and_to_a_guest() {
    let levels = LevelServer::start_with_team("direct-grant").await;
    for level in ["view", "comment"] {
        levels.grant_to_member(level).await;
        assert_eq!(
            levels.member_level().await.as_deref(),
            Some(level),
            "a guest"
        );
    }
    levels.join_team("member").await;
    for level in ["view", "comment", "edit", "admin"] {
        levels.grant_to_member(level).await;
        assert_eq!(
            levels.member_level().await.as_deref(),
            Some(level),
            "a member"
        );
    }
}

// AC: TM-03.2
#[tokio::test]
async fn tm_03_2_a_group_gives_its_level_to_its_members_only_and_everyone_to_the_whole_team() {
    let levels = LevelServer::start_with_team("group-grants").await;
    levels.join_team("member").await;
    levels.grant_to_group("reviewers", "comment").await;
    assert_eq!(levels.member_level().await, None);
    levels.join_group("reviewers").await;
    assert_eq!(levels.member_level().await.as_deref(), Some("comment"));

    levels.grant_to_group("everyone", "edit").await;
    assert_eq!(levels.member_level().await.as_deref(), Some("edit"));
}

// AC: TM-03.2
#[tokio::test]
async fn tm_03_2_the_instance_admin_and_a_public_link_give_no_level() {
    let levels = LevelServer::start("no-source").await;
    levels.server.make_public().await;
    assert_eq!(levels.member_level().await, None);

    levels
        .change(
            "UPDATE users SET role = 'admin' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    assert_eq!(levels.member_level().await, None);
}

// AC: TM-03.2
#[tokio::test]
async fn tm_03_2_the_highest_of_three_sources_decides_and_none_is_left_without_them() {
    let levels = LevelServer::start_with_team("highest").await;
    levels.join_team("member").await;
    levels.grant_to_member("view").await;
    for (group_id, level) in [("reviewers", "comment"), ("editors", "edit")] {
        levels.join_group(group_id).await;
        levels.grant_to_group(group_id, level).await;
    }
    assert_eq!(levels.member_level().await.as_deref(), Some("edit"));
    assert_eq!(levels.member_saves(1).await.status, StatusCode::OK);
    assert_eq!(levels.stored_revision().await, 2);

    levels
        .change(
            "DELETE FROM user_group_members WHERE group_id = 'editors'",
            &[],
        )
        .await;
    assert_eq!(levels.member_level().await.as_deref(), Some("comment"));
    assert_forbidden(&levels.member_saves(2).await, "saving with comment");
    assert_eq!(levels.stored_revision().await, 2);

    levels.change("DELETE FROM user_group_members", &[]).await;
    assert_eq!(levels.member_level().await.as_deref(), Some("view"));
    levels.change("DELETE FROM diagram_user_grants", &[]).await;
    let answer = levels
        .member_sends(Method::GET, &diagram_path(), None)
        .await;
    let missing_answer = levels
        .member_sends(Method::GET, MISSING_DIAGRAM_PATH, None)
        .await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.body, missing_answer.body);
}

// AC: TM-03.2
#[tokio::test]
async fn tm_03_2_a_grant_that_ends_while_a_save_waits_does_not_let_it_through() {
    let levels = LevelServer::start_with_team("grant-ends").await;
    let sources: [(&str, &'static str); 3] = [
        ("a direct grant", "DELETE FROM diagram_user_grants"),
        ("a group's member", "DELETE FROM user_group_members"),
        ("a group's grant", "DELETE FROM diagram_group_grants"),
    ];
    levels.join_team("member").await;
    levels.grant_to_group("editors", "edit").await;
    for (case, ending_sql) in sources {
        if case == "a direct grant" {
            levels.grant_to_member("edit").await;
        } else if levels.member_level().await.is_none() {
            levels.join_group("editors").await;
        }
        assert_eq!(
            levels.member_level().await.as_deref(),
            Some("edit"),
            "{case}"
        );

        let ending = levels
            .server
            .database
            .execute_uncommitted(ending_sql, &[])
            .await;
        let commit_later = async {
            tokio::time::sleep(Duration::from_millis(300)).await;
            ending.commit().await;
        };
        let (answer, ()) = tokio::join!(levels.member_saves(1), commit_later);
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
        assert_eq!(levels.stored_revision().await, 1, "{case}");
    }
}

// AC: TM-03.3
#[tokio::test]
async fn tm_03_3_the_diagram_and_its_entry_in_the_list_carry_the_level_as_access() {
    let levels = LevelServer::start("access-field").await;
    assert_eq!(levels.server.owner_diagram().await["access"], "admin");
    assert_eq!(levels.server.owner_list_item().await["access"], "admin");
    for level in ["view", "comment", "edit", "admin"] {
        levels.grant_to_member(level).await;
        assert_eq!(levels.member_level().await.as_deref(), Some(level));
    }
}

// AC: TM-03.3
#[tokio::test]
async fn tm_03_3_a_changed_level_answers_a_page_that_holds_the_diagram_with_the_new_one() {
    let levels = LevelServer::start("entity-tag").await;
    levels.grant_to_member("edit").await;
    let first = levels
        .member_sends(Method::GET, &diagram_path(), None)
        .await;
    let entity_tag = first.header(ETAG).expect("an entity tag").to_owned();
    let ask_again = async || {
        let request = Request::get(diagram_path())
            .header(
                COOKIE,
                format!("dbtablesketch_session={}", levels.server.member_token),
            )
            .header(IF_NONE_MATCH, &entity_tag)
            .body(Body::empty())
            .expect("the request is valid");
        levels.server.send_request(request).await
    };
    assert_eq!(ask_again().await.status, StatusCode::NOT_MODIFIED);

    levels.grant_to_member("view").await;
    let changed = ask_again().await;
    assert_eq!(changed.status, StatusCode::OK);
    assert_eq!(changed.json()["access"], "view");
}

#[tokio::test]
async fn with_edit_a_person_changes_the_diagram_but_not_who_can_open_it() {
    let levels = LevelServer::start("edit").await;
    levels.server.make_public().await;
    let diagram_before = levels.server.owner_diagram().await;
    levels.grant_to_member("edit").await;

    let private_body = json!({ "visibility": "private" }).to_string();
    for (method, path, body) in [
        (Method::PUT, visibility_path(), Some(private_body.as_str())),
        (Method::POST, share_link_path(), None),
        (Method::DELETE, diagram_path(), None),
    ] {
        let case = format!("{method} {path}");
        let answer = levels.member_sends(method, &path, body).await;
        assert_forbidden(&answer, &case);
    }
    assert_eq!(levels.server.owner_diagram().await, diagram_before);

    assert_eq!(levels.member_saves(1).await.status, StatusCode::OK);
    assert_eq!(levels.stored_revision().await, 2);
}

#[tokio::test]
async fn with_view_a_person_stars_the_diagram_for_themselves_only() {
    let levels = LevelServer::start("view-star").await;
    levels.grant_to_member("view").await;

    let favorite_path = format!("{}/favorite", diagram_path());
    let answer = levels.member_sends(Method::PUT, &favorite_path, None).await;

    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    assert_eq!(levels.server.owner_list_item().await["is_favorite"], false);
    let starred_by = levels
        .server
        .database
        .text("SELECT user_id FROM diagram_favorites", &[])
        .await;
    assert_eq!(starred_by, MEMBER_USER_ID);
}

#[tokio::test]
async fn a_version_has_the_person_who_tagged_it_as_its_author() {
    let levels = LevelServer::start("version-author").await;
    levels.grant_to_member("edit").await;
    let body = json!({ "name": "Checked", "revision": 1 }).to_string();

    let tagged = levels
        .member_sends(Method::POST, &versions_path(), Some(&body))
        .await;

    assert_eq!(tagged.status, StatusCode::CREATED);
    let listed: Value = levels
        .member_sends(Method::GET, &versions_path(), None)
        .await
        .json();
    assert_eq!(listed[0]["author"], "Grace Hopper");
}

#[tokio::test]
async fn deleting_ones_own_version_needs_edit_and_another_persons_admin() {
    let levels = LevelServer::start("version-delete").await;
    let owners_version = levels.server.tag_version("Owner's", "", 1).await;
    levels.grant_to_member("edit").await;
    let body = json!({ "name": "Member's", "revision": 1 }).to_string();
    let tagged = levels
        .member_sends(Method::POST, &versions_path(), Some(&body))
        .await
        .json();
    let members_version = tagged["version_id"].as_str().expect("a version id");
    let owners_path = format!("{}/{owners_version}", versions_path());
    let members_path = format!("{}/{members_version}", versions_path());

    levels.grant_to_member("comment").await;
    let answer = levels
        .member_sends(Method::DELETE, &members_path, None)
        .await;
    assert_forbidden(&answer, "one's own with comment");

    levels.grant_to_member("edit").await;
    let answer = levels
        .member_sends(Method::DELETE, &owners_path, None)
        .await;
    assert_forbidden(&answer, "another person's with edit");
    levels
        .change(
            "UPDATE diagram_versions SET author_user_id = NULL WHERE id = ?",
            &[&owners_version],
        )
        .await;
    let answer = levels
        .member_sends(Method::DELETE, &owners_path, None)
        .await;
    assert_forbidden(&answer, "one without an author with edit");
    assert_eq!(levels.version_count().await, 2);

    let answer = levels
        .member_sends(Method::DELETE, &members_path, None)
        .await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT, "one's own with edit");
    levels.grant_to_member("admin").await;
    let answer = levels
        .member_sends(Method::DELETE, &owners_path, None)
        .await;
    assert_eq!(
        answer.status,
        StatusCode::NO_CONTENT,
        "another's with admin"
    );
    assert_eq!(levels.version_count().await, 0);
}
