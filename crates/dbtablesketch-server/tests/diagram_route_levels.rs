//! Every route below one diagram, sent with each of the five levels (TM-03.1) and by people who have
//! no part in the diagram (TM-03.7), over the real router and a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The routes come from the router's own table,
//! `ROUTE_RULES`; a line there without a request here fails every test of this file.

mod common;

use axum::body::Body;
use axum::http::header::CONTENT_TYPE;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::{AccessLevel, LEVEL_TOO_LOW_MESSAGE};
use dbtablesketch_server::features::access::route_rules::{
    DIAGRAM_PATH, ROUTE_RULES, RightsRow, RouteRule,
};
use dbtablesketch_server::features::diagrams::service::DIAGRAM_NOT_FOUND_MESSAGE;
use serde_json::json;

use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer, fake_png, own_page_request,
};

/// The person who sends the requests: signed in, and not the diagram's owner.
const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// A diagram id nobody has.
const MISSING_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

/// A second diagram of the team, for the test that needs one.
const OTHER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000fc";

/// The library of the server's owner, in a team, with something for every route to find: a thumbnail, the
/// member's star, a version of the owner's and one of the member's.
struct RouteServer {
    server: SharingServer,
    owners_version_id: String,
    members_version_id: String,
}

/// A request that the row's level is allowed to make, and what it then answers.
struct ExampleRequest {
    /// The query with its `?`, empty for none.
    query: &'static str,
    content_type: Option<&'static str>,
    body: Vec<u8>,
    allowed_status: StatusCode,
}

impl ExampleRequest {
    fn without_body(allowed_status: StatusCode) -> Self {
        Self {
            query: "",
            content_type: None,
            body: Vec::new(),
            allowed_status,
        }
    }

    fn with_body(
        content_type: &'static str,
        body: impl Into<Vec<u8>>,
        allowed_status: StatusCode,
    ) -> Self {
        Self {
            query: "",
            content_type: Some(content_type),
            body: body.into(),
            allowed_status,
        }
    }

    fn with_query(self, query: &'static str) -> Self {
        Self { query, ..self }
    }
}

/// A valid request to this diagram for each line of the table. A new line needs one here.
fn example_request(rule: &RouteRule, diagram_id: &str) -> ExampleRequest {
    match (rule.method.as_str(), rule.path) {
        ("GET", "" | "/thumbnail" | "/versions" | "/versions/{version_id}" | "/access") => {
            ExampleRequest::without_body(StatusCode::OK)
        }
        // Past the level, and no WebSocket: `live_connection.rs` opens real ones (RT-04.1).
        ("GET", "/live") => ExampleRequest::without_body(StatusCode::UPGRADE_REQUIRED),
        // A document with another id than the path's is refused before the level is asked.
        ("PUT", "") => ExampleRequest::with_body(
            "application/json",
            LIBRARY_DOCUMENT.replace(LIBRARY_ID, diagram_id),
            StatusCode::OK,
        )
        .with_query("?base_revision=1"),
        ("DELETE", "" | "/versions/{version_id}") | ("PUT" | "DELETE", "/favorite") => {
            ExampleRequest::without_body(StatusCode::NO_CONTENT)
        }
        ("PUT", "/thumbnail") => {
            ExampleRequest::with_body("image/webp", "another image", StatusCode::NO_CONTENT)
                .with_query("?revision=1")
        }
        ("POST", "/versions") => ExampleRequest::with_body(
            "application/json",
            json!({ "name": "Checked", "revision": 1 }).to_string(),
            StatusCode::CREATED,
        ),
        ("PUT", "/visibility") => ExampleRequest::with_body(
            "application/json",
            json!({ "visibility": "private" }).to_string(),
            StatusCode::OK,
        ),
        ("POST", "/share-link") => ExampleRequest::without_body(StatusCode::OK),
        ("PUT", "/share-image") => {
            ExampleRequest::with_body("image/png", fake_png(64, 1), StatusCode::NO_CONTENT)
                .with_query("?revision=1")
        }
        ("PUT", "/access/users/{user_id}" | "/access/groups/{group_id}") => {
            ExampleRequest::with_body(
                "application/json",
                json!({ "level": "comment" }).to_string(),
                StatusCode::OK,
            )
        }
        // The member who sends the requests is not in the team, so with a level they are a guest.
        ("DELETE", "/access/me" | "/access/users/{user_id}" | "/access/groups/{group_id}") => {
            ExampleRequest::without_body(StatusCode::NO_CONTENT)
        }
        ("POST", "/invitations") => ExampleRequest::with_body(
            "application/json",
            json!({ "email": "guest@example.com", "level": "view" }).to_string(),
            StatusCode::CREATED,
        ),
        ("DELETE", "/invitations/{invitation_id}") => {
            ExampleRequest::without_body(StatusCode::NO_CONTENT)
        }
        (method, path) => panic!("add a request for {method} {DIAGRAM_PATH}{path} to this test"),
    }
}

