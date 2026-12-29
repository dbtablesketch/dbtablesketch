//! A new password by mail (AC-05) over the real router, a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set), the fake mail server and a clock the test moves. No
//! assertion message prints a token or a password.

mod common;

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

use async_trait::async_trait;
use axum::body::Body;
use axum::extract::{ConnectInfo, FromRef};
use axum::http::header::{CONTENT_TYPE, HOST, RETRY_AFTER, SET_COOKIE};
use axum::http::{HeaderMap, Method, Request, StatusCode};
use dbtablesketch_server::build_router;
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::audit::event::AuditSource;
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::email::mail_sender::Mail;
use dbtablesketch_server::features::email::mail_text::TestMail;
use dbtablesketch_server::features::email::settings::SmtpSecurity;
use dbtablesketch_server::features::password_reset::repository::{
    NewPasswordReset, PasswordResetRepository, ResettableAccount,
};
use dbtablesketch_server::features::password_reset::requests::{
    LOOKUP_CAPACITY, MAILS_PER_ADDRESS, REQUESTS_PER_CLIENT_ADDRESS,
};
use dbtablesketch_server::features::password_reset::service::ResetByMailService;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use time::{Duration, OffsetDateTime};
use tokio::sync::Semaphore;
use tower::ServiceExt;

use common::email_server::EmailServer;
use common::fake_smtp_server::{FakeSmtpServer, FakeSmtpServerPlan, SmtpMoment};
use common::sharing_server::{MEMBER_EMAIL, OWNER_EMAIL};
use common::single_sign_on_server::{SINGLE_SIGN_ON_PATH, working_single_sign_on_settings};
use common::{fixed_now, test_password, valid_password};

const RESET_PATH: &str = "/api/auth/password-reset";

const UNKNOWN_EMAIL: &str = "nobody@example.com";

/// The client most requests come from, and another one.
const CLIENT: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 10));
const OTHER_CLIENT: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 20));

/// How long a test waits for the background before it fails.
const PATIENCE: std::time::Duration = std::time::Duration::from_secs(30);

fn new_password() -> String {
    test_password("copper kettle ", 2)
}

/// An answer as the client gets it.
#[derive(Clone, Debug, PartialEq, Eq)]
struct WholeAnswer {
    status: StatusCode,
    headers: HeaderMap,
    body: Vec<u8>,
}

impl WholeAnswer {
    fn error_code(&self) -> String {
        let body: Value = serde_json::from_slice(&self.body).expect("the body is JSON");
        body["error"]["code"]
            .as_str()
            .expect("an error has a code")
            .to_owned()
    }
}

/// A request without a session from this client, as a page on another host name could send it.
async fn send_from(client: IpAddr, state: AppState, method: Method, body: &Value) -> WholeAnswer {
    let mut request = Request::builder()
        .method(method)
        .uri(RESET_PATH)
        .header(CONTENT_TYPE, "application/json")
        .header(HOST, "attacker.example.net")
        .body(Body::from(body.to_string()))
        .expect("the request is valid");
    request
        .extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(client, 51_000)));
    let response = build_router(state)
        .oneshot(request)
        .await
        .expect("the router always answers");
    let (parts, body) = response.into_parts();
    let body = body.collect().await.expect("the body is readable");
    WholeAnswer {
        status: parts.status,
        headers: parts.headers,
        body: body.to_bytes().to_vec(),
    }
}

/// A server that sends its mails to a fake mail server.
struct ResetServer {
    server: EmailServer,
    mail_server: FakeSmtpServer,
}

