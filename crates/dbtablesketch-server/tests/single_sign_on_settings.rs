//! The single sign-on settings (TM-08.1) over the real router, a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set) and a fake provider on this machine. No assertion
//! message prints a client secret.

mod common;

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::SecretSetting;
use dbtablesketch_server::features::single_sign_on::settings::GivenSingleSignOnSettings;
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use dbtablesketch_server::infrastructure::openid_provider::HttpOpenIdProvider;
use serde_json::{Value, json};

use common::fake_openid_provider::{DISCOVERY_PATH, FakeOpenIdProvider, OtherProviderAnswer};
use common::sharing_server::Answer;
use common::single_sign_on_server::{
    SHORT_REQUEST_TIMEOUT, SINGLE_SIGN_ON_PATH, SingleSignOnServer, client_secret,
    working_single_sign_on_settings,
};
use common::test_password;

/// What a new instance answers.
fn new_instance_settings() -> Value {
    json!({
        "problem": null,
        "issuer": "",
        "client_id": "",
        "client_secret_set": false,
        "button_name": "",
        "sso_creates_accounts": false,
        "required_claim": "",
        "required_claim_value": "",
        "sso_groups_claim": "",
        "sso_session_hours": 24,
        "password_sign_in": true,
        "people_not_connected": null,
        "public_url_set": true,
        "redirect_address": "https://diagrams.example.com/api/auth/oidc/callback",
        "set_by_environment": [],
    })
}

