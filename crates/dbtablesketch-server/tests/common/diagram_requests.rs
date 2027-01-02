//! A request for every line of the diagrams' table of routes, and the server they are sent to: the
//! library in a team, with something for every route to find.

use axum::body::Body;
use axum::http::header::{AUTHORIZATION, CONTENT_TYPE, COOKIE};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::access::route_rules::{
    DIAGRAM_PATH, ROUTE_RULES, RightsRow, RouteRule,
};
use dbtablesketch_server::features::assistant::settings::GivenAssistantSettings;
use serde_json::json;

use super::discussion_steps::{
    insert_thread, message_body, numbered_id, owner_user_id, thread_body,
};
use super::proposal_steps::{apply_body, digest_on};
use super::sharing_server::{
    Answer, FAKE_WEBP, LIBRARY_DOCUMENT, LIBRARY_ID, SharingServer, fake_png, own_page_request,
};
use super::team_server::MEMBER_USER_ID;
use super::v1_proposals::{STORED_PATCH, add_proposal_sent_by};

/// A diagram id nobody has.
pub const MISSING_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

/// A second diagram of the team, for the test that needs one.
pub const OTHER_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000fc";

/// The host of the provider of [`RouteServer`], which answers without a network.
const ASSISTANT_HOST: &str = "assistant.example.com";

/// The number of the id of the member's discussion of the library, and of its one message.
const MEMBERS_THREAD_NUMBER: u64 = 0xd0;

/// The number of the id of the owner's discussion of the library, and of its one message.
const OWNERS_THREAD_NUMBER: u64 = 0xd8;

/// The number of the id of the member's open proposal for the library.
const MEMBERS_PROPOSAL_NUMBER: u64 = 0xe0;

/// The number of the id of the owner's open proposal for the library.
const OWNERS_PROPOSAL_NUMBER: u64 = 0xe8;

/// The library of the server's owner, in a team, with something for every route to find: a thumbnail, the
/// member's star, a version of the owner's and one of the member's, a discussion and a proposal of each, and
/// an assistant.
pub struct RouteServer {
    pub server: SharingServer,
    pub owners_version_id: String,
    pub members_version_id: String,
}

