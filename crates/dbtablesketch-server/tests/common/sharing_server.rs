//! A server with a diagram to share, for the sharing tests: its owner, another signed-in user, and the
//! requests both and a stranger send.

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, COOKIE, HOST, IF_NONE_MATCH, ORIGIN, SET_COOKIE};
use axum::http::{HeaderMap, Method, Request, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::after_answer::AfterAnswerTasks;
use dbtablesketch_server::features::api::request_limit::RequestLimiter;
use dbtablesketch_server::features::api_tokens::service::API_TOKEN_USE_CAPACITY;
use dbtablesketch_server::features::assistant::settings::GivenAssistantSettings;
use dbtablesketch_server::features::auth::password::PasswordHasher;
use dbtablesketch_server::features::auth::session_service::FAILED_SIGN_IN_EVENT_CAPACITY;
use dbtablesketch_server::features::auth::sign_in_limit::SignInLimiter;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use super::audit_log::clear_audit_events;
use super::openapi_answers::assert_described;
use super::recorded_access_changes::RecordedAccessChanges;
use super::word_reading_provider::WordReadingProvider;
use super::{
    CountingPasswordHasher, FixedClock, TestDatabase, fixture_assets, test_database, valid_password,
};

/// A small library diagram with seven tables.
pub const LIBRARY_DOCUMENT: &str = include_str!("../fixtures/library-seven-tables.dbts.json");

/// The library document's `id`.
pub const LIBRARY_ID: &str = "0193b8a0-0000-7000-8000-000000000701";

/// The owner's name and email, which no stranger's answer may hold.
pub const OWNER_NAME: &str = "Ada Lovelace";
pub const OWNER_EMAIL: &str = "ada@example.com";

/// The member the tests add beside the owner.
pub const MEMBER_EMAIL: &str = "grace@example.com";

/// A well-formed share id no diagram has.
pub const UNKNOWN_SHARE_ID: &str = "AAAAAAAAAAAAAAAAAAAAAA";

/// How long the last use of an API token may take to be stored.
const PATIENCE: Duration = Duration::from_secs(10);

/// What a request answered, its body read.
#[derive(Debug, PartialEq, Eq)]
pub struct Answer {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub body: Vec<u8>,
}

impl Answer {
    pub fn json(&self) -> Value {
        serde_json::from_slice(&self.body).expect("the body is JSON")
    }

    pub fn error_code(&self) -> String {
        self.json()["error"]["code"]
            .as_str()
            .expect("the answer has an error code")
            .to_owned()
    }

    pub fn header(&self, name: impl axum::http::header::AsHeaderName) -> Option<&str> {
        self.headers.get(name).and_then(|value| value.to_str().ok())
    }
}

/// What the router over `state` answers to the request. An answer of `/v1` that the API's description
/// does not have fails the test (AP-11.3).
pub async fn answer_of(state: AppState, request: Request<Body>) -> Answer {
    let method = request.method().clone();
    let path = request.uri().path().to_owned();
    let response: Response = build_router(state)
        .oneshot(request)
        .await
        .expect("the router always answers");
    let (parts, body) = response.into_parts();
    let answer = Answer {
        status: parts.status,
        headers: parts.headers,
        body: body
            .collect()
            .await
            .expect("the body is readable")
            .to_bytes()
            .to_vec(),
    };
    assert_described(&method, &path, &answer);
    answer
}

/// An API request, signed in when a session token is given.
pub fn request_for(
    method: Method,
    path: &str,
    body: Option<&str>,
    session_token: Option<&str>,
) -> Request<Body> {
    let mut request = Request::builder().method(method).uri(path);
    if let Some(session_token) = session_token {
        request = request.header(COOKIE, format!("dbtablesketch_session={session_token}"));
    }
    match body {
        Some(body) => request
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_owned())),
        None => request.body(Body::empty()),
    }
    .expect("the request is valid")
}

/// A signed-in `GET` that names the server's own page as its origin, which the live connection asks
/// for (RT-04.1).
pub fn own_page_request(path: &str, session_token: &str) -> axum::http::request::Builder {
    Request::builder()
        .uri(path)
        .header(HOST, "localhost")
        .header(ORIGIN, "http://localhost")
        .header(COOKIE, format!("dbtablesketch_session={session_token}"))
}

/// Sends a request to a server with the given state, for the test servers that build their own.
pub async fn send_to(
    state: AppState,
    method: Method,
    path: &str,
    body: Option<&str>,
    session_token: Option<&str>,
) -> Answer {
    answer_of(state, request_for(method, path, body, session_token)).await
}

