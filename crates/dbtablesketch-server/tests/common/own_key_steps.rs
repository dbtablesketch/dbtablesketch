//! Steps of the tests of a question with a person's own AI key (AI-13): the admin lists the providers of
//! the test, and people set keys for them.

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use serde_json::{Value, json};

use super::assistant_answers::{AskingServer, host_of};
use super::assistant_server::ASSISTANT_PATH;
use super::fake_assistant_provider::{FakeAssistantProvider, ReceivedQuestion};

pub const OWN_KEY_PATH: &str = "/api/account/assistant-key";

pub const OWN_KEY_TEST_PATH: &str = "/api/account/assistant-key/test";

pub const SESSION_PATH: &str = "/api/auth/session";

/// Saves settings of the assistant as the admin and answers them.
pub async fn admin_saves(server: &AskingServer, changes: Value) -> Value {
    let owner_token = server.live.server.owner_token.as_str();
    let body = changes.to_string();
    let saved = server
        .live
        .send(Method::PUT, ASSISTANT_PATH, Some(&body), owner_token)
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    saved.json()
}

/// Lists these providers as the admin and answers their ids.
pub async fn list_providers(
    server: &AskingServer,
    providers: &[(ProviderKind, &FakeAssistantProvider)],
) -> Vec<String> {
    let addresses: Vec<_> = providers
        .iter()
        .enumerate()
        .map(|(number, (kind, provider))| {
            json!({
                "name": format!("Models {number}"),
                "kind": kind.name(),
                "address": format!("{}/v1", provider.address),
            })
        })
        .collect();
    let saved = admin_saves(server, json!({ "own_key_addresses": addresses })).await;
    let listed = saved["own_key_addresses"].as_array().expect("the list");
    listed
        .iter()
        .map(|address| address["id"].as_str().expect("an id").to_owned())
        .collect()
}

/// Saves a key of one's own, or a change to it.
pub async fn save_own_key(server: &AskingServer, session_token: &str, own_key: Value) {
    let body = own_key.to_string();
    let saved = server
        .live
        .send(Method::PUT, OWN_KEY_PATH, Some(&body), session_token)
        .await;
    assert_eq!(saved.status, StatusCode::OK);
}

/// What `GET` answers from this path in this session.
pub async fn read_as(server: &AskingServer, path: &str, session_token: &str) -> Value {
    let answer = server
        .live
        .send(Method::GET, path, None, session_token)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

/// A question of somebody who agreed to ask this provider with their own key.
pub fn question_with_own_key(server: &AskingServer, provider: &FakeAssistantProvider) -> Value {
    let mut question = server.question();
    question["provider_host"] = json!(host_of(provider));
    question["key_owner"] = json!("own");
    question
}

/// Whether the request was sent with this key and no other, in the header of its kind. Nothing here
/// prints a key.
pub fn is_sent_with(question: &ReceivedQuestion, key_text: &str) -> bool {
    let sent_keys: Vec<_> = ["authorization", "x-api-key"]
        .into_iter()
        .filter_map(|name| question.headers.get(name))
        .map(|value| value.strip_prefix("Bearer ").unwrap_or(value))
        .collect();
    sent_keys == [key_text]
}