impl ResetServer {
    async fn start(test_name: &str) -> Self {
        let plan = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected);
        Self::start_with(test_name, plan).await
    }

    async fn start_with(test_name: &str, plan: FakeSmtpServerPlan) -> Self {
        let mail_server = plan.start().await;
        let mut server = EmailServer::start(&format!("reset-{test_name}")).await;
        server.mail_sender = Arc::new(mail_server.trusting_sender());
        server.save_accepted(mail_server.email_settings()).await;
        Self {
            server,
            mail_server,
        }
    }

    async fn ask_from(&self, client: IpAddr, email: &str) -> WholeAnswer {
        let body = json!({ "email": email });
        send_from(client, self.server.state(), Method::POST, &body).await
    }

    /// Asks for a link, checks the 202 and waits until its mail is sent or not going to be.
    async fn ask(&self, email: &str) {
        let answer = self.ask_from(CLIENT, email).await;
        assert_eq!(answer.status, StatusCode::ACCEPTED);
        self.settle().await;
    }

    async fn settle(&self) {
        let requests = &self.server.password_reset_requests;
        wait_until("every lookup and mail is done", || {
            requests.lookup_count() == 0 && self.server.mail_queue.mail_count() == 0
        })
        .await;
    }

    /// Asks for a link and answers the token of its mail.
    async fn token_for(&self, email: &str) -> String {
        let count_before = self.mail_count();
        self.ask(email).await;
        assert_eq!(self.mail_count(), count_before + 1);
        token_of(&self.last_link())
    }

    fn mail_count(&self) -> usize {
        self.mail_server.received().mails.len()
    }

    /// The link of the newest mail.
    fn last_link(&self) -> String {
        let received = self.mail_server.received();
        let text = received
            .mails
            .last()
            .expect("a mail arrived")
            .part("text/plain");
        text.lines()
            .find(|line| line.contains("://"))
            .expect("the mail has a link")
            .to_owned()
    }

    /// Sends the new password and waits until the notice of a reset is sent.
    async fn set_password(&self, token: &str, password: &str) -> WholeAnswer {
        let body = json!({ "token": token, "password": password });
        let answer = send_from(CLIENT, self.server.state(), Method::PUT, &body).await;
        self.settle().await;
        answer
    }

    fn advance(&self, length: Duration) {
        let clock = &self.server.people.clock;
        let now = *clock.now.lock().expect("the clock lock is not poisoned");
        clock.set(now + length);
    }

    async fn sign_in_status(&self, email: &str, password: &str) -> StatusCode {
        let body = json!({ "email": email, "password": password }).to_string();
        self.server
            .send(Method::POST, "/api/auth/sign-in", Some(&body), None)
            .await
            .status
    }

    async fn session_status(&self, session_token: &str) -> StatusCode {
        self.server
            .send(Method::GET, "/api/auth/session", None, Some(session_token))
            .await
            .status
    }

    /// Changes the member's row in the table.
    async fn change_member(&self, sql: &'static str) {
        let changed = self
            .server
            .people
            .database
            .execute(sql, &[MEMBER_EMAIL])
            .await;
        assert_eq!(changed, 1);
    }

    async fn suspend_member(&self) {
        self.change_member(
            "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE email = ?",
        )
        .await;
    }

    async fn take_password_of_member(&self) {
        self.change_member("UPDATE users SET password_hash = NULL WHERE email = ?")
            .await;
    }

    async fn confirmed_at(&self, name: &str) -> String {
        self.server
            .people
            .database
            .text(
                "SELECT COALESCE(email_confirmed_at, 'never') FROM users WHERE name = ?",
                &[name],
            )
            .await
    }
}

fn token_of(link: &str) -> String {
    let (_, token) = link.split_once('#').expect("the token is after the #");
    token.to_owned()
}

async fn wait_until(what: &str, is_done: impl Fn() -> bool) {
    let started_at = Instant::now();
    while !is_done() {
        assert!(started_at.elapsed() < PATIENCE, "never happened: {what}");
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    }
}

/// The real repository, counting the lookups and holding each until the gate is open.
struct GatedRepository {
    repository: Arc<dyn PasswordResetRepository>,
    lookup_calls: AtomicUsize,
    gate: Semaphore,
}

impl GatedRepository {
    fn closed(state: &AppState) -> Arc<Self> {
        Arc::new(Self {
            repository: state.password_resets.clone(),
            lookup_calls: AtomicUsize::new(0),
            gate: Semaphore::new(0),
        })
    }

    fn lookup_count(&self) -> usize {
        self.lookup_calls.load(Ordering::SeqCst)
    }
}