/// A request that the row's level is allowed to make, and what it then answers.
pub struct ExampleRequest {
    /// The query with its `?`, empty for none.
    pub query: &'static str,
    pub content_type: Option<&'static str>,
    pub body: Vec<u8>,
    pub allowed_status: StatusCode,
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
pub fn example_request(rule: &RouteRule, diagram_id: &str) -> ExampleRequest {
    match (rule.method.as_str(), rule.path) {
        (
            "GET",
            ""
            | "/thumbnail"
            | "/versions"
            | "/versions/{version_id}"
            | "/access"
            | "/place"
            | "/discussions"
            | "/discussions/summary"
            | "/discussions/people"
            | "/discussions/{thread_id}"
            | "/proposals"
            | "/proposals/{proposal_id}",
        ) => ExampleRequest::without_body(StatusCode::OK),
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
        ("PUT", "/folder") => ExampleRequest::with_body(
            "application/json",
            json!({ "folder_id": "drafts" }).to_string(),
            StatusCode::NO_CONTENT,
        ),
        // Out of the team, to the diagrams of whoever sends it.
        ("PUT", "/place") => ExampleRequest::with_body(
            "application/json",
            json!({ "team_id": null }).to_string(),
            StatusCode::NO_CONTENT,
        ),
        ("PUT", "/thumbnail") => {
            ExampleRequest::with_body("image/webp", FAKE_WEBP, StatusCode::NO_CONTENT)
                .with_query("?revision=1")
        }
        ("POST", "/versions") => ExampleRequest::with_body(
            "application/json",
            json!({ "name": "Checked", "revision": 1 }).to_string(),
            StatusCode::CREATED,
        ),
        ("POST", "/discussions") => ExampleRequest::with_body(
            "application/json",
            thread_body(
                &numbered_id(0xd1),
                &numbered_id(0xd2),
                &json!({ "kind": "diagram" }),
                "Is this complete?",
            ),
            StatusCode::CREATED,
        ),
        ("POST", "/discussions/{thread_id}/messages") => ExampleRequest::with_body(
            "application/json",
            message_body(&numbered_id(0xd3), "Not yet."),
            StatusCode::CREATED,
        ),
        ("PUT", "/discussions/read") => ExampleRequest::with_body(
            "application/json",
            json!({ "discussion_count": 1 }).to_string(),
            StatusCode::NO_CONTENT,
        ),
        ("PUT", "/discussions/{thread_id}/messages/{message_id}") => ExampleRequest::with_body(
            "application/json",
            json!({ "text": "Is this complete now?" }).to_string(),
            StatusCode::OK,
        ),
        (
            "DELETE",
            "/discussions/{thread_id}" | "/discussions/{thread_id}/messages/{message_id}",
        ) => ExampleRequest::without_body(StatusCode::NO_CONTENT),
        ("DELETE", "/proposals/{proposal_id}") => {
            ExampleRequest::without_body(StatusCode::NO_CONTENT)
        }
        // Of the library as it is before any request.
        ("POST", "/proposals/{proposal_id}/apply") => ExampleRequest::with_body(
            "application/json",
            apply_body(
                &numbered_id(0xe1),
                &digest_on(LIBRARY_DOCUMENT, STORED_PATCH),
            )
            .to_string(),
            StatusCode::OK,
        ),
        ("POST", "/proposals/{proposal_id}/decline") => ExampleRequest::with_body(
            "application/json",
            json!({ "reason": "Not this year." }).to_string(),
            StatusCode::OK,
        ),
        // Open already, which it stays.
        ("POST", "/proposals/{proposal_id}/reopen") => ExampleRequest::without_body(StatusCode::OK),
        ("PUT", "/discussions/{thread_id}/status") => ExampleRequest::with_body(
            "application/json",
            json!({ "status": "resolved" }).to_string(),
            StatusCode::OK,
        ),
        ("PUT", "/discussions/{thread_id}/anchor") => ExampleRequest::with_body(
            "application/json",
            json!({ "anchor": { "kind": "table", "id": "books" } }).to_string(),
            StatusCode::OK,
        ),
        // The one message of the member's discussion has its id.
        ("PUT", "/discussions/{thread_id}/read") => ExampleRequest::with_body(
            "application/json",
            json!({ "message_id": numbered_id(MEMBERS_THREAD_NUMBER) }).to_string(),
            StatusCode::NO_CONTENT,
        ),
        ("PUT", "/visibility") => ExampleRequest::with_body(
            "application/json",
            json!({ "visibility": "private" }).to_string(),
            StatusCode::OK,
        ),
        ("POST", "/share-link") => ExampleRequest::without_body(StatusCode::OK),
        ("POST", "/embed-tokens") => ExampleRequest::without_body(StatusCode::CREATED),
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
        ("POST", "/invitations/{invitation_id}/send-again") => {
            ExampleRequest::without_body(StatusCode::OK)
        }
        ("DELETE", "/invitations/{invitation_id}") => {
            ExampleRequest::without_body(StatusCode::NO_CONTENT)
        }
        ("POST", "/assistant/answers") => ExampleRequest::with_body(
            "application/json",
            json!({
                "provider_host": ASSISTANT_HOST,
                "revision": 1,
                "messages": [{ "author": "person", "text": "Which tables are there?" }],
            })
            .to_string(),
            StatusCode::OK,
        ),
        (method, path) => panic!("add a request for {method} {DIAGRAM_PATH}{path} to this test"),
    }
}

impl RouteServer {
    /// The id of the team the library is in.
    pub const TEAM_ID: &'static str = "team";

    /// A server whose diagram is public, so each request can be done by whoever has the level.
    pub async fn start_public(test_name: &str) -> Self {
        let route_server = Self::start_private(test_name).await;
        route_server.server.make_public().await;
        route_server
    }

