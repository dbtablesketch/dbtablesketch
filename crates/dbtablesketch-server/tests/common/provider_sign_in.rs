//! The steps of a sign-in at the fake provider (TM-08.3), each of which a test can do wrongly.

use std::time::{Duration, Instant};

use axum::body::Body;
use axum::http::header::{ACCEPT, COOKIE, LOCATION, SET_COOKIE};
use axum::http::{Request, StatusCode};
use dbtablesketch_server::features::auth::clock::Clock;
use serde_json::{Value, json};

use super::fake_openid_provider::{FakeOpenIdProvider, query_of};
use super::sharing_server::{Answer, answer_of};
use super::single_sign_on_server::{SingleSignOnServer, working_single_sign_on_settings};

/// The way to the provider.
pub const START_PATH: &str = "/api/auth/oidc/start";

/// The way back.
pub const CALLBACK_PATH: &str = "/api/auth/oidc/callback";

/// The code the browser brings back. The fake provider takes any.
pub const PROVIDER_CODE: &str = "code-of-the-fake-provider";

/// The provider's name for the person the tests connect.
pub const CONNECTED_SUBJECT: &str = "subject-of-the-connected-person";

/// What a browser asks for when it opens an address as a page.
pub const PAGE_ACCEPT: &str = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

/// How long an event of a failed sign-in may take to be stored.
const PATIENCE: Duration = Duration::from_secs(10);

/// A browser that was sent to the provider.
pub struct BrowserAtProvider {
    /// The whole address it was sent to.
    pub provider_address: String,
    pub state: String,
    pub nonce: String,
    /// The value of the cookie it got.
    pub browser_token: String,
}

impl BrowserAtProvider {
    /// The address the provider sends it back to, below the server.
    pub fn way_back(&self) -> String {
        format!("{CALLBACK_PATH}?code={PROVIDER_CODE}&state={}", self.state)
    }

    pub fn cookie(&self) -> String {
        format!("dbtablesketch_provider_sign_in={}", self.browser_token)
    }
}

/// Every `Set-Cookie` of an answer.
pub fn set_cookies(answer: &Answer) -> Vec<String> {
    answer
        .headers
        .get_all(SET_COOKIE)
        .iter()
        .map(|cookie| cookie.to_str().expect("a cookie is text").to_owned())
        .collect()
}

/// Whether the answer starts a session.
pub fn starts_session(answer: &Answer) -> bool {
    set_cookies(answer)
        .iter()
        .any(|cookie| cookie.starts_with("dbtablesketch_session="))
}

impl SingleSignOnServer {
    /// A server whose admin has set the fake provider.
    pub async fn start_with_provider(test_name: &str) -> (Self, FakeOpenIdProvider) {
        let server = Self::start(test_name).await;
        let provider = FakeOpenIdProvider::start().await;
        server
            .save_accepted(working_single_sign_on_settings(&provider.issuer))
            .await;
        super::audit_log::clear_audit_events(&server.people.database).await;
        (server, provider)
    }

    /// Connects the person to [`CONNECTED_SUBJECT`].
    pub async fn connect(&self, issuer: &str, user_id: &str) {
        self.people
            .database
            .execute(
                "INSERT INTO external_identities (issuer, subject, user_id, connected_at) \
                 VALUES (?, ?, ?, '2026-12-13T09:30:00Z')",
                &[issuer, CONNECTED_SUBJECT, user_id],
            )
            .await;
    }

    /// A `GET` with the cookies and the `Accept` header given, empty for none.
    pub async fn open(&self, path: &str, cookies: &str, accept: &str) -> Answer {
        let mut request = Request::get(path);
        for (name, value) in [(COOKIE, cookies), (ACCEPT, accept)] {
            if !value.is_empty() {
                request = request.header(name, value);
            }
        }
        let request = request.body(Body::empty()).expect("the request is valid");
        let answer = answer_of(self.state(), request).await;
        self.bodies
            .lock()
            .expect("the bodies lock is not poisoned")
            .push(String::from_utf8_lossy(&answer.body).into_owned());
        answer
    }

    /// Sends a browser to the provider, to open `next` afterwards.
    pub async fn send_to_provider(&self, next: &str) -> BrowserAtProvider {
        let answer = self
            .open(&format!("{START_PATH}?next={next}"), "", PAGE_ACCEPT)
            .await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER);
        let provider_address = answer.header(LOCATION).expect("a redirect").to_owned();
        let mut query = query_of(&provider_address);
        let cookie = set_cookies(&answer).remove(0);
        let browser_token = cookie
            .strip_prefix("dbtablesketch_provider_sign_in=")
            .and_then(|rest| rest.split(';').next())
            .expect("the cookie of the attempt")
            .to_owned();
        BrowserAtProvider {
            state: query.remove("state").expect("a state"),
            nonce: query.remove("nonce").expect("a nonce"),
            provider_address,
            browser_token,
        }
    }

    /// The claims of a good token for this browser's sign-in, by the connected person.
    pub fn good_claims(&self, provider: &FakeOpenIdProvider, browser: &BrowserAtProvider) -> Value {
        let now = self.people.clock.now().unix_timestamp();
        json!({
            "iss": provider.issuer,
            "sub": CONNECTED_SUBJECT,
            "aud": "diagrams",
            "exp": now + 3600,
            "iat": now,
            "nonce": browser.nonce,
        })
    }

    /// Has the provider give a good token, so that nothing but what a test does can be refused.
    pub fn give_good_token(&self, provider: &FakeOpenIdProvider, browser: &BrowserAtProvider) {
        let claims = self.good_claims(provider, browser);
        provider.give_token(&provider.signing_key.token(&claims));
    }

    /// The browser comes back with its cookie, for the API's answer.
    pub async fn come_back(&self, browser: &BrowserAtProvider) -> Answer {
        self.open(&browser.way_back(), &browser.cookie(), "").await
    }

    /// The whole way with a good token.
    pub async fn sign_in_at_provider(&self, provider: &FakeOpenIdProvider, next: &str) -> Answer {
        let browser = self.send_to_provider(next).await;
        self.give_good_token(provider, &browser);
        self.come_back(&browser).await
    }

    pub async fn session_count(&self) -> i64 {
        self.people
            .database
            .count("SELECT COUNT(*) FROM sessions", &[])
            .await
    }

    pub async fn attempt_count(&self) -> i64 {
        self.people
            .database
            .count("SELECT COUNT(*) FROM sign_in_attempts", &[])
            .await
    }

    /// Waits until every event of a failed sign-in is stored.
    pub async fn settle_events(&self) {
        let started_at = Instant::now();
        while self.people.failed_sign_in_events.task_count() > 0 {
            assert!(started_at.elapsed() < PATIENCE, "an event is never stored");
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    }
}