#[async_trait]
impl PasswordResetRepository for GatedRepository {
    async fn find_resettable_account(
        &self,
        email: &str,
    ) -> Result<Option<ResettableAccount>, AppError> {
        self.lookup_calls.fetch_add(1, Ordering::SeqCst);
        let _permit = self.gate.acquire().await.expect("the gate is never closed");
        self.repository.find_resettable_account(email).await
    }

    async fn store_reset(&self, new_reset: NewPasswordReset) -> Result<(), AppError> {
        self.repository.store_reset(new_reset).await
    }

    async fn find_account_of_reset(
        &self,
        token_hash: &str,
        now: OffsetDateTime,
    ) -> Result<Option<ResettableAccount>, AppError> {
        self.repository.find_account_of_reset(token_hash, now).await
    }

    async fn use_reset(
        &self,
        token_hash: &str,
        password_hash: &str,
        now: OffsetDateTime,
        client_address: IpAddr,
    ) -> Result<Option<String>, AppError> {
        self.repository
            .use_reset(token_hash, password_hash, now, client_address)
            .await
    }
}

// AC: AC-05.1
#[tokio::test]
async fn ac_05_1_the_public_answer_says_only_whether_email_is_on() {
    let reset = ResetServer::start("public-answer").await;
    let read_public = || async {
        let answer = reset
            .server
            .send(Method::GET, "/api/instance/public", None, None)
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    };
    let answer = read_public().await;
    assert_eq!(answer["email_on"], true);
    let mut names: Vec<&String> = answer.as_object().expect("an object").keys().collect();
    names.sort();
    assert_eq!(
        names,
        ["api_open", "email_on", "sign_up_open", "source_url"]
    );

    reset
        .server
        .save_accepted(json!({ "enabled": false }))
        .await;
    assert_eq!(read_public().await["email_on"], false);
}

// AC: AC-05.1
#[tokio::test]
async fn ac_05_1_while_email_is_off_a_request_answers_409() {
    let reset = ResetServer::start("off").await;
    reset
        .server
        .save_accepted(json!({ "enabled": false }))
        .await;
    for email in [MEMBER_EMAIL, UNKNOWN_EMAIL, "no address"] {
        let answer = reset.ask_from(CLIENT, email).await;
        assert_eq!(answer.status, StatusCode::CONFLICT, "{email}");
        assert_eq!(answer.error_code(), "email_not_configured", "{email}");
    }
    reset.settle().await;
    assert_eq!(reset.mail_count(), 0);
}

// AC: AC-05.2
#[tokio::test]
async fn ac_05_2_every_address_gets_the_same_answer() {
    let reset = ResetServer::start("same-answer").await;
    reset.suspend_member().await;
    let known = reset.ask_from(CLIENT, OWNER_EMAIL).await;
    assert_eq!(known.status, StatusCode::ACCEPTED);
    assert!(known.body.is_empty());
    for (case, email) in [
        ("no account", UNKNOWN_EMAIL),
        ("a suspended account", MEMBER_EMAIL),
        ("another case", "ADA@Example.com"),
    ] {
        assert_eq!(reset.ask_from(CLIENT, email).await, known, "{case}");
    }
    let without_password = ResetServer::start("same-answer-no-password").await;
    without_password.take_password_of_member().await;
    let answer = without_password.ask_from(CLIENT, MEMBER_EMAIL).await;
    assert_eq!(answer, known, "no password");
    for no_address in ["", "ada", "ada@", "ada @example.com"] {
        let refused = reset.ask_from(CLIENT, no_address).await;
        assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(refused.error_code(), "invalid_fields");
    }
}