impl RouteServer {
    /// A server whose diagram is public, so each request can be done by whoever has the level.
    async fn start_public(test_name: &str) -> Self {
        let route_server = Self::start_private(test_name).await;
        route_server.server.make_public().await;
        route_server
    }

    async fn start_private(test_name: &str) -> Self {
        let server = SharingServer::start(&format!("route-levels-{test_name}")).await;
        let owners_version_id = server.tag_version("Owner's", "", 1).await;
        let members_version_id = server.tag_version("Member's", "", 1).await;
        let database = &server.database;
        database
            .execute(
                "UPDATE diagram_versions SET author_user_id = ? WHERE id = ?",
                &[MEMBER_USER_ID, &members_version_id],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_favorites (diagram_id, user_id, created_at) \
                 VALUES (?, ?, '2026-12-13T09:30:00Z')",
                &[LIBRARY_ID, MEMBER_USER_ID],
            )
            .await;
        let route_server = Self {
            server,
            owners_version_id,
            members_version_id,
        };
        let thumbnail_rule = ROUTE_RULES
            .iter()
            .find(|rule| rule.method == Method::PUT && rule.path == "/thumbnail")
            .expect("the thumbnail has an upload");
        let uploaded = route_server
            .send(thumbnail_rule, LIBRARY_ID, &route_server.server.owner_token)
            .await;
        assert_eq!(uploaded.status, StatusCode::NO_CONTENT);
        route_server.move_into_a_team().await;
        route_server
    }