/// A server over a fresh app database with a signed-in owner, who has the library diagram, and
/// another signed-in user.
pub struct SharingServer {
    pub database: TestDatabase,
    pub clock: Arc<FixedClock>,
    pub password_hasher: Arc<CountingPasswordHasher>,
    /// One limiter for every request, as one running server has.
    pub sign_in_limiter: Arc<SignInLimiter>,
    /// Shared by every request too, or an event would end with the request it comes from.
    pub failed_sign_in_events: Arc<AfterAnswerTasks>,
    /// Shared for the same reason.
    pub api_token_uses: Arc<AfterAnswerTasks>,
    /// Shared for the same reason.
    pub api_request_limiter: Arc<RequestLimiter>,
    /// What the requests told the open connections, of which this server has none.
    pub access_changes: Arc<RecordedAccessChanges>,
    /// The assistant's settings of the environment, which leave it off at first. Its provider needs no
    /// network.
    pub given_assistant_settings: GivenAssistantSettings,
    pub owner_token: String,
    pub member_token: String,
}

impl SharingServer {
    pub async fn start(test_name: &str) -> Self {
        let mut server = Self {
            database: test_database(&format!("sharing-{test_name}")).await,
            clock: Arc::new(FixedClock::default()),
            password_hasher: Arc::new(CountingPasswordHasher::default()),
            sign_in_limiter: Arc::new(SignInLimiter::default()),
            failed_sign_in_events: Arc::new(AfterAnswerTasks::new(FAILED_SIGN_IN_EVENT_CAPACITY)),
            api_token_uses: Arc::new(AfterAnswerTasks::new(API_TOKEN_USE_CAPACITY)),
            api_request_limiter: Arc::new(RequestLimiter::default()),
            access_changes: Arc::new(RecordedAccessChanges::default()),
            given_assistant_settings: GivenAssistantSettings::default(),
            owner_token: String::new(),
            member_token: String::new(),
        };
        server.owner_token = server.set_up_owner().await;
        server.member_token = server.add_signed_in_member().await;
        let created = server
            .send(
                Method::POST,
                "/api/diagrams",
                Some(LIBRARY_DOCUMENT),
                Some(&server.owner_token),
            )
            .await;
        assert_eq!(created.status, StatusCode::CREATED);
        // The accounts and the sign-in are only what the tests start from.
        clear_audit_events(&server.database).await;
        server
    }

    /// A new state over the database, as every request gets it.
    pub fn state(&self) -> AppState {
        AppState {
            assets: fixture_assets(),
            clock: self.clock.clone(),
            password_hasher: self.password_hasher.clone(),
            sign_in_limiter: self.sign_in_limiter.clone(),
            failed_sign_in_events: self.failed_sign_in_events.clone(),
            api_token_uses: self.api_token_uses.clone(),
            api_request_limiter: self.api_request_limiter.clone(),
            access_changes: self.access_changes.clone(),
            assistant_provider: Arc::new(WordReadingProvider),
            given_assistant_settings: Arc::new(self.given_assistant_settings.clone()),
            ..self.database.state()
        }
    }

    /// What the server answers, once the use of an API token is stored too.
    pub async fn send_request(&self, request: Request<Body>) -> Answer {
        let answer = answer_of(self.state(), request).await;
        self.settle_api_token_uses().await;
        answer
    }

    /// Waits until the last use of every API token is stored.
    pub async fn settle_api_token_uses(&self) {
        let started_at = Instant::now();
        while self.api_token_uses.task_count() > 0 {
            assert!(started_at.elapsed() < PATIENCE, "a use is never stored");
            tokio::time::sleep(Duration::from_millis(1)).await;
        }
    }

