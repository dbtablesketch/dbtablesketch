//! Nobody learns from a public diagram or an embed that people discuss it (DS-07.1 to DS-07.3,
//! DS-07.5), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a text, a name, a token or
//! an id.

mod common;

use axum::body::Body;
use axum::http::header::{AUTHORIZATION, COOKIE, DATE, ETAG, IF_NONE_MATCH};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::access::route_rules::ROUTE_RULES;
use dbtablesketch_server::features::sharing::public_routes::{
    EMBEDDED_DIAGRAM_PATH, PUBLIC_ROUTES, PublicKey, PublicRoute, SHARE_IMAGE_PATH,
    SHARED_DIAGRAM_PATH, SHARED_VERSION_PATH, SHARED_VERSIONS_PATH,
};

use common::diagram_requests::RouteServer;
use common::discussion_steps::{discuss_library, discussion_count, start_discussing};
use common::embed_requests::issue_embed_token;
use common::sharing_server::{Answer, LIBRARY_ID, SharingServer, fake_png, session_token};
use common::user_requests::sign_in;
use common::valid_password;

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
struct PublicRequest {
    /// The path with the names of its ids, for the messages.
    path_name: &'static str,
    path: String,
    embed_token: Option<String>,
}

/// The public library with a share image and a version, a guest who can comment on it, and a
/// stranger.
struct PublicLibrary {
    server: SharingServer,
    share_id: String,
    version_id: String,
    embed_token: String,
    stranger_token: String,
}

impl PublicLibrary {
    async fn start(test_name: &str) -> Self {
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
    fn requests(&self) -> Vec<PublicRequest> {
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
    async fn answer(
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
    async fn signed_out_answers(&self) -> Vec<Answer> {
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
            &[STRANGER_EMAIL, common::team_server::MEMBER_USER_ID],
        )
        .await;
    let signed_in = sign_in(server, STRANGER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.status, StatusCode::OK);
    session_token(&signed_in)
}

// AC: DS-07.1
#[tokio::test]
async fn ds_07_1_discussions_change_no_byte_of_any_public_answer() {
    let library = PublicLibrary::start("unchanged").await;
    let answers_before = library.signed_out_answers().await;

    // Five threads, a reply and a resolve. The mention of DS-07.1 joins them in `discuss_library`
    // once people can be mentioned (discussions-live-and-mails).
    discuss_library(&library.server).await;

    let answers_after = library.signed_out_answers().await;
    let requests = library.requests();
    assert_eq!(answers_before.len(), requests.len());
    for ((request, before), after) in requests.iter().zip(&answers_before).zip(&answers_after) {
        let case = request.path_name;
        assert!(after.headers == before.headers, "{case}: the headers");
        assert!(after.body == before.body, "{case}: the body");
    }
}

// AC: DS-07.2
#[tokio::test]
async fn ds_07_2_everybody_gets_the_answers_of_a_signed_out_visitor() {
    let library = PublicLibrary::start("sessions").await;
    discuss_library(&library.server).await;
    let sessions = [
        ("a stranger", &library.stranger_token),
        ("a guest", &library.server.member_token),
        ("the owner", &library.server.owner_token),
    ];
    let signed_out_answers = library.signed_out_answers().await;
    for (request, signed_out) in library.requests().iter().zip(&signed_out_answers) {
        for (who, session_token) in sessions {
            let signed_in = library.answer(request, Some(session_token), None).await;
            assert!(signed_in == *signed_out, "{}: {who}", request.path_name);
        }
    }
}

// AC: DS-07.3
#[tokio::test]
async fn ds_07_3_no_discussion_route_of_a_public_diagram_tells_whether_it_has_threads() {
    // The member has two threads there to ask for, and no level.
    let route_server = RouteServer::start_public("discussions-public").await;
    let server = &route_server.server;
    let share_id = server
        .database
        .text("SELECT share_id FROM diagrams WHERE id = ?", &[LIBRARY_ID])
        .await;
    let discussion_rules: Vec<_> = ROUTE_RULES
        .iter()
        .filter(|rule| rule.path.starts_with("/discussions"))
        .collect();
    assert!(!discussion_rules.is_empty());

    let mut signed_out_answers = Vec::new();
    let mut not_found_answers = Vec::new();
    for has_threads in [true, false] {
        if !has_threads {
            for sql in [
                "DELETE FROM discussion_threads",
                "UPDATE diagrams SET discussion_count = 0",
            ] {
                server.database.execute(sql, &[]).await;
            }
        }
        for rule in &discussion_rules {
            let case = format!("{} {}, threads: {has_threads}", rule.method, rule.path);
            for diagram_id in [LIBRARY_ID, share_id.as_str()] {
                let signed_out = route_server.send(rule, diagram_id, "no-session").await;
                assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED, "{case}");
                assert_eq!(signed_out.error_code(), "unauthenticated", "{case}");
                signed_out_answers.push((case.clone(), signed_out));
            }
            for (diagram_id, session_token) in [
                (LIBRARY_ID, &server.member_token),
                (share_id.as_str(), &server.member_token),
                // A share id is no diagram's id for the owner either.
                (share_id.as_str(), &server.owner_token),
            ] {
                let not_found = route_server.send(rule, diagram_id, session_token).await;
                assert_eq!(not_found.status, StatusCode::NOT_FOUND, "{case}");
                assert_eq!(not_found.error_code(), "not_found", "{case}");
                not_found_answers.push((case.clone(), not_found));
            }
        }
    }
    for answers in [&signed_out_answers, &not_found_answers] {
        let (_, first_answer) = &answers[0];
        for (case, answer) in answers {
            assert!(answer.headers == first_answer.headers, "{case}: headers");
            assert!(answer.body == first_answer.body, "{case}: body");
        }
    }
}

// AC: DS-07.5
#[tokio::test]
async fn ds_07_5_a_held_answer_is_still_the_newest_one_after_a_thread() {
    let library = PublicLibrary::start("held").await;
    let mut held_answers = Vec::new();
    for request in library.requests() {
        let answer = library.answer(&request, None, None).await;
        if let Some(entity_tag) = answer.header(ETAG).map(str::to_owned) {
            let not_modified = library.answer(&request, None, Some(&entity_tag)).await;
            held_answers.push((request, entity_tag, not_modified));
        }
    }
    let held_paths: Vec<_> = held_answers
        .iter()
        .map(|(request, _, _)| request.path_name)
        .collect();
    assert_eq!(
        held_paths,
        [
            SHARED_DIAGRAM_PATH,
            SHARE_IMAGE_PATH,
            SHARED_VERSION_PATH,
            EMBEDDED_DIAGRAM_PATH
        ]
    );

    discuss_library(&library.server).await;
    assert!(discussion_count(&library.server).await > 0);

    for (request, entity_tag, before) in &held_answers {
        let case = request.path_name;
        let after = library.answer(request, None, Some(entity_tag)).await;
        assert_eq!(after.status, StatusCode::NOT_MODIFIED, "{case}");
        assert!(after.body.is_empty(), "{case}");
        assert!(after == *before, "{case}");
    }
}