    /// Puts the library into a team of its owner, with a colleague and a user group that both can
    /// view it and a pending invitation to it. The member who sends the requests is not in the team.
    async fn move_into_a_team(&self) {
        let database = &self.server.database;
        for sql in [
            "INSERT INTO teams (id, name) VALUES ('team', 'Shop')",
            "INSERT INTO team_members (team_id, user_id, role) \
             SELECT 'team', owner_user_id, 'owner' FROM diagrams",
            "UPDATE diagrams SET team_id = 'team', owner_user_id = NULL",
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES ('colleague', 'Mary Shaw', 'mary@example.com', 'unused', 'member', \
             '2026-12-13T09:30:00Z', '2026-12-13T09:30:00Z')",
            "INSERT INTO team_members (team_id, user_id, role) \
             VALUES ('team', 'colleague', 'member')",
            "INSERT INTO user_groups (id, team_id, name, is_everyone) \
             VALUES ('readers', 'team', 'Readers', FALSE)",
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) \
             SELECT id, 'colleague', 'view' FROM diagrams",
            "INSERT INTO diagram_group_grants (diagram_id, group_id, level) \
             SELECT id, 'readers', 'view' FROM diagrams",
            "INSERT INTO invitations \
             (id, token_hash, email, invited_by, expires_at, diagram_id, level) \
             SELECT 'pending', 'hash', 'new@example.com', team_members.user_id, \
             '2026-12-20T09:30:00Z', diagrams.id, 'view' FROM diagrams \
             JOIN team_members ON team_members.team_id = diagrams.team_id \
             WHERE team_members.role = 'owner'",
        ] {
            database.execute(sql, &[]).await;
        }
    }

    /// Makes the member who sends the requests a plain member of the team.
    async fn join_team(&self) {
        self.server
            .database
            .execute(
                "INSERT INTO team_members (team_id, user_id, role) VALUES ('team', ?, 'member')",
                &[MEMBER_USER_ID],
            )
            .await;
    }

    /// Adds a second diagram to the team, a copy of the library on which the member has admin.
    async fn add_diagram_the_member_administers(&self) {
        let database = &self.server.database;
        database
            .execute(
                "INSERT INTO diagrams (id, team_id, revision, name, description, dialect, \
                 table_count, created_at, updated_at) \
                 SELECT ?, team_id, revision, name, description, dialect, table_count, \
                 created_at, updated_at FROM diagrams",
                &[OTHER_DIAGRAM_ID],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_documents (diagram_id, revision, document) \
                 SELECT ?, revision, document FROM diagram_documents",
                &[OTHER_DIAGRAM_ID],
            )
            .await;
        database
            .execute(
                "INSERT INTO diagram_user_grants (diagram_id, user_id, level) \
                 VALUES (?, ?, 'admin')",
                &[OTHER_DIAGRAM_ID, MEMBER_USER_ID],
            )
            .await;
        let answer = self
            .server
            .send(
                Method::GET,
                &format!("/api/diagrams/{OTHER_DIAGRAM_ID}/access"),
                None,
                Some(&self.server.member_token),
            )
            .await;
        assert_eq!(answer.status, StatusCode::OK);
    }

    /// Gives the member this level by a direct grant.
    async fn grant(&self, level: AccessLevel) {
        self.server
            .database
            .execute(
                "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
                &[LIBRARY_ID, MEMBER_USER_ID, level.as_str()],
            )
            .await;
    }

    /// The rule's example request for this diagram. Where the row is about another person's
    /// version, the request names the owner's, otherwise the member's own.
    async fn send(&self, rule: &RouteRule, diagram_id: &str, session_token: &str) -> Answer {
        let example = example_request(rule, diagram_id);
        let version_id = if rule.row == RightsRow::Administer {
            &self.owners_version_id
        } else {
            &self.members_version_id
        };
        let path = format!("/api{DIAGRAM_PATH}{}{}", rule.path, example.query)
            .replace("{diagram_id}", diagram_id)
            .replace("{version_id}", version_id)
            .replace("{user_id}", "colleague")
            .replace("{group_id}", "readers")
            .replace("{invitation_id}", "pending");
        assert!(!path.contains('{'), "fill in every id of {path}");
        let mut request = own_page_request(&path, session_token).method(rule.method.clone());
        if let Some(content_type) = example.content_type {
            request = request.header(CONTENT_TYPE, content_type);
        }
        let request = request
            .body(Body::from(example.body))
            .expect("the request is valid");
        self.server.send_request(request).await
    }

    async fn member_sends(&self, rule: &RouteRule, diagram_id: &str) -> Answer {
        self.send(rule, diagram_id, &self.server.member_token).await
    }

    /// The member's request is refused and leaves every table as it was.
    async fn assert_refused_without_a_change(&self, rule: &RouteRule, level: Option<AccessLevel>) {
        let case = case_name(rule, level);
        let contents_before = self.server.database.contents().await;

        let answer = self.member_sends(rule, LIBRARY_ID).await;

        if level.is_some() {
            assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
            assert_eq!(
                answer.json(),
                json!({ "error": { "code": "forbidden", "message": LEVEL_TOO_LOW_MESSAGE } }),
                "{case}"
            );
        } else {
            assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
            assert_eq!(
                answer.json(),
                json!({ "error": { "code": "not_found", "message": DIAGRAM_NOT_FOUND_MESSAGE } }),
                "{case}"
            );
            // Status, headers and every byte of the body.
            let missing_answer = self.member_sends(rule, MISSING_DIAGRAM_ID).await;
            assert_eq!(answer, missing_answer, "{case}");
        }
        let contents_after = self.server.database.contents().await;
        for (table_name, rows_before) in &contents_before {
            assert!(
                contents_after.get(table_name) == Some(rows_before),
                "{case} changed the table {table_name}"
            );
        }
    }
}

fn case_name(rule: &RouteRule, level: Option<AccessLevel>) -> String {
    let level_name = level.map_or("no level", AccessLevel::as_str);
    format!(
        "{} {DIAGRAM_PATH}{} ({:?}) with {level_name}",
        rule.method, rule.path, rule.row
    )
}

