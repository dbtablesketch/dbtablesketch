//! Steps of the tests of a question to the assistant: a server whose provider runs inside the test, and
//! the browser's end of the stream it answers with.

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::body::{Body, Bytes};
use axum::http::{Method, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::assistant::settings::{GivenAssistantSettings, ProviderKind};
use dbtablesketch_server::infrastructure::assistant_providers::ProviderOfEachKind;
use dbtablesketch_server::infrastructure::assistant_providers::http_client::ProviderHttpClient;
use dbtablesketch_server::state::AppState;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use super::clock_timer::ClockTimer;
use super::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use super::live_client::LiveServer;
use super::provider_questions::http_client;
use super::sharing_server::{LIBRARY_ID, SharingServer, request_for};

/// How long a test waits for something before it fails. No test waits for this to pass.
const PATIENCE: Duration = Duration::from_secs(30);

/// Where the library is asked about.
pub fn answers_path() -> String {
    format!("/api/diagrams/{LIBRARY_ID}/assistant/answers")
}

/// Waits until the condition holds, and fails the test when it never does.
pub async fn wait_until(what: &str, is_reached: impl Fn() -> bool) {
    let started_at = Instant::now();
    while !is_reached() {
        assert!(started_at.elapsed() < PATIENCE, "never happened: {what}");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

/// The library on one running server with the assistant turned on, and its provider.
pub struct AskingServer {
    pub live: LiveServer,
    pub provider: FakeAssistantProvider,
    /// What the answers wait through. The time of the sessions is another clock.
    pub timer: Arc<ClockTimer>,
}

impl AskingServer {
    /// A server whose provider speaks Chat Completions and gives these answers in turn.
    pub async fn start(test_name: &str, answers: impl IntoIterator<Item = FakeAnswer>) -> Self {
        Self::start_as(test_name, ProviderKind::OpenaiCompatible, answers).await
    }

    pub async fn start_as(
        test_name: &str,
        kind: ProviderKind,
        answers: impl IntoIterator<Item = FakeAnswer>,
    ) -> Self {
        let provider = FakeAssistantProvider::start(answers).await;
        Self::over(test_name, kind, provider, http_client()).await
    }

    /// The same over a provider that runs already, asked through this client.
    pub async fn over(
        test_name: &str,
        kind: ProviderKind,
        provider: FakeAssistantProvider,
        http_client: ProviderHttpClient,
    ) -> Self {
        let server = SharingServer::start(&format!("live-asking-{test_name}")).await;
        Self::on(server, kind, provider, http_client).await
    }

    /// The same on a server whose people have done something already.
    pub async fn on(
        server: SharingServer,
        kind: ProviderKind,
        provider: FakeAssistantProvider,
        http_client: ProviderHttpClient,
    ) -> Self {
        let given = GivenAssistantSettings {
            kind: Some(kind),
            address: Some(format!("{}/v1", provider.address)),
            model: Some("example-model".to_owned()),
            ..GivenAssistantSettings::default()
        };
        Self::with_settings(server, given, provider, http_client).await
    }

    /// A server whose admin has set no provider up. The one here runs and nobody is told of it.
    pub async fn without_instance_provider(test_name: &str) -> Self {
        let provider = FakeAssistantProvider::start([]).await;
        let server = SharingServer::start(&format!("live-asking-{test_name}")).await;
        let given = GivenAssistantSettings::default();
        Self::with_settings(server, given, provider, http_client()).await
    }

    async fn with_settings(
        server: SharingServer,
        given: GivenAssistantSettings,
        provider: FakeAssistantProvider,
        http_client: ProviderHttpClient,
    ) -> Self {
        let timer = ClockTimer::new();
        let state_timer = timer.clone();
        let live = LiveServer::over(server, |state| {
            AppState {
                timer: state_timer,
                assistant_provider: Arc::new(ProviderOfEachKind::new(http_client)),
                ..state
            }
            .with_given_assistant_settings(given)
        })
        .await;
        Self {
            live,
            provider,
            timer,
        }
    }

    /// A question about the library as it was stored first.
    pub fn question(&self) -> Value {
        json!({
            "provider_host": host_of(&self.provider),
            "revision": 1,
            "messages": [{ "author": "person", "text": "Which tables are there?" }],
        })
    }

    /// The response to a question, whose body is still open.
    pub async fn ask_with(&self, question: &Value, session_token: Option<&str>) -> Response {
        let body = question.to_string();
        let request = request_for(Method::POST, &answers_path(), Some(&body), session_token);
        build_router(self.live.state())
            .oneshot(request)
            .await
            .expect("the router always answers")
    }

    /// The owner's question, which is answered.
    pub async fn owner_asks(&self) -> OpenAnswer {
        let owner_token = self.live.server.owner_token.as_str();
        OpenAnswer::of(self.ask_with(&self.question(), Some(owner_token)).await)
    }

    /// The code of the admin's last failure, `None` without one.
    pub async fn last_failure_code(&self) -> Option<String> {
        let database = &self.live.server.database;
        let rows = database
            .text_rows(
                "SELECT COALESCE(last_failure_code, '') FROM assistant_settings",
                &[],
            )
            .await;
        let code = rows.into_iter().flatten().next()?;
        (!code.is_empty()).then_some(code)
    }
}

/// The host a person agrees to.
pub fn host_of(provider: &FakeAssistantProvider) -> String {
    let (_, host) = provider.address.split_once("://").expect("an address");
    host.to_owned()
}

/// The error of a refused question, by its status and code.
pub async fn refusal_of(response: Response) -> (StatusCode, String) {
    let status = response.status();
    let body = response.into_body().collect().await;
    let body: Value = serde_json::from_slice(&body.expect("the body is readable").to_bytes())
        .expect("a refusal is JSON");
    let code = body["error"]["code"].as_str().expect("a code").to_owned();
    (status, code)
}

/// The stream a question is answered with. Dropping it is a browser that goes away.
pub struct OpenAnswer {
    body: Body,
}

impl OpenAnswer {
    pub fn of(response: Response) -> Self {
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()["content-type"], "text/event-stream");
        assert_eq!(response.headers()["cache-control"], "no-store");
        assert_eq!(response.headers()["x-accel-buffering"], "no");
        Self {
            body: response.into_body(),
        }
    }

    /// What the server sent next, a sign of life or one event; `None` once the stream has ended.
    pub async fn next_piece(&mut self) -> Option<String> {
        let frame = tokio::time::timeout(PATIENCE, self.body.frame())
            .await
            .expect("something comes in time")?;
        let bytes: Bytes = frame
            .expect("the body is readable")
            .into_data()
            .expect("the stream has no trailers");
        Some(String::from_utf8(bytes.to_vec()).expect("events are text"))
    }

    /// The next event; `None` once the stream has ended.
    pub async fn next_event(&mut self) -> Option<Value> {
        loop {
            let piece = self.next_piece().await?;
            if piece == SIGN_OF_LIFE {
                continue;
            }
            let json = piece
                .strip_prefix("data: ")
                .and_then(|rest| rest.strip_suffix("\n\n"))
                .unwrap_or_else(|| panic!("no event but {piece:?}"));
            return Some(serde_json::from_str(json).expect("an event is JSON"));
        }
    }

    /// Every event until the end.
    pub async fn rest(mut self) -> Vec<Value> {
        let mut events = Vec::new();
        while let Some(event) = self.next_event().await {
            events.push(event);
        }
        events
    }
}

/// What keeps a connection open.
pub const SIGN_OF_LIFE: &str = ":\n\n";

pub fn text_event(text: &str) -> Value {
    json!({ "type": "text", "text": text })
}

pub fn ended_event() -> Value {
    json!({ "type": "ended", "messages_left": null })
}

/// The codes of the failures among the events.
pub fn failure_codes(events: &[Value]) -> Vec<&str> {
    events
        .iter()
        .filter(|event| event["type"] == "failed")
        .map(|event| event["code"].as_str().expect("a failure has a code"))
        .collect()
}