    pub async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<&str>,
        session_token: Option<&str>,
    ) -> Answer {
        self.send_request(request_for(method, path, body, session_token))
            .await
    }

    pub async fn set_up_owner(&self) -> String {
        let body = json!({
            "name": OWNER_NAME,
            "email": OWNER_EMAIL,
            "password": valid_password(),
        });
        let answer = self
            .send(Method::POST, "/api/setup", Some(&body.to_string()), None)
            .await;
        assert_eq!(answer.status, StatusCode::CREATED);
        session_token(&answer)
    }

    /// Stores a member straight in the table, signs them in and answers their session token.
    pub async fn add_signed_in_member(&self) -> String {
        let password_hash = self
            .password_hasher
            .hash(&valid_password())
            .expect("the fake hasher hashes");
        self.database
            .execute(
                "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
                 VALUES (?, 'Grace Hopper', ?, ?, 'member', ?, ?)",
                &[
                    "0193b8a0-0000-7000-8000-000000000002",
                    MEMBER_EMAIL,
                    &password_hash,
                    "2026-12-13T09:30:00Z",
                    "2026-12-13T09:30:00Z",
                ],
            )
            .await;
        let body = json!({ "email": MEMBER_EMAIL, "password": valid_password() });
        let answer = self
            .send(
                Method::POST,
                "/api/auth/sign-in",
                Some(&body.to_string()),
                None,
            )
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        session_token(&answer)
    }

    /// The owner's request to change the library's visibility.
    pub async fn set_visibility(&self, visibility: &str) -> Answer {
        self.send(
            Method::PUT,
            &visibility_path(),
            Some(&json!({ "visibility": visibility }).to_string()),
            Some(&self.owner_token),
        )
        .await
    }

    /// Makes the library public and answers its share id.
    pub async fn make_public(&self) -> String {
        let answer = self.set_visibility("public").await;
        assert_eq!(answer.status, StatusCode::OK);
        share_id_of(&answer.json())
    }

    pub async fn make_new_link(&self) -> Answer {
        self.send(
            Method::POST,
            &share_link_path(),
            None,
            Some(&self.owner_token),
        )
        .await
    }

    /// A stranger's request for a share id.
    pub async fn read_shared(&self, share_id: &str) -> Answer {
        self.send(Method::GET, &format!("/api/shared/{share_id}"), None, None)
            .await
    }

    /// The owner's library as `GET /api/diagrams/{diagram_id}` answers it.
    pub async fn owner_diagram(&self) -> Value {
        let answer = self
            .send(Method::GET, &diagram_path(), None, Some(&self.owner_token))
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }

    /// The owner's library as the list shows it.
    pub async fn owner_list_item(&self) -> Value {
        let answer = self
            .send(Method::GET, "/api/diagrams", None, Some(&self.owner_token))
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()[0].clone()
    }

    /// The owner's upload of `image` as the library's share image of `revision`.
    pub async fn upload_share_image(&self, revision: i64, image: Vec<u8>) -> Answer {
        self.upload_share_image_with(
            &format!("?revision={revision}"),
            Some("image/png"),
            image,
            &self.owner_token,
        )
        .await
    }

    /// An upload of the library's share image with the query, content type and session given.
    pub async fn upload_share_image_with(
        &self,
        query: &str,
        content_type: Option<&str>,
        image: Vec<u8>,
        session_token: &str,
    ) -> Answer {
        let mut request = Request::put(format!("{}/share-image{query}", diagram_path()))
            .header(COOKIE, format!("dbtablesketch_session={session_token}"));
        if let Some(content_type) = content_type {
            request = request.header(CONTENT_TYPE, content_type);
        }
        let request = request
            .body(Body::from(image))
            .expect("the request is valid");
        self.send_request(request).await
    }

    /// Tags the library's stored revision as a version and answers the version's id.
    pub async fn tag_version(&self, name: &str, note: &str, revision: i64) -> String {
        let body = json!({ "name": name, "note": note, "revision": revision });
        let answer = self
            .send(
                Method::POST,
                &format!("{}/versions", diagram_path()),
                Some(&body.to_string()),
                Some(&self.owner_token),
            )
            .await;
        assert_eq!(answer.status, StatusCode::CREATED);
        answer.json()["version_id"]
            .as_str()
            .expect("a version has an id")
            .to_owned()
    }

    /// A stranger's request that already holds an answer with this entity tag.
    pub async fn read_holding(&self, path: &str, entity_tag: &str) -> Answer {
        let request = Request::get(path)
            .header(IF_NONE_MATCH, entity_tag)
            .body(Body::empty())
            .expect("the request is valid");
        self.send_request(request).await
    }

    pub async fn save(&self, base_revision: i64, document: &str) -> Answer {
        let answer = self
            .send(
                Method::PUT,
                &format!("{}?base_revision={base_revision}", diagram_path()),
                Some(document),
                Some(&self.owner_token),
            )
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer
    }
}

pub fn diagram_path() -> String {
    format!("/api/diagrams/{LIBRARY_ID}")
}

pub fn visibility_path() -> String {
    format!("/api/diagrams/{LIBRARY_ID}/visibility")
}

pub fn share_link_path() -> String {
    format!("/api/diagrams/{LIBRARY_ID}/share-link")
}

/// The session token in the answer's `Set-Cookie`.
pub fn session_token(answer: &Answer) -> String {
    answer
        .header(SET_COOKIE)
        .and_then(|cookie| cookie.strip_prefix("dbtablesketch_session="))
        .and_then(|rest| rest.split(';').next())
        .expect("the answer sets the session cookie")
        .to_owned()
}

pub fn share_id_of(body: &Value) -> String {
    body["share_id"]
        .as_str()
        .expect("a public diagram has a share id")
        .to_owned()
}

/// The library document with a space no serializer writes, so a rewritten document would show.
pub fn respaced_library() -> String {
    let respaced = LIBRARY_DOCUMENT.replacen("\"name\":", "\"name\"  :", 1);
    assert_ne!(respaced, LIBRARY_DOCUMENT);
    respaced
}

/// Text that starts like a WebP file. The server never decodes it.
pub const FAKE_WEBP: &str = "RIFF\0\0\0\0WEBPVP8 a small image";

/// Bytes that start like a PNG file, `length` long in all, filled with `fill` so two images tell
/// apart. The server never decodes them.
pub fn fake_png(length: usize, fill: u8) -> Vec<u8> {
    let mut image = b"\x89PNG\r\n\x1a\n".to_vec();
    image.resize(length, fill);
    image
}