/// Checks a refusal's status and code.
fn assert_refused(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

/// The refused fields and their codes, by name.
fn refused_fields(answer: &Answer) -> Vec<(String, String)> {
    let body = answer.json();
    let fields = body["error"]["fields"]
        .as_object()
        .expect("the answer lists the fields");
    let mut codes: Vec<_> = fields
        .iter()
        .map(|(name, field)| {
            let code = field["code"].as_str().expect("a field has a code");
            (name.clone(), code.to_owned())
        })
        .collect();
    codes.sort_unstable();
    codes
}

fn assert_refused_field(answer: &Answer, field: &str, code: &str, case: &str) {
    assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{case}");
    assert_eq!(
        refused_fields(answer),
        [(field.to_owned(), code.to_owned())],
        "{case}"
    );
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_only_the_instance_admin_reads_and_changes_the_settings() {
    let server = SingleSignOnServer::start("forbidden").await;
    let provider = FakeOpenIdProvider::start().await;
    let body = working_single_sign_on_settings(&provider.issuer).to_string();
    let member = Some(server.people.member_token.as_str());
    for (session_token, status, code) in [
        (member, StatusCode::FORBIDDEN, "forbidden"),
        (None, StatusCode::UNAUTHORIZED, "unauthenticated"),
    ] {
        let read = server
            .send(Method::GET, SINGLE_SIGN_ON_PATH, None, session_token)
            .await;
        assert_refused(&read, status, code, "a read");
        for body in [body.as_str(), "{}", "not JSON"] {
            let save = server
                .send(Method::PUT, SINGLE_SIGN_ON_PATH, Some(body), session_token)
                .await;
            assert_refused(&save, status, code, "a save");
        }
    }
    assert!(server.stored_rows().await.is_empty());
    assert!(provider.requested_paths().is_empty());
    assert_eq!(server.read().await, new_instance_settings());
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_the_admin_sets_a_provider_and_takes_it_away_again() {
    let server = SingleSignOnServer::start("set").await;
    let provider = FakeOpenIdProvider::start().await;
    assert!(server.working_settings().await.is_none());

    let saved = server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    let mut expected = new_instance_settings();
    expected["issuer"] = json!(provider.issuer);
    expected["client_id"] = json!("diagrams");
    expected["client_secret_set"] = json!(true);
    expected["button_name"] = json!("Example");
    expected["people_not_connected"] = json!(2);
    assert_eq!(saved, expected);
    assert_eq!(server.read().await, expected);
    assert!(server.signs_in_with_the_client_secret().await);
    assert_eq!(provider.requested_paths().len(), 2);

    // The rest can be changed while the provider is down.
    let status = OtherProviderAnswer::Status(StatusCode::SERVICE_UNAVAILABLE);
    provider.answer_otherwise(DISCOVERY_PATH, Some(status));
    let rest = json!({
        "sso_creates_accounts": true,
        "required_claim": "groups",
        "required_claim_value": "diagrams",
        "sso_groups_claim": "https://example.com/groups",
        "sso_session_hours": 720,
        "password_sign_in": false,
    });
    let saved = server.save_accepted(rest.clone()).await;
    for (name, value) in rest.as_object().expect("an object") {
        assert_eq!(&saved[name], value, "{name}");
    }
    server
        .save_accepted(json!({ "password_sign_in": true }))
        .await;
    assert!(server.signs_in_with_the_client_secret().await);

    let without_provider = server.save_accepted(json!({ "issuer": "" })).await;
    assert_eq!(without_provider["client_secret_set"], false);
    assert!(server.working_settings().await.is_none());
    let rows = server.stored_rows().await;
    let stored: Value = serde_json::from_str(&rows[0][1]).expect("the row is JSON");
    assert_eq!(stored["encrypted_client_secret"], Value::Null);
}

// AC: TM-08.1, TM-10.1
#[tokio::test]
async fn tm_08_1_everybody_can_read_what_a_working_provider_is_called_and_nothing_more() {
    let mut server = SingleSignOnServer::start("public-name").await;
    let provider = FakeOpenIdProvider::start().await;
    async fn read_public(server: &SingleSignOnServer) -> Value {
        let answer = server
            .send(Method::GET, "/api/instance/public", None, None)
            .await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }
    let before = read_public(&server).await;
    assert_eq!(before.get("provider_name"), None);

    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    let mut expected = before.clone();
    expected["provider_name"] = json!("Example");
    assert_eq!(read_public(&server).await, expected);
    server.save_accepted(json!({ "button_name": "" })).await;
    expected["provider_name"] = json!("single sign-on");
    assert_eq!(read_public(&server).await, expected);

    // Nobody can sign in there without the address the provider sends people back to.
    server.public_url = None;
    assert_eq!(read_public(&server).await.get("provider_name"), None);
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_a_provider_that_cannot_be_used_is_not_saved() {
    let mut server = SingleSignOnServer::start("unusable").await;
    let client = HttpOpenIdProvider::with_request_timeout(SHORT_REQUEST_TIMEOUT);
    server.openid_provider = Arc::new(client);
    let provider = FakeOpenIdProvider::start().await;
    let settings = working_single_sign_on_settings(&provider.issuer);

    provider.answer_otherwise(DISCOVERY_PATH, Some(OtherProviderAnswer::Nothing));
    let unreachable = server.save(settings.clone()).await;
    assert_eq!(unreachable.error_code(), "issuer_unreachable");
    assert_refused_field(&unreachable, "issuer", "issuer_unreachable", "no answer");

    provider.answer_otherwise(DISCOVERY_PATH, None);
    provider.change_discovery("issuer", json!("https://id.example.com"));
    let mismatch = server.save(settings).await;
    assert_eq!(mismatch.error_code(), "issuer_mismatch");
    assert_refused_field(&mismatch, "issuer", "issuer_mismatch", "another issuer");
    assert!(
        !String::from_utf8_lossy(&mismatch.body).contains("id.example.com"),
        "the answer repeats nothing of the provider"
    );
    assert!(server.stored_rows().await.is_empty());

    // A provider that worked stays when the next one does not.
    provider.change_discovery("issuer", json!(provider.issuer));
    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    let stored_before = server.stored_rows().await;
    let other_provider = FakeOpenIdProvider::start().await;
    other_provider.change_discovery("token_endpoint", Value::Null);
    let refused = server
        .save(working_single_sign_on_settings(&other_provider.issuer))
        .await;
    assert_refused_field(&refused, "issuer", "issuer_unreachable", "the next one");
    assert!(
        server.stored_rows().await == stored_before,
        "nothing was saved"
    );
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_a_wrong_value_answers_422_with_every_refused_field() {
    let server = SingleSignOnServer::start("fields").await;
    let refused = server
        .save(json!({
            "issuer": "http://id.example.com",
            "client_id": "two\nlines",
            "client_secret": "",
            "button_name": "a".repeat(51),
            "sso_creates_accounts": "yes",
            "required_claim": 1,
            "required_claim_value": ["diagrams"],
            "sso_groups_claim": "two\nlines",
            "sso_session_hours": 721,
            "password_sign_in": null,
            "colour": "blue",
        }))
        .await;
    assert_refused(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "wrong values",
    );
    let expected = [
        ("button_name", "button_name_invalid"),
        ("client_id", "client_id_invalid"),
        ("client_secret", "client_secret_invalid"),
        ("colour", "unknown_setting"),
        ("issuer", "issuer_invalid"),
        ("password_sign_in", "setting_boolean_required"),
        ("required_claim", "claim_invalid"),
        ("required_claim_value", "claim_invalid"),
        ("sso_creates_accounts", "setting_boolean_required"),
        ("sso_groups_claim", "claim_invalid"),
        ("sso_session_hours", "session_hours_invalid"),
    ]
    .map(|(name, code)| (name.to_owned(), code.to_owned()));
    assert_eq!(refused_fields(&refused), expected);
    assert!(server.stored_rows().await.is_empty());
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_a_provider_needs_everything_that_belongs_to_it() {
    let mut server = SingleSignOnServer::start("incomplete").await;
    let provider = FakeOpenIdProvider::start().await;
    for (field, value, refused_field, code) in [
        ("client_id", json!(""), "client_id", "client_id_required"),
        (
            "client_secret",
            Value::Null,
            "client_secret",
            "client_secret_required",
        ),
        ("issuer", json!(""), "issuer", "issuer_required"),
        (
            "required_claim",
            json!("groups"),
            "required_claim_value",
            "required_claim_value_required",
        ),
        (
            "required_claim_value",
            json!("diagrams"),
            "required_claim",
            "required_claim_required",
        ),
    ] {
        let mut settings = working_single_sign_on_settings(&provider.issuer);
        settings[field] = value;
        let refused = server.save(settings).await;
        assert_refused_field(&refused, refused_field, code, field);
    }
    let without_provider = server.save(json!({ "password_sign_in": false })).await;
    assert_refused_field(
        &without_provider,
        "password_sign_in",
        "provider_required",
        "no way to sign in",
    );

    server.public_url = None;
    let refused = server
        .save(working_single_sign_on_settings(&provider.issuer))
        .await;
    assert_refused(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "public_url_required",
        "no public URL",
    );
    let without_public_url = server.read().await;
    assert_eq!(without_public_url["public_url_set"], false);
    assert_eq!(without_public_url["redirect_address"], Value::Null);
    assert!(server.stored_rows().await.is_empty());
    assert!(provider.requested_paths().is_empty());
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_a_stored_secret_is_kept_but_never_goes_to_another_provider() {
    let server = SingleSignOnServer::start("other-provider").await;
    let provider = FakeOpenIdProvider::start().await;
    let other_provider = FakeOpenIdProvider::start().await;
    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    let renamed = server.save_accepted(json!({ "button_name": "Shop" })).await;
    assert_eq!(renamed["client_secret_set"], true);
    assert!(server.signs_in_with_the_client_secret().await);

    let stored_before = server.stored_rows().await;
    for change in [
        json!({ "issuer": other_provider.issuer }),
        json!({ "client_id": "other" }),
    ] {
        let refused = server.save(change.clone()).await;
        let case = change.to_string();
        assert_eq!(refused.error_code(), "client_secret_required", "{case}");
        assert_refused_field(&refused, "client_secret", "client_secret_required", &case);
    }
    assert!(
        server.stored_rows().await == stored_before,
        "nothing was saved"
    );
    assert!(other_provider.requested_paths().is_empty());

    // Taken away first, the secret is gone before the other provider comes.
    server.save_accepted(json!({ "issuer": "" })).await;
    let refused = server
        .save(json!({ "issuer": other_provider.issuer }))
        .await;
    assert_eq!(refused.error_code(), "client_secret_required");

    server
        .save_accepted(working_single_sign_on_settings(&other_provider.issuer))
        .await;
    assert!(server.signs_in_with_the_client_secret().await);
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_with_another_instance_key_the_secret_must_be_entered_again() {
    let mut server = SingleSignOnServer::start("other-key").await;
    let provider = FakeOpenIdProvider::start().await;
    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    server.instance_key = InstanceKey::generate().expect("the system gives random bytes");
    let read = server.read().await;
    assert_eq!(read["client_secret_set"], false);
    assert_eq!(read["problem"], "client_secret_required");
    assert!(server.working_settings().await.is_none());

    server
        .save_accepted(json!({ "client_secret": client_secret() }))
        .await;
    assert!(server.signs_in_with_the_client_secret().await);
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_the_environment_wins_over_the_page_and_cannot_be_changed_there() {
    let mut server = SingleSignOnServer::start("environment").await;
    let provider = FakeOpenIdProvider::start().await;
    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    server.given = GivenSingleSignOnSettings {
        issuer: Some("https://id.example.com".to_owned()),
        client_id: Some("operator".to_owned()),
        client_secret: Some(SecretSetting::new(test_password("copper kettle ", 2))),
        session_hours: Some(8),
        ..GivenSingleSignOnSettings::default()
    };
    let read = server.read().await;
    assert_eq!(read["issuer"], "https://id.example.com");
    assert_eq!(read["client_id"], "operator");
    assert_eq!(read["sso_session_hours"], 8);
    assert_eq!(read["button_name"], "Example");
    assert_eq!(read["problem"], Value::Null);
    assert_eq!(
        read["set_by_environment"],
        json!(["issuer", "client_id", "client_secret", "sso_session_hours"])
    );
    let settings = server.working_settings().await.expect("it works");
    assert!(
        settings.client_secret == server.given.client_secret,
        "the given secret is used"
    );

    let stored_before = server.stored_rows().await;
    let refused = server
        .save(json!({ "issuer": provider.issuer, "sso_session_hours": 0, "button_name": "Shop" }))
        .await;
    assert_refused(
        &refused,
        StatusCode::CONFLICT,
        "set_by_environment",
        "fields of the environment",
    );
    let expected =
        ["issuer", "sso_session_hours"].map(|name| (name.to_owned(), "set_by_environment".into()));
    assert_eq!(refused_fields(&refused), expected);
    assert!(
        server.stored_rows().await == stored_before,
        "nothing was saved"
    );
    let renamed = server.save_accepted(json!({ "button_name": "Shop" })).await;
    assert_eq!(renamed["button_name"], "Shop");
}

// AC: TM-08.1
#[tokio::test]
async fn tm_08_1_a_secret_and_a_provider_from_two_places_never_meet() {
    let mut server = SingleSignOnServer::start("two-places").await;
    let provider = FakeOpenIdProvider::start().await;
    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;

    // The page's secret with a provider of the environment.
    server.given.issuer = Some("https://id.example.com".to_owned());
    let read = server.read().await;
    assert_eq!(read["client_secret_set"], false);
    assert_eq!(read["problem"], "client_secret_required");
    assert!(server.working_settings().await.is_none());

    // The environment's secret with a provider of the page.
    server.given = GivenSingleSignOnSettings {
        client_secret: Some(SecretSetting::new(test_password("copper kettle ", 2))),
        ..GivenSingleSignOnSettings::default()
    };
    let read = server.read().await;
    assert_eq!(read["issuer"], "");
    assert_eq!(read["client_id"], "");
    assert!(server.working_settings().await.is_none());
    let refused = server.save(json!({ "issuer": provider.issuer })).await;
    assert_refused(
        &refused,
        StatusCode::CONFLICT,
        "set_by_environment",
        "the provider of a given secret",
    );
}