// AC: AC-05.2
#[tokio::test]
async fn ac_05_2_the_account_is_looked_up_after_the_answer() {
    let reset = ResetServer::start("lookup").await;
    let repository = GatedRepository::closed(&reset.server.state());
    let state = AppState {
        password_resets: repository.clone(),
        ..reset.server.state()
    };

    // The request's own work, without anything else running on this test's one thread.
    let service = ResetByMailService::from_ref(&state);
    service
        .ensure_request_allowed(CLIENT)
        .await
        .expect("the first request is allowed");
    service
        .request_link(MEMBER_EMAIL.to_owned())
        .expect("the address is one");
    assert_eq!(repository.lookup_count(), 0, "looked up by the request");

    // The answer also comes while the lookups cannot go on.
    for email in [MEMBER_EMAIL, UNKNOWN_EMAIL] {
        let body = json!({ "email": email });
        let answer = send_from(CLIENT, state.clone(), Method::POST, &body).await;
        assert_eq!(answer.status, StatusCode::ACCEPTED);
    }
    assert_eq!(reset.server.password_reset_requests.lookup_count(), 3);
    assert_eq!(reset.mail_count(), 0);
    repository.gate.add_permits(1);
    reset.settle().await;
    assert_eq!(repository.lookup_count(), 3);
    assert_eq!(reset.mail_count(), 2);
}

// AC: AC-05.3
#[tokio::test]
async fn ac_05_3_an_account_gets_one_mail_with_a_link_from_the_public_url() {
    let mut reset = ResetServer::start("mail").await;
    for public_url in [
        "https://diagrams.example.com",
        "https://diagrams.example.com/",
    ] {
        reset.server.public_url = Some(public_url.to_owned());
        let count_before = reset.mail_count();
        // Every request names another `Host`.
        reset.ask(" GRACE@example.com ").await;
        let mails = reset.mail_server.received().mails;
        assert_eq!(mails.len(), count_before + 1);
        let mail = mails.last().expect("a mail arrived");
        assert_eq!(mail.recipients, [MEMBER_EMAIL]);
        assert!(!mail.content.contains("attacker"));
        let link = reset.last_link();
        assert!(link.starts_with("https://diagrams.example.com/reset-password#"));
    }
}

// AC: AC-05.3
#[tokio::test]
async fn ac_05_3_an_account_without_a_password_gets_a_mail_that_names_the_provider() {
    let reset = ResetServer::start("no-password").await;
    reset.take_password_of_member().await;
    let mut settings = working_single_sign_on_settings("https://id.example.com");
    settings["button_name"] = json!("Example Id");
    let admin = Some(reset.server.people.owner_token.as_str());
    let body = settings.to_string();
    let saved = reset
        .server
        .send(Method::PUT, SINGLE_SIGN_ON_PATH, Some(&body), admin)
        .await;
    assert_eq!(saved.status, StatusCode::OK);

    reset.ask(MEMBER_EMAIL).await;
    let mails = reset.mail_server.received().mails;
    assert_eq!(mails.len(), 1);
    assert_eq!(mails[0].recipients, [MEMBER_EMAIL]);
    for media_type in ["text/plain", "text/html"] {
        let text = mails[0].part(media_type);
        assert!(text.contains("Example Id"), "{media_type}");
        assert!(!text.contains("://"), "{media_type} has a link");
    }
    let link_count = reset
        .server
        .people
        .database
        .count("SELECT COUNT(*) FROM password_resets", &[])
        .await;
    assert_eq!(link_count, 0);
}

// AC: AC-05.3
#[tokio::test]
async fn ac_05_3_an_unknown_address_and_a_suspended_account_get_no_mail() {
    let reset = ResetServer::start("no-mail").await;
    reset.suspend_member().await;
    reset.ask(UNKNOWN_EMAIL).await;
    reset.ask(MEMBER_EMAIL).await;
    assert_eq!(reset.mail_count(), 0);
    let link_count = reset
        .server
        .people
        .database
        .count("SELECT COUNT(*) FROM password_resets", &[])
        .await;
    assert_eq!(link_count, 0);
}

// AC: AC-05.4
#[tokio::test]
async fn ac_05_4_the_table_holds_only_the_hash_of_a_token_of_32_bytes() {
    let reset = ResetServer::start("hash").await;
    let token = reset.token_for(MEMBER_EMAIL).await;
    assert_eq!(token.len(), 64);
    assert!(token.bytes().all(|byte| byte.is_ascii_hexdigit()));
    let database = &reset.server.people.database;
    let stored_hash = database
        .text("SELECT token_hash FROM password_resets", &[])
        .await;
    assert!(stored_hash == session_token_hash(&token));
    let tables = format!("{:?}", database.contents().await);
    assert!(!tables.contains(&token), "a table holds the token");
}

