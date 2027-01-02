//! A server for the single sign-on tests: the instance admin, a member, an instance key, the settings
//! of the environment, a public URL and the provider's client, each of which a test can change between
//! two requests.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::single_sign_on::settings::{
    GivenSingleSignOnSettings, SingleSignOnSettings,
};
use dbtablesketch_server::features::single_sign_on::settings_service::SingleSignOnSettingsService;
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use dbtablesketch_server::infrastructure::openid_provider::HttpOpenIdProvider;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};

use super::sharing_server::{Answer, SharingServer, send_to};
use super::test_password;

/// The settings' path.
pub const SINGLE_SIGN_ON_PATH: &str = "/api/instance/single-sign-on";

/// How long the tests wait for a provider that never answers.
pub const SHORT_REQUEST_TIMEOUT: Duration = Duration::from_millis(500);

/// The client secret the tests enter.
pub fn client_secret() -> String {
    test_password("paper lantern ", 3).trim_end().to_owned()
}

/// Settings that work with a provider at this issuer, with [`client_secret`].
pub fn working_single_sign_on_settings(issuer: &str) -> Value {
    json!({
        "issuer": issuer,
        "client_id": "diagrams",
        "client_secret": client_secret(),
        "button_name": "Example",
    })
}

pub struct SingleSignOnServer {
    /// The database and the two people.
    pub people: SharingServer,
    pub instance_key: InstanceKey,
    pub given: GivenSingleSignOnSettings,
    pub public_url: Option<String>,
    pub openid_provider: Arc<HttpOpenIdProvider>,
    /// Every answer's body, for the tests that look for a secret in them.
    pub bodies: Mutex<Vec<String>>,
}

impl SingleSignOnServer {
    pub async fn start(test_name: &str) -> Self {
        Self {
            people: SharingServer::start(&format!("single-sign-on-{test_name}")).await,
            instance_key: InstanceKey::generate().expect("the system gives random bytes"),
            given: GivenSingleSignOnSettings::default(),
            public_url: Some("https://diagrams.example.com".to_owned()),
            openid_provider: Arc::new(HttpOpenIdProvider::default()),
            bodies: Mutex::new(Vec::new()),
        }
    }

    /// A new state over the database, as a start of the server builds.
    pub fn state(&self) -> AppState {
        let state = AppState {
            openid_provider: self.openid_provider.clone(),
            ..self.people.state()
        };
        state
            .with_instance_key(self.instance_key.clone())
            .with_given_single_sign_on_settings(self.given.clone())
            .with_public_url(self.public_url.clone())
    }

    pub async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<&str>,
        session_token: Option<&str>,
    ) -> Answer {
        let answer = send_to(self.state(), method, path, body, session_token).await;
        self.bodies
            .lock()
            .expect("the bodies lock is not poisoned")
            .push(String::from_utf8_lossy(&answer.body).into_owned());
        answer
    }

    /// The admin's `PUT` of the settings.
    pub async fn save(&self, changes: Value) -> Answer {
        let body = changes.to_string();
        let token = Some(self.people.owner_token.as_str());
        self.send(Method::PUT, SINGLE_SIGN_ON_PATH, Some(&body), token)
            .await
    }

    /// The admin's `PUT`, checked to answer 200.
    pub async fn save_accepted(&self, changes: Value) -> Value {
        let answer = self.save(changes).await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }

    /// The settings as the admin reads them.
    pub async fn read(&self) -> Value {
        let token = Some(self.people.owner_token.as_str());
        let answer = self
            .send(Method::GET, SINGLE_SIGN_ON_PATH, None, token)
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }

    /// The settings somebody would sign in with.
    pub async fn working_settings(&self) -> Option<SingleSignOnSettings> {
        SingleSignOnSettingsService::from_ref(&self.state())
            .working_settings()
            .await
            .expect("the settings are read")
    }

    /// Whether somebody would sign in with [`client_secret`]. Never prints another secret.
    pub async fn signs_in_with_the_client_secret(&self) -> bool {
        self.working_settings()
            .await
            .and_then(|settings| settings.client_secret)
            .is_some_and(|secret| secret.value() == client_secret())
    }

    /// The stored rows of the instance settings, as key and value.
    pub async fn stored_rows(&self) -> Vec<Vec<String>> {
        self.people
            .database
            .text_rows("SELECT key, value FROM instance_settings ORDER BY key", &[])
            .await
    }
}
