//! The provider's client (TM-08.1) against a real HTTP server on this machine: what it takes for a
//! discovery document, what it refuses to call, and how long it keeps what it read.

mod common;

use std::time::Duration;

use axum::http::StatusCode;
use dbtablesketch_server::features::single_sign_on::provider::{OpenIdProvider, ProviderProblem};
use dbtablesketch_server::infrastructure::openid_provider::{
    DISCOVERY_KEPT_FOR, DISCOVERY_USABLE_FOR, FAILURE_PAUSE, FAILURE_PAUSE_WHILE_USABLE,
    HttpOpenIdProvider, MAX_ANSWER_BYTES, UNKNOWN_KEY_PAUSE,
};
use serde_json::{Value, json};
use tokio::net::TcpListener;

use common::fake_openid_provider::{
    DISCOVERY_PATH, FakeOpenIdProvider, KEYS_PATH, OtherProviderAnswer, SigningKey,
};
use common::fixed_now;
use common::single_sign_on_server::SHORT_REQUEST_TIMEOUT;

async fn read(provider: &FakeOpenIdProvider) -> Result<(), ProviderProblem> {
    HttpOpenIdProvider::with_request_timeout(SHORT_REQUEST_TIMEOUT)
        .read_discovery(&provider.issuer, fixed_now())
        .await
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_reading_a_provider_asks_for_its_document_and_its_keys() {
    let provider = FakeOpenIdProvider::start().await;
    assert_eq!(read(&provider).await, Ok(()));
    assert_eq!(provider.requested_paths(), [DISCOVERY_PATH, KEYS_PATH]);
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_an_answer_that_is_no_discovery_document_is_refused() {
    let elsewhere = FakeOpenIdProvider::start().await;
    let too_large = format!("{{\"padding\":\"{}\"}}", "a".repeat(MAX_ANSWER_BYTES));
    for path in [DISCOVERY_PATH, KEYS_PATH] {
        for other_answer in [
            OtherProviderAnswer::Status(StatusCode::NOT_FOUND),
            OtherProviderAnswer::Status(StatusCode::INTERNAL_SERVER_ERROR),
            OtherProviderAnswer::Redirect(elsewhere.address(path)),
            OtherProviderAnswer::Text("<html></html>".to_owned()),
            OtherProviderAnswer::Text("{}".to_owned()),
            OtherProviderAnswer::Text(too_large.clone()),
            OtherProviderAnswer::Nothing,
        ] {
            let provider = FakeOpenIdProvider::start().await;
            provider.answer_otherwise(path, Some(other_answer.clone()));
            assert_eq!(
                read(&provider).await,
                Err(ProviderProblem::Unreachable),
                "{path}: {}",
                format!("{other_answer:?}")
                    .chars()
                    .take(80)
                    .collect::<String>()
            );
        }
    }
    assert!(
        elsewhere.requested_paths().is_empty(),
        "no redirect is followed"
    );
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_a_document_this_server_cannot_use_is_refused() {
    for (field, value) in [
        ("authorization_endpoint", Value::Null),
        ("token_endpoint", Value::Null),
        ("jwks_uri", Value::Null),
        (
            "authorization_endpoint",
            json!("http://id.example.com/authorize"),
        ),
        ("token_endpoint", json!("http://id.example.com/token")),
        ("jwks_uri", json!("http://id.example.com/keys")),
        (
            "end_session_endpoint",
            json!("http://id.example.com/sign-out"),
        ),
        ("authorization_endpoint", json!("javascript:alert(1)")),
    ] {
        let provider = FakeOpenIdProvider::start().await;
        provider.change_discovery(field, value.clone());
        assert_eq!(
            read(&provider).await,
            Err(ProviderProblem::Unreachable),
            "{field}: {value}"
        );
    }
    let provider = FakeOpenIdProvider::start().await;
    provider.list_keys(&[]);
    assert_eq!(read(&provider).await, Err(ProviderProblem::Unreachable));

    let provider = FakeOpenIdProvider::start().await;
    provider.change_discovery("end_session_endpoint", Value::Null);
    assert_eq!(read(&provider).await, Ok(()), "signing out there is extra");
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_another_issuer_in_the_document_is_a_mismatch() {
    let provider = FakeOpenIdProvider::start().await;
    for other_issuer in [
        "https://id.example.com".to_owned(),
        format!("{}/", provider.issuer),
    ] {
        provider.change_discovery("issuer", json!(other_issuer));
        assert_eq!(
            read(&provider).await,
            Err(ProviderProblem::IssuerMismatch),
            "{other_issuer}"
        );
    }
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_nobody_listening_is_unreachable() {
    let closed_listener = TcpListener::bind("127.0.0.1:0").await.expect("a free port");
    let address = closed_listener.local_addr().expect("its address");
    drop(closed_listener);
    let client = HttpOpenIdProvider::with_request_timeout(SHORT_REQUEST_TIMEOUT);
    for issuer in [
        format!("http://{address}"),
        // Never called: it is not on this machine and has no https.
        "http://id.example.com".to_owned(),
    ] {
        assert_eq!(
            client.read_discovery(&issuer, fixed_now()).await,
            Err(ProviderProblem::Unreachable),
            "{issuer}"
        );
    }
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_the_document_and_the_keys_are_kept_for_a_while() {
    let provider = FakeOpenIdProvider::start().await;
    let client = HttpOpenIdProvider::default();
    let read_at = fixed_now();
    let almost_over = DISCOVERY_KEPT_FOR - Duration::from_secs(1);
    for now in [read_at, read_at + almost_over] {
        client
            .discovery(&provider.issuer, now)
            .await
            .expect("the provider answers");
        assert_eq!(provider.requested_paths().len(), 2, "read once");
    }
    client
        .discovery(&provider.issuer, read_at + DISCOVERY_KEPT_FOR)
        .await
        .expect("the provider answers");
    assert_eq!(provider.requested_paths().len(), 4, "read again");

    let other_provider = FakeOpenIdProvider::start().await;
    let discovery = client
        .discovery(&other_provider.issuer, read_at + DISCOVERY_KEPT_FOR)
        .await
        .expect("the provider answers");
    assert_eq!(discovery.issuer().as_str(), other_provider.issuer);
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_an_unknown_key_has_the_keys_read_again_at_most_once_a_minute() {
    let provider = FakeOpenIdProvider::start().await;
    let client = HttpOpenIdProvider::with_request_timeout(SHORT_REQUEST_TIMEOUT);
    let read_at = fixed_now();
    client
        .discovery(&provider.issuer, read_at)
        .await
        .expect("the provider answers");
    let new_key = SigningKey::new("second-key");
    provider.list_keys(&[&provider.signing_key, &new_key]);

    let almost_over = UNKNOWN_KEY_PAUSE - Duration::from_secs(1);
    let too_early = client
        .discovery_for_unknown_key(&provider.issuer, read_at + almost_over)
        .await
        .expect("what is kept is answered");
    assert_eq!(too_early.jwks().keys().len(), 1);
    assert_eq!(provider.requested_paths().len(), 2);

    let looked_for_at = read_at + UNKNOWN_KEY_PAUSE;
    let read_again = client
        .discovery_for_unknown_key(&provider.issuer, looked_for_at)
        .await
        .expect("the provider answers");
    assert_eq!(read_again.jwks().keys().len(), 2);
    assert_eq!(provider.requested_paths().len(), 4);

    // A provider that is down is asked no more often, and what is kept stays.
    let status = OtherProviderAnswer::Status(StatusCode::SERVICE_UNAVAILABLE);
    provider.answer_otherwise(DISCOVERY_PATH, Some(status));
    let failed_at = looked_for_at + UNKNOWN_KEY_PAUSE;
    let failed = client
        .discovery_for_unknown_key(&provider.issuer, failed_at)
        .await;
    assert_eq!(failed.err(), Some(ProviderProblem::Unreachable));
    assert_eq!(provider.requested_paths().len(), 5);
    let kept = client
        .discovery_for_unknown_key(&provider.issuer, failed_at + almost_over)
        .await
        .expect("what is kept is answered");
    assert_eq!(kept.jwks().keys().len(), 2);
    assert_eq!(provider.requested_paths().len(), 5);
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_everybody_who_waits_for_a_provider_that_hangs_gets_its_one_failure() {
    let provider = FakeOpenIdProvider::start().await;
    provider.answer_otherwise(DISCOVERY_PATH, Some(OtherProviderAnswer::Nothing));
    let client = HttpOpenIdProvider::with_request_timeout(SHORT_REQUEST_TIMEOUT);
    let asked_at = fixed_now();
    let ask = |now| client.discovery(&provider.issuer, now);
    let answers = tokio::join!(
        ask(asked_at),
        ask(asked_at),
        ask(asked_at),
        ask(asked_at),
        ask(asked_at)
    );
    for answer in [answers.0, answers.1, answers.2, answers.3, answers.4] {
        assert_eq!(answer.err(), Some(ProviderProblem::Unreachable));
    }
    assert_eq!(provider.requested_paths().len(), 1, "it is asked once");

    // The pause begins when the failure is known, here the timeout after it was asked.
    provider.answer_otherwise(DISCOVERY_PATH, None);
    let still_paused = ask(asked_at + FAILURE_PAUSE).await;
    assert_eq!(still_paused.err(), Some(ProviderProblem::Unreachable));
    assert_eq!(provider.requested_paths().len(), 1);
    let after_pause = asked_at + FAILURE_PAUSE + Duration::from_secs(60);
    assert!(ask(after_pause).await.is_ok(), "it is asked again");
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_what_was_read_is_used_a_while_longer_when_the_provider_is_down() {
    let provider = FakeOpenIdProvider::start().await;
    let client = HttpOpenIdProvider::with_request_timeout(SHORT_REQUEST_TIMEOUT);
    let read_at = fixed_now();
    let ask = |now| client.discovery(&provider.issuer, now);
    assert!(ask(read_at).await.is_ok());
    let status = OtherProviderAnswer::Status(StatusCode::SERVICE_UNAVAILABLE);
    provider.answer_otherwise(DISCOVERY_PATH, Some(status));

    let due_at = read_at + DISCOVERY_KEPT_FOR;
    assert!(ask(due_at).await.is_ok(), "what is kept is used");
    assert_eq!(provider.requested_paths().len(), 3, "it was asked");
    let in_pause = due_at + FAILURE_PAUSE_WHILE_USABLE - Duration::from_secs(1);
    assert!(ask(in_pause).await.is_ok());
    assert_eq!(provider.requested_paths().len(), 3, "nobody waits for it");
    let too_old = ask(read_at + DISCOVERY_USABLE_FOR).await;
    assert_eq!(too_old.err(), Some(ProviderProblem::Unreachable));

    // Another issuer in the document is an answer, not a failure to wait out.
    provider.answer_otherwise(DISCOVERY_PATH, None);
    let client = HttpOpenIdProvider::with_request_timeout(SHORT_REQUEST_TIMEOUT);
    let ask = |now| client.discovery(&provider.issuer, now);
    assert!(ask(read_at).await.is_ok());
    provider.change_discovery("issuer", json!("https://id.example.com"));
    let mismatch = ask(due_at).await;
    assert_eq!(mismatch.err(), Some(ProviderProblem::IssuerMismatch));
}