/// Sends every line of the table with this level: refused below the row's level, done from it on.
/// Refused requests share a server, since they change nothing; each other one has its own.
async fn check_every_route_with(level: AccessLevel) {
    let refusing_server = RouteServer::start_public(&format!("{}-refused", level.as_str())).await;
    refusing_server.grant(level).await;
    for rule in ROUTE_RULES {
        if level < rule.row.needed_level() {
            refusing_server
                .assert_refused_without_a_change(rule, Some(level))
                .await;
            continue;
        }
        let allowing_server =
            RouteServer::start_public(&format!("{}-allowed", level.as_str())).await;
        allowing_server.grant(level).await;
        let answer = allowing_server.member_sends(rule, LIBRARY_ID).await;
        assert_eq!(
            answer.status,
            example_request(rule, LIBRARY_ID).allowed_status,
            "{}",
            case_name(rule, Some(level))
        );
    }
}

/// Every line of the table answers the member as a diagram that does not exist.
async fn check_every_route_is_missing_on(route_server: &RouteServer) {
    for rule in ROUTE_RULES {
        route_server
            .assert_refused_without_a_change(rule, None)
            .await;
    }
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_without_a_level_every_route_answers_as_for_an_unknown_id() {
    let route_server = RouteServer::start_private("none").await;
    check_every_route_is_missing_on(&route_server).await;
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_with_view_every_route_answers_as_its_row_says() {
    check_every_route_with(AccessLevel::View).await;
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_with_comment_every_route_answers_as_its_row_says() {
    check_every_route_with(AccessLevel::Comment).await;
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_with_edit_every_route_answers_as_its_row_says() {
    check_every_route_with(AccessLevel::Edit).await;
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_with_admin_every_route_answers_as_its_row_says() {
    check_every_route_with(AccessLevel::Admin).await;
}

// AC: TM-07.2
#[tokio::test]
async fn tm_07_2_a_member_with_an_admin_grant_does_all_of_row_a4_on_that_diagram() {
    for rule in ROUTE_RULES {
        if rule.row != RightsRow::Administer {
            continue;
        }
        let route_server = RouteServer::start_public("member-admin").await;
        route_server.join_team().await;
        route_server.grant(AccessLevel::Admin).await;
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        assert_eq!(
            answer.status,
            example_request(rule, LIBRARY_ID).allowed_status,
            "{}",
            case_name(rule, Some(AccessLevel::Admin))
        );
    }
}

// AC: TM-07.2
#[tokio::test]
async fn tm_07_2_admin_on_one_diagram_changes_nothing_on_another_the_member_can_view() {
    let route_server = RouteServer::start_public("another-diagram").await;
    route_server.join_team().await;
    route_server.add_diagram_the_member_administers().await;
    route_server.grant(AccessLevel::View).await;
    for rule in ROUTE_RULES {
        if [RightsRow::Change, RightsRow::Administer].contains(&rule.row) {
            route_server
                .assert_refused_without_a_change(rule, Some(AccessLevel::View))
                .await;
        }
    }
}

// AC: TM-03.7
#[tokio::test]
async fn tm_03_7_the_instance_admin_without_a_part_in_a_diagram_finds_it_on_no_route() {
    let route_server = RouteServer::start_private("instance-admin").await;
    route_server
        .server
        .database
        .execute(
            "UPDATE users SET role = 'admin' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    check_every_route_is_missing_on(&route_server).await;
}

// AC: TM-03.7
#[tokio::test]
async fn tm_03_7_a_public_diagram_is_missing_on_every_route_to_a_signed_in_stranger() {
    let route_server = RouteServer::start_public("public-stranger").await;
    check_every_route_is_missing_on(&route_server).await;
}

#[tokio::test]
async fn the_comparison_of_the_whole_database_sees_one_changed_column() {
    let route_server = RouteServer::start_private("comparison").await;
    let database = &route_server.server.database;
    let contents_before = database.contents().await;
    assert_eq!(contents_before["diagram_versions"].len(), 2);
    assert_eq!(database.contents().await, contents_before);

    database
        .execute(
            "UPDATE diagram_versions SET note = 'Changed' WHERE id = ?",
            &[&route_server.owners_version_id],
        )
        .await;

    let contents_after = database.contents().await;
    let changed_tables: Vec<&String> = contents_before
        .keys()
        .filter(|table_name| contents_after[*table_name] != contents_before[*table_name])
        .collect();
    assert_eq!(changed_tables, ["diagram_versions"]);
}