    pub async fn start_private(test_name: &str) -> Self {
        let mut server = SharingServer::start(&format!("route-levels-{test_name}")).await;
        // While it is off its route is one nobody has, whatever the level (AI-01.4).
        server.given_assistant_settings = GivenAssistantSettings {
            address: Some(format!("https://{ASSISTANT_HOST}/v1")),
            model: Some("example-model".to_owned()),
            ..GivenAssistantSettings::default()
        };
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
        for (thread_number, proposal_number, user_id) in [
            (
                MEMBERS_THREAD_NUMBER,
                MEMBERS_PROPOSAL_NUMBER,
                MEMBER_USER_ID,
            ),
            (
                OWNERS_THREAD_NUMBER,
                OWNERS_PROPOSAL_NUMBER,
                &owner_user_id(&server).await,
            ),
        ] {
            insert_thread(database, &numbered_id(thread_number), LIBRARY_ID, user_id).await;
            add_proposal_sent_by(&server, &numbered_id(proposal_number), user_id).await;
        }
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
    /// view it, a folder and a pending invitation to it. The member who sends the requests is not in the team.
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
            "INSERT INTO folders (id, team_id, name) VALUES ('drafts', 'team', 'Drafts')",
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
    pub async fn join_team(&self) {
        self.join_team_as("member").await;
    }

    async fn join_team_as(&self, role: &str) {
        self.server
            .database
            .execute(
                "INSERT INTO team_members (team_id, user_id, role) VALUES ('team', ?, ?)",
                &[MEMBER_USER_ID, role],
            )
            .await;
    }

    /// Adds a second diagram to the team, a copy of the library on which the member has admin.
    pub async fn add_diagram_the_member_administers(&self) {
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
    pub async fn grant(&self, level: AccessLevel) {
        self.server
            .database
            .execute(
                "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
                &[LIBRARY_ID, MEMBER_USER_ID, level.as_str()],
            )
            .await;
    }

    /// Gives the member this level and, for a move out of the team, the role it needs beside the level
    /// admin (row A5).
    pub async fn grant_for(&self, rule: &RouteRule, level: AccessLevel) {
        self.grant(level).await;
        if rule.row == RightsRow::MoveOut && level == AccessLevel::Admin {
            self.join_team_as("admin").await;
        }
    }

    /// The rule's example request for this diagram. Where the row is about another person's
    /// version, discussion, message or proposal, the request names the owner's, otherwise the member's own.
    pub async fn send(&self, rule: &RouteRule, diagram_id: &str, session_token: &str) -> Answer {
        let request = self.request(rule, diagram_id, session_token);
        self.server.send_request(request).await
    }

    /// The same request with an API token and no session.
    pub async fn send_with_api_token(
        &self,
        rule: &RouteRule,
        diagram_id: &str,
        api_token: &str,
    ) -> Answer {
        let mut request = self.request(rule, diagram_id, "no-session");
        request.headers_mut().remove(COOKIE);
        let authorization = format!("Bearer {api_token}");
        let authorization = authorization.parse().expect("the token is a header");
        request.headers_mut().insert(AUTHORIZATION, authorization);
        self.server.send_request(request).await
    }

    fn request(&self, rule: &RouteRule, diagram_id: &str, session_token: &str) -> Request<Body> {
        let example = example_request(rule, diagram_id);
        let version_id = if rule.row == RightsRow::Administer {
            &self.owners_version_id
        } else {
            &self.members_version_id
        };
        let is_about_the_owners = rule.method == Method::DELETE && rule.row == RightsRow::Change;
        // The one message of each discussion has its id.
        let thread_id = numbered_id(if is_about_the_owners {
            OWNERS_THREAD_NUMBER
        } else {
            MEMBERS_THREAD_NUMBER
        });
        let proposal_id = numbered_id(if is_about_the_owners {
            OWNERS_PROPOSAL_NUMBER
        } else {
            MEMBERS_PROPOSAL_NUMBER
        });
        let path = format!("/api{DIAGRAM_PATH}{}{}", rule.path, example.query)
            .replace("{diagram_id}", diagram_id)
            .replace("{version_id}", version_id)
            .replace("{thread_id}", &thread_id)
            .replace("{message_id}", &thread_id)
            .replace("{proposal_id}", &proposal_id)
            .replace("{user_id}", "colleague")
            .replace("{group_id}", "readers")
            .replace("{invitation_id}", "pending");
        assert!(!path.contains('{'), "fill in every id of {path}");
        let mut request = own_page_request(&path, session_token).method(rule.method.clone());
        if let Some(content_type) = example.content_type {
            request = request.header(CONTENT_TYPE, content_type);
        }
        request
            .body(Body::from(example.body))
            .expect("the request is valid")
    }

    pub async fn member_sends(&self, rule: &RouteRule, diagram_id: &str) -> Answer {
        self.send(rule, diagram_id, &self.server.member_token).await
    }
}
