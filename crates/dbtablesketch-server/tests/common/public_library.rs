//! A public diagram and every request a visitor can send about it, for the tests that nobody learns from it
//! what only the people of the diagram may know (DS-07, PR-01.5).

use axum::body::Body;
use axum::http::header::{AUTHORIZATION, COOKIE, DATE, IF_NONE_MATCH};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::sharing::public_routes::{
    EMBEDDED_DIAGRAM_PATH, PUBLIC_ROUTES, PublicKey, PublicRoute, SHARE_IMAGE_PATH,
    SHARED_DIAGRAM_PATH, SHARED_VERSION_PATH, SHARED_VERSIONS_PATH,
};

use super::discussion_steps::start_discussing;
use super::embed_requests::issue_embed_token;
use super::sharing_server::{Answer, LIBRARY_ID, SharingServer, fake_png, session_token};
use super::team_server::MEMBER_USER_ID;
use super::user_requests::sign_in;
use super::valid_password;

/// Somebody with an account and no level on the library.
const STRANGER_EMAIL: &str = "edith@example.com";

/// The pages below `/s/` and `/embed/`. The server answers them all with the app's page, so no table
/// has them.
const PUBLIC_PAGES: [&str; 8] = [
    "/s/{share_id}",
    "/s/{share_id}/docs",
    "/s/{share_id}/docs/books",
    "/s/{share_id}/versions/{version_id}",
    "/embed/{share_id}",
    "/embed/{share_id}/docs",
    "/embed/{share_id}/docs/books",
    "/embed/d/{diagram_id}",
];

/// A request a visitor can send without a session.
pub struct PublicRequest {
    /// The path with the names of its ids, for the messages.
    pub path_name: &'static str,
    path: String,
    embed_token: Option<String>,
}

/// The public library with a share image and a version, a guest who can comment on it, and a
/// stranger.
pub struct PublicLibrary {
    pub server: SharingServer,
    share_id: String,
    version_id: String,
    embed_token: String,
    pub stranger_token: String,
}

impl PublicLibrary {
    pub async fn start(test_name: &str) -> Self {
        let server = start_discussing(&format!("public-{test_name}"), AccessLevel::Comment).await;
        let share_id = server.make_public().await;
        let uploaded = server.upload_share_image(1, fake_png(2_000, 1)).await;
        assert_eq!(uploaded.status, StatusCode::NO_CONTENT);
        let version_id = server.tag_version("First", "", 1).await;
        let embed_token = issue_embed_token(&server, LIBRARY_ID, &server.member_token).await;
        let stranger_token = add_stranger(&server).await;
        Self {
            server,
            share_id,
            version_id,
            embed_token,
            stranger_token,
        }
    }

    /// The request of each line of the table and of each page. A new line needs one here.
    pub fn requests(&self) -> Vec<PublicRequest> {
        let api_requests = PUBLIC_ROUTES.iter().map(|route| self.api_request(route));
        let page_requests = PUBLIC_PAGES.iter().map(|page| PublicRequest {
            path_name: page,
            path: self.with_ids(page),
            embed_token: None,
        });
        api_requests.chain(page_requests).collect()
    }

    fn api_request(&self, route: &PublicRoute) -> PublicRequest {
        let is_known = route.method == Method::GET
            && [
                SHARED_DIAGRAM_PATH,
                SHARE_IMAGE_PATH,
                SHARED_VERSIONS_PATH,
                SHARED_VERSION_PATH,
                EMBEDDED_DIAGRAM_PATH,
            ]
            .contains(&route.path);
        assert!(
            is_known,
            "add a request for {} {} to this test",
            route.method, route.path
        );
        PublicRequest {
            path_name: route.path,
            path: format!("/api{}", self.with_ids(route.path)),
            embed_token: (route.row == PublicKey::EmbedToken).then(|| self.embed_token.clone()),
        }
    }

    fn with_ids(&self, path: &str) -> String {
        let path_with_ids = path
            .replace("{share_id}", &self.share_id)
            .replace("{version_id}", &self.version_id)
            .replace("{diagram_id}", LIBRARY_ID);
        assert!(!path_with_ids.contains('{'), "fill in every id of {path}");
        path_with_ids
    }

    /// What the request answers in this session, without the time the answer was made.
    pub async fn answer(
        &self,
        request: &PublicRequest,
        session_token: Option<&str>,
        held_entity_tag: Option<&str>,
    ) -> Answer {
        let mut builder = Request::get(&request.path);
        if let Some(embed_token) = &request.embed_token {
            builder = builder.header(AUTHORIZATION, format!("Bearer {embed_token}"));
        }
        if let Some(session_token) = session_token {
            builder = builder.header(COOKIE, format!("dbtablesketch_session={session_token}"));
        }
        if let Some(held_entity_tag) = held_entity_tag {
            builder = builder.header(IF_NONE_MATCH, held_entity_tag);
        }
        let sent = builder.body(Body::empty()).expect("the request is valid");
        let mut answer = self.server.send_request(sent).await;
        answer.headers.remove(DATE);
        answer
    }

    /// What each request answers without a session, all of them with something to show.
    pub async fn signed_out_answers(&self) -> Vec<Answer> {
        let mut answers = Vec::new();
        for request in self.requests() {
            let answer = self.answer(&request, None, None).await;
            assert_eq!(answer.status, StatusCode::OK, "{}", request.path_name);
            answers.push(answer);
        }
        answers
    }
}

/// Stores a third account with the member's password and answers its session token.
async fn add_stranger(server: &SharingServer) -> String {
    server
        .database
        .execute(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             SELECT 'stranger', 'Edith Clarke', CAST(? AS TEXT), password_hash, 'member', created_at, updated_at \
             FROM users WHERE id = ?",
            &[STRANGER_EMAIL, MEMBER_USER_ID],
        )
        .await;
    let signed_in = sign_in(server, STRANGER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.status, StatusCode::OK);
    session_token(&signed_in)
}