// AC: AC-05.4
#[tokio::test]
async fn ac_05_4_every_token_that_does_not_work_gets_the_same_404() {
    let reset = ResetServer::start("dead-links").await;
    let unknown = reset.set_password(&"0".repeat(64), &new_password()).await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    assert_eq!(unknown.error_code(), "reset_link_not_found");
    assert!(reset.set_password("", &new_password()).await == unknown);

    let replaced = reset.token_for(MEMBER_EMAIL).await;
    let used = reset.token_for(MEMBER_EMAIL).await;
    let answer = reset.set_password(&replaced, &new_password()).await;
    assert!(answer == unknown, "replaced");
    // It works until the hour is over, once.
    reset.advance(Duration::hours(1) - Duration::SECOND);
    let answer = reset.set_password(&used, &new_password()).await;
    assert_eq!(answer.status, StatusCode::OK);
    let answer = reset.set_password(&used, &valid_password()).await;
    assert!(answer == unknown, "used");

    let expired = reset.token_for(MEMBER_EMAIL).await;
    reset.advance(Duration::hours(1));
    let answer = reset.set_password(&expired, &valid_password()).await;
    assert!(answer == unknown, "expired");

    let of_suspended = reset.token_for(MEMBER_EMAIL).await;
    reset.suspend_member().await;
    let answer = reset.set_password(&of_suspended, &valid_password()).await;
    assert!(answer == unknown, "suspended since");
    reset
        .change_member("UPDATE users SET suspended_at = NULL WHERE email = ?")
        .await;
    let status = reset.sign_in_status(MEMBER_EMAIL, &new_password()).await;
    assert_eq!(
        status,
        StatusCode::OK,
        "only the used link changed anything"
    );
}

// AC: AC-05.4
#[tokio::test]
async fn ac_05_4_a_link_stops_working_when_the_account_gets_another_address() {
    let reset = ResetServer::start("other-address").await;
    let token = reset.token_for(MEMBER_EMAIL).await;
    let body = json!({
        "name": "Grace Hopper",
        "email": "grace.hopper@example.com",
        "current_password": valid_password(),
    });
    let member = Some(reset.server.people.member_token.as_str());
    let changed = reset
        .server
        .send(
            Method::PATCH,
            "/api/account",
            Some(&body.to_string()),
            member,
        )
        .await;
    assert_eq!(changed.status, StatusCode::OK);
    let answer = reset.set_password(&token, &new_password()).await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.error_code(), "reset_link_not_found");
    assert_eq!(reset.confirmed_at("Grace Hopper").await, "never");
}

// AC: AC-05.4
#[tokio::test]
async fn ac_05_4_of_two_requests_at_once_one_sets_the_password() {
    let reset = ResetServer::start("at-once").await;
    let token = reset.token_for(MEMBER_EMAIL).await;
    let (new_password, other_password) = (new_password(), test_password("tin lantern ", 2));
    let (first, second) = tokio::join!(
        reset.set_password(&token, &new_password),
        reset.set_password(&token, &other_password),
    );
    let mut statuses = [first.status, second.status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::OK, StatusCode::NOT_FOUND]);
    let winner = if first.status == StatusCode::OK {
        &new_password
    } else {
        &other_password
    };
    let status = reset.sign_in_status(MEMBER_EMAIL, winner).await;
    assert_eq!(status, StatusCode::OK);

    // The same past the first check, where only the transaction decides.
    let token = reset.token_for(MEMBER_EMAIL).await;
    let token_hash = session_token_hash(&token);
    let repository = reset.server.state().password_resets;
    let (first_hash, second_hash) = (test_password("first ", 2), test_password("second ", 2));
    let (first, second) = tokio::join!(
        repository.use_reset(&token_hash, &first_hash, fixed_now(), CLIENT),
        repository.use_reset(&token_hash, &second_hash, fixed_now(), OTHER_CLIENT),
    );
    let first = first.expect("the first request ends");
    let second = second.expect("the second request ends");
    assert!(
        first.is_some() != second.is_some(),
        "one request uses the link"
    );
}

