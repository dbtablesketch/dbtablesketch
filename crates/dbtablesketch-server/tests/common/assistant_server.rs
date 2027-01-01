//! A server for the tests of the assistant's settings: the instance admin, a member, an instance key and
//! the settings of the environment, both of which a test can change between two requests.

use std::sync::{Arc, Mutex};

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::assistant::failure::AssistantFailure;
use dbtablesketch_server::features::assistant::provider::AssistantProvider;
use dbtablesketch_server::features::assistant::service::AssistantSettingsService;
use dbtablesketch_server::features::assistant::settings::{
    AssistantSettings, GivenAssistantSettings, ProviderKey,
};
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};

use super::sharing_server::{Answer, SharingServer, send_to};
use super::word_reading_provider::WordReadingProvider;

/// The path of the assistant's settings.
pub const ASSISTANT_PATH: &str = "/api/instance/assistant";

/// Where the admin sends a test request.
pub const ASSISTANT_TEST_PATH: &str = "/api/instance/assistant/test";

/// The key the tests give the provider.
pub fn provider_key() -> String {
    "provider-key-of-a-test-".repeat(2)
}

/// Settings that work, with [`provider_key`].
pub fn working_assistant_settings() -> Value {
    json!({
        "enabled": true,
        "kind": "openai_compatible",
        "address": "https://api.example.com/v1",
        "model": "example-model",
        "key": provider_key(),
    })
}

pub struct AssistantServer {
    /// The database and the two people.
    pub people: SharingServer,
    pub instance_key: InstanceKey,
    pub given: GivenAssistantSettings,
    pub assistant_provider: Arc<dyn AssistantProvider>,
    /// Every answer's body, for the tests that look for a secret in them.
    pub bodies: Mutex<Vec<String>>,
}

impl AssistantServer {
    pub async fn start(test_name: &str) -> Self {
        Self {
            people: SharingServer::start(&format!("assistant-{test_name}")).await,
            instance_key: InstanceKey::generate().expect("the system gives random bytes"),
            given: GivenAssistantSettings::default(),
            assistant_provider: Arc::new(WordReadingProvider),
            bodies: Mutex::new(Vec::new()),
        }
    }

    /// A new state over the database, as a start of the server builds.
    pub fn state(&self) -> AppState {
        let state = AppState {
            assistant_provider: Arc::clone(&self.assistant_provider),
            ..self.people.state()
        };
        state
            .with_instance_key(self.instance_key.clone())
            .with_given_assistant_settings(self.given.clone())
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
        self.send(Method::PUT, ASSISTANT_PATH, Some(&body), token)
            .await
    }

    /// The admin's `PUT`, checked to answer 200.
    pub async fn save_accepted(&self, changes: Value) -> Value {
        let answer = self.save(changes).await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }

    /// The admin's test request.
    pub async fn send_test_request(&self) -> Answer {
        let token = Some(self.people.owner_token.as_str());
        self.send(Method::POST, ASSISTANT_TEST_PATH, None, token)
            .await
    }

    /// The settings as the admin reads them.
    pub async fn read(&self) -> Value {
        let token = Some(self.people.owner_token.as_str());
        let answer = self.send(Method::GET, ASSISTANT_PATH, None, token).await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }

    /// The settings a question would be sent with, `None` while the assistant counts as off.
    pub async fn working_settings(&self) -> Option<AssistantSettings> {
        let settings = AssistantSettingsService::from_ref(&self.state())
            .settings_now()
            .await
            .expect("the settings are read");
        settings.is_working().then_some(settings)
    }

    /// Keeps the failure of a question, as the server does by itself.
    pub async fn keep_failure(&self, failure: AssistantFailure, status: Option<u16>) {
        AssistantSettingsService::from_ref(&self.state())
            .keep_failure(failure, status)
            .await
            .expect("the failure is stored");
    }

    /// Whether a question would be sent with this key. Never prints another key.
    pub async fn asks_with_key(&self, key_text: &str) -> bool {
        self.working_settings().await.is_some_and(|settings| {
            matches!(settings.provider_key, ProviderKey::Set(key) if key.value() == key_text)
        })
    }

    /// The stored row's texts: address, model and encrypted key (empty for none); no row on a new
    /// instance.
    pub async fn stored_rows(&self) -> Vec<Vec<String>> {
        self.people
            .database
            .text_rows(
                "SELECT address, model, COALESCE(encrypted_key, '') FROM assistant_settings",
                &[],
            )
            .await
    }
}