// AC: AC-05.5
#[tokio::test]
async fn ac_05_5_a_new_password_ends_every_session_and_signs_nobody_in() {
    let reset = ResetServer::start("new-password").await;
    let token = reset.token_for(MEMBER_EMAIL).await;
    let member_token = reset.server.people.member_token.clone();
    let owner_token = reset.server.people.owner_token.clone();

    for refused_password in [test_password("a", 11), test_password("a", 129)] {
        let refused = reset.set_password(&token, &refused_password).await;
        assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(refused.error_code(), "invalid_fields");
    }
    assert_eq!(reset.session_status(&member_token).await, StatusCode::OK);
    assert_eq!(reset.confirmed_at("Grace Hopper").await, "never");

    let answer = reset.set_password(&token, &new_password()).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert!(answer.body.is_empty());
    assert!(!answer.headers.contains_key(SET_COOKIE));
    assert_eq!(
        reset.session_status(&member_token).await,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(reset.session_status(&owner_token).await, StatusCode::OK);
    assert_eq!(
        reset.confirmed_at("Grace Hopper").await,
        "2026-12-13T09:30:00Z"
    );
    let old = reset.sign_in_status(MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(old, StatusCode::UNAUTHORIZED);
    let new = reset.sign_in_status(MEMBER_EMAIL, &new_password()).await;
    assert_eq!(new, StatusCode::OK);
}

// AC: AC-05.5
#[tokio::test]
async fn ac_05_5_another_address_is_not_confirmed() {
    let reset = ResetServer::start("confirmed").await;
    let token = reset.token_for(MEMBER_EMAIL).await;
    let answer = reset.set_password(&token, &new_password()).await;
    assert_eq!(answer.status, StatusCode::OK);
    let users = reset.server.state().users;
    let user_id = users
        .find_by_email(MEMBER_EMAIL)
        .await
        .expect("the member is read")
        .expect("the member is there")
        .user
        .id;
    for (email, confirmed_at) in [
        ("Grace@example.com", "2026-12-13T09:30:00Z"),
        ("grace.hopper@example.com", "never"),
        (MEMBER_EMAIL, "never"),
    ] {
        users
            .update_profile(
                &user_id,
                "Grace Hopper",
                email,
                AuditSource::by_user(&user_id, fixed_now()),
            )
            .await
            .expect("the profile is stored");
        let stored = reset.confirmed_at("Grace Hopper").await;
        assert_eq!(stored, confirmed_at, "{email}");
    }
}

// AC: AC-05.6
#[tokio::test]
async fn ac_05_6_one_address_gets_3_mails_in_an_hour() {
    assert_eq!(MAILS_PER_ADDRESS, 3);
    let reset = ResetServer::start("mail-limit").await;
    let mut last_token = String::new();
    for email in [MEMBER_EMAIL, "GRACE@example.com", MEMBER_EMAIL] {
        last_token = reset.token_for(email).await;
    }
    reset.ask(MEMBER_EMAIL).await;
    reset.ask("Grace@Example.com").await;
    assert_eq!(reset.mail_count(), 3, "further requests send nothing");
    reset.ask(OWNER_EMAIL).await;
    assert_eq!(reset.mail_count(), 4, "another address has its own count");
    // A request without a mail leaves the last link working.
    let answer = reset.set_password(&last_token, &new_password()).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_eq!(reset.mail_count(), 5, "the notice of the new password");

    reset.advance(Duration::hours(1) - Duration::SECOND);
    reset.ask(MEMBER_EMAIL).await;
    assert_eq!(reset.mail_count(), 5);
    reset.advance(Duration::SECOND);
    reset.ask(MEMBER_EMAIL).await;
    assert_eq!(reset.mail_count(), 6);
}

// AC: AC-05.6
#[tokio::test]
async fn ac_05_6_the_21st_request_of_a_client_in_15_minutes_answers_429() {
    assert_eq!(REQUESTS_PER_CLIENT_ADDRESS, 20);
    let reset = ResetServer::start("client-limit").await;
    for number in 1..=REQUESTS_PER_CLIENT_ADDRESS {
        let email = format!("person-{number}@example.com");
        let answer = reset.ask_from(CLIENT, &email).await;
        assert_eq!(answer.status, StatusCode::ACCEPTED, "request {number}");
    }
    reset.advance(Duration::minutes(5));
    let locked = reset.ask_from(CLIENT, MEMBER_EMAIL).await;
    assert_eq!(locked.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(locked.error_code(), "too_many_password_resets");
    assert_eq!(locked.headers[RETRY_AFTER], "600");
    assert_eq!(reset.ask_from(CLIENT, UNKNOWN_EMAIL).await, locked);
    reset.settle().await;
    assert_eq!(reset.mail_count(), 0);

    let other = reset.ask_from(OTHER_CLIENT, MEMBER_EMAIL).await;
    assert_eq!(other.status, StatusCode::ACCEPTED);
    reset.advance(Duration::minutes(10) - Duration::SECOND);
    let still_locked = reset.ask_from(CLIENT, MEMBER_EMAIL).await;
    assert_eq!(still_locked.headers[RETRY_AFTER], "1");
    reset.advance(Duration::SECOND);
    let open = reset.ask_from(CLIENT, MEMBER_EMAIL).await;
    assert_eq!(open.status, StatusCode::ACCEPTED);
}

// AC: AC-05.6
#[tokio::test]
async fn ac_05_6_the_waiting_lookups_have_an_upper_bound_and_end_with_the_server() {
    let reset = ResetServer::start("bound").await;
    let repository = GatedRepository::closed(&reset.server.state());
    let state = AppState {
        password_resets: repository.clone(),
        ..reset.server.state()
    };
    let service = ResetByMailService::from_ref(&state);
    let requests = &reset.server.password_reset_requests;
    for _ in 0..LOOKUP_CAPACITY + 5 {
        service
            .request_link(UNKNOWN_EMAIL.to_owned())
            .expect("a dropped request is no error");
    }
    assert_eq!(requests.lookup_count(), LOOKUP_CAPACITY);
    wait_until("the first lookup runs", || repository.lookup_count() == 1).await;
    repository.gate.add_permits(1);
    reset.settle().await;
    assert_eq!(repository.lookup_count(), LOOKUP_CAPACITY);

    // Stopping waits for no lookup, and none starts afterwards.
    let repository = GatedRepository::closed(&reset.server.state());
    let state = AppState {
        password_resets: repository.clone(),
        ..reset.server.state()
    };
    let service = ResetByMailService::from_ref(&state);
    for _ in 0..3 {
        service
            .request_link(MEMBER_EMAIL.to_owned())
            .expect("the address is one");
    }
    wait_until("a lookup runs", || repository.lookup_count() == 1).await;
    tokio::time::timeout(PATIENCE, requests.stop())
        .await
        .expect("stopping waits for nothing");
    assert_eq!(requests.lookup_count(), 0);
    service
        .request_link(MEMBER_EMAIL.to_owned())
        .expect("a dropped request is no error");
    assert_eq!(requests.lookup_count(), 0);
    assert_eq!(repository.lookup_count(), 1);
    assert_eq!(reset.mail_count(), 0);
}

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_a_reset_request_does_not_wait_for_a_mail_server_that_never_answers() {
    let plan = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected).silent_at(SmtpMoment::Greeting);
    let reset = ResetServer::start_with("silent", plan).await;
    for number in 1..=10 {
        let recipient = format!("person-{number}@example.com");
        reset.server.enqueue(Mail::new(recipient, &TestMail));
    }
    wait_until("the mail server is being waited for", || {
        reset.mail_server.received().connection_count > 1
    })
    .await;
    let started_at = Instant::now();
    let answer = reset.ask_from(CLIENT, MEMBER_EMAIL).await;
    assert_eq!(answer.status, StatusCode::ACCEPTED);
    assert!(started_at.elapsed() < std::time::Duration::from_secs(1));
    wait_until("the reset mail waits with the others", || {
        reset.server.mail_queue.mail_count() == 11
    })
    .await;
}
