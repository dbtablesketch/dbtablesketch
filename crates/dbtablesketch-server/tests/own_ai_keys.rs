//! A person's own AI key (AI-13) over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a key.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::assistant::failure::{AssistantFailure, LastFailure};
use dbtablesketch_server::features::assistant::own_keys::provider_list::addresses_of_environment;
use dbtablesketch_server::features::audit::event::AuditSource;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use serde_json::{Value, json};

use common::assistant_server::{AssistantServer, provider_key, working_assistant_settings};
use common::audit_log::{clear_audit_events, hide_audit_events, member_event, stored_events};
use common::fixed_now;
use common::sharing_server::{Answer, MEMBER_EMAIL};
use common::team_server::MEMBER_USER_ID;
use common::user_requests::delete_own_account;
use common::v1_requests::{make_api_token, v1_request};

const OWN_KEY_PATH: &str = "/api/account/assistant-key";

const OWN_KEY_TEST_PATH: &str = "/api/account/assistant-key/test";

/// The member's request about their own key.
async fn member_sends(server: &AssistantServer, method: Method, body: Option<Value>) -> Answer {
    let body = body.map(|body| body.to_string());
    let token = Some(server.people.member_token.as_str());
    server
        .send(method, OWN_KEY_PATH, body.as_deref(), token)
        .await
}

async fn member_reads(server: &AssistantServer) -> Value {
    let answer = member_sends(server, Method::GET, None).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

/// The member's `PUT`, checked to answer 200.
async fn member_saves(server: &AssistantServer, body: Value) -> Value {
    let answer = member_sends(server, Method::PUT, Some(body)).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

/// The member's `PUT`, checked to be refused with this code.
async fn assert_save_refused(
    server: &AssistantServer,
    body: Value,
    status: StatusCode,
    code: &str,
    case: &str,
) -> Answer {
    let answer = member_sends(server, Method::PUT, Some(body)).await;
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
    answer
}

fn openai_key() -> Value {
    json!({ "provider": "openai", "model": "example-model", "key": provider_key() })
}

/// Every row of the keys, with the encrypted key.
async fn stored_keys(server: &AssistantServer) -> Vec<Vec<String>> {
    server
        .people
        .database
        .text_rows(
            "SELECT user_id, provider, model, encrypted_key FROM assistant_own_keys",
            &[],
        )
        .await
}

/// Adds an address as the admin and answers its id.
async fn add_address(server: &AssistantServer, address: &str) -> String {
    let addresses = json!([
        { "name": "Company models", "kind": "openai_compatible", "address": address }
    ]);
    let saved = server
        .save_accepted(json!({ "own_key_addresses": addresses }))
        .await;
    saved["own_key_addresses"][0]["id"]
        .as_str()
        .expect("an address has an id")
        .to_owned()
}

// AC: AI-13.1
#[tokio::test]
async fn ai_13_1_a_person_sets_changes_and_deletes_the_key_of_their_own_account_alone() {
    let server = AssistantServer::start("own-key").await;
    let nothing_set = json!({
        "providers": [
            {
                "id": "openai", "name": "OpenAI",
                "host": "api.openai.com", "is_encrypted": true,
            },
            {
                "id": "anthropic", "name": "Anthropic",
                "host": "api.anthropic.com", "is_encrypted": true,
            },
        ],
        "provider": null,
        "model": "",
        "key_set": false,
        "uses_instance": false,
        "instance_provider": null,
        "rest_reason": null,
        "last_failure": null,
    });
    assert_eq!(member_reads(&server).await, nothing_set);

    let mut expected = nothing_set.clone();
    expected["provider"] = json!("openai");
    expected["model"] = json!("example-model");
    expected["key_set"] = json!(true);
    assert_eq!(member_saves(&server, openai_key()).await, expected);
    assert_eq!(member_reads(&server).await, expected);

    // With a provider of the instance the person learns its host and model, and can choose it.
    server.save_accepted(working_assistant_settings()).await;
    let change = json!({ "provider": "openai", "model": " other-model ", "uses_instance": true });
    expected["model"] = json!("other-model");
    expected["uses_instance"] = json!(true);
    expected["instance_provider"] = json!({ "host": "api.example.com", "model": "example-model" });
    assert_eq!(member_saves(&server, change).await, expected);

    let owner_token = Some(server.people.owner_token.as_str());
    let of_owner = server
        .send(Method::GET, OWN_KEY_PATH, None, owner_token)
        .await;
    assert_eq!(of_owner.json()["key_set"], false);
    let deleted_by_owner = server
        .send(Method::DELETE, OWN_KEY_PATH, None, owner_token)
        .await;
    assert_eq!(deleted_by_owner.status, StatusCode::NO_CONTENT);
    assert_eq!(member_reads(&server).await["key_set"], true);

    for case in ["the key", "no key"] {
        let deleted = member_sends(&server, Method::DELETE, None).await;
        assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{case}");
    }
    assert!(stored_keys(&server).await.is_empty());
}

// AC: AI-13.1
#[tokio::test]
async fn ai_13_1_the_key_needs_a_session_and_an_api_token_is_none() {
    let server = AssistantServer::start("own-key-session").await;
    let made = make_api_token(
        &server.people,
        &server.people.member_token,
        None,
        "read_write",
    )
    .await;
    for method in [Method::GET, Method::PUT, Method::DELETE] {
        let signed_out = server.send(method.clone(), OWN_KEY_PATH, None, None).await;
        let request = v1_request(method.clone(), OWN_KEY_PATH, Some(&made.token));
        let with_api_token = server.people.send_request(request).await;
        for answer in [signed_out, with_api_token] {
            assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{method}");
        }
    }
}

// AC: AI-13.1
#[tokio::test]
async fn ai_13_1_a_wrong_value_answers_422_with_its_field_and_no_field_takes_an_address() {
    let server = AssistantServer::start("own-key-fields").await;
    let wrong_body = json!({
        "provider": "https://models.example.net/v1",
        "model": "two\nlines",
        "key": "two words",
        "uses_instance": "yes",
        "address": "https://models.example.net/v1",
    });
    let refused = assert_save_refused(
        &server,
        wrong_body,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "wrong values",
    )
    .await;
    let fields = refused.json()["error"]["fields"].clone();
    for (field, code) in [
        ("provider", "provider_invalid"),
        ("model", "model_invalid"),
        ("key", "key_invalid"),
        ("uses_instance", "setting_boolean_required"),
        ("address", "unknown_field"),
    ] {
        assert_eq!(fields[field]["code"], code, "{field}");
    }
    let text = String::from_utf8_lossy(&refused.body).into_owned();
    for value in ["models.example.net", "two words"] {
        assert!(!text.contains(value), "the answer repeats a value");
    }

    for (field, value) in [
        ("provider", Value::Null),
        ("model", json!("  ")),
        ("key", Value::Null),
        ("key", json!("")),
        ("address", json!("https://models.example.net/v1")),
        ("kind", json!("anthropic")),
    ] {
        let mut body = openai_key();
        body[field] = value;
        let status = StatusCode::UNPROCESSABLE_ENTITY;
        assert_save_refused(&server, body, status, "invalid_fields", field).await;
    }
    assert!(stored_keys(&server).await.is_empty());
}

// AC: AI-13.2
#[tokio::test]
async fn ai_13_2_a_stored_key_is_kept_and_never_moves_to_another_provider() {
    let server = AssistantServer::start("own-key-other-provider").await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    let without_key = json!({ "provider": "openai", "model": "example-model" });
    let refused = assert_save_refused(
        &server,
        without_key.clone(),
        status,
        "key_required",
        "a first save",
    )
    .await;
    assert_eq!(
        refused.json()["error"]["fields"]["key"]["code"],
        "key_required"
    );

    member_saves(&server, openai_key()).await;
    let first_row = stored_keys(&server).await;
    let renamed = json!({ "provider": "openai", "model": "other-model" });
    member_saves(&server, renamed).await;
    let renamed_row = stored_keys(&server).await;
    assert_eq!(renamed_row[0][2], "other-model");
    assert!(renamed_row[0][3] == first_row[0][3], "the key was kept");

    let other_provider = json!({ "provider": "anthropic", "model": "other-model" });
    assert_save_refused(
        &server,
        other_provider,
        status,
        "key_required",
        "another provider",
    )
    .await;
    assert!(
        stored_keys(&server).await == renamed_row,
        "nothing was saved"
    );
}

// AC: AI-13.2
#[tokio::test]
async fn ai_13_2_a_key_is_encrypted_for_its_person_its_provider_and_this_instance() {
    let mut server = AssistantServer::start("own-key-encrypted").await;
    let address_id = add_address(&server, "https://models.example.com/v1").await;
    let on_address =
        json!({ "provider": address_id, "model": "example-model", "key": provider_key() });
    assert_eq!(
        member_saves(&server, on_address.clone()).await["rest_reason"],
        Value::Null
    );

    // The admin gives the same entry another address: the key is not for that one.
    let moved = json!([{
        "id": address_id, "name": "Company models",
        "kind": "openai_compatible", "address": "https://models.example.net/v1",
    }]);
    server
        .save_accepted(json!({ "own_key_addresses": moved }))
        .await;
    assert_eq!(member_reads(&server).await["rest_reason"], "key_required");
    assert_save_refused(
        &server,
        json!({ "provider": address_id, "model": "example-model" }),
        StatusCode::UNPROCESSABLE_ENTITY,
        "key_required",
        "the moved address without a key",
    )
    .await;
    assert_eq!(
        member_saves(&server, on_address).await["rest_reason"],
        Value::Null
    );

    // The member's row in the place of the owner's is no key of the owner.
    server
        .people
        .database
        .execute(
            "UPDATE assistant_own_keys SET user_id = (SELECT id FROM users WHERE id <> ?)",
            &[MEMBER_USER_ID],
        )
        .await;
    let owner_token = Some(server.people.owner_token.as_str());
    let of_owner = server
        .send(Method::GET, OWN_KEY_PATH, None, owner_token)
        .await;
    assert_eq!(of_owner.json()["rest_reason"], "key_required");

    member_saves(&server, openai_key()).await;
    server.instance_key = InstanceKey::generate().expect("the system gives random bytes");
    let with_another_key = member_reads(&server).await;
    assert_eq!(with_another_key["rest_reason"], "key_required");
    assert_eq!(with_another_key["key_set"], true);
}

// AC: AI-13.2
#[tokio::test]
async fn ai_13_2_after_a_backup_restored_with_another_instance_key_each_person_enters_theirs_again()
{
    let mut server = AssistantServer::start("own-key-restored").await;
    let owner_token = server.people.owner_token.clone();
    let member_token = server.people.member_token.clone();
    let tokens = [owner_token.as_str(), member_token.as_str()];
    let whole_key = openai_key().to_string();
    for token in tokens {
        let saved = server
            .send(Method::PUT, OWN_KEY_PATH, Some(&whole_key), Some(token))
            .await;
        assert_eq!(saved.status, StatusCode::OK);
    }
    // The database is the one of the backup, and the instance key is not.
    server.instance_key = InstanceKey::generate().expect("the system gives random bytes");

    for token in tokens {
        let read = server
            .send(Method::GET, OWN_KEY_PATH, None, Some(token))
            .await
            .json();
        assert_eq!(read["rest_reason"], "key_required");
        assert_eq!(read["key_set"], true);
        assert_eq!(read["provider"], "openai");
        assert_eq!(read["model"], "example-model");
        let tested = server
            .send(Method::POST, OWN_KEY_TEST_PATH, None, Some(token))
            .await;
        assert_eq!(tested.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(tested.error_code(), "key_required");
    }
    assert_save_refused(
        &server,
        json!({ "provider": "openai", "model": "other-model" }),
        StatusCode::UNPROCESSABLE_ENTITY,
        "key_required",
        "another model without a key",
    )
    .await;
    assert_eq!(stored_keys(&server).await.len(), 2, "no key was deleted");

    // Who enters theirs again helps nobody else.
    let entered = member_saves(&server, openai_key()).await;
    assert_eq!(entered["rest_reason"], Value::Null);
    let of_owner = server
        .send(Method::GET, OWN_KEY_PATH, None, Some(&owner_token))
        .await;
    assert_eq!(of_owner.json()["rest_reason"], "key_required");
}

// AC: AI-13.2
#[tokio::test]
async fn ai_13_2_a_save_does_not_bring_back_a_key_deleted_in_between() {
    let server = AssistantServer::start("own-key-deleted-between").await;
    member_saves(&server, openai_key()).await;
    let own_keys = &server.people.database.database.own_keys;
    let found = own_keys.find_own_key(MEMBER_USER_ID).await;
    let (read_before, _) = found.expect("the key is read").expect("there is a key");
    member_sends(&server, Method::DELETE, None).await;

    let source = AuditSource::by_user(MEMBER_USER_ID, fixed_now());
    let is_saved = own_keys
        .save_own_key(MEMBER_USER_ID, &read_before, true, source)
        .await
        .expect("the database answers");
    assert!(!is_saved);
    assert!(stored_keys(&server).await.is_empty());
}

// AC: AI-13.5
#[tokio::test]
async fn ai_13_5_turned_off_a_key_rests_and_can_only_be_deleted() {
    let server = AssistantServer::start("own-keys-off").await;
    member_saves(&server, openai_key()).await;
    let turned_off = server
        .save_accepted(json!({ "own_keys_allowed": false }))
        .await;
    assert_eq!(turned_off["own_keys_allowed"], false);

    let rests = member_reads(&server).await;
    assert_eq!(rests["rest_reason"], "own_keys_off");
    assert_eq!(rests["key_set"], true);
    assert_save_refused(
        &server,
        openai_key(),
        StatusCode::CONFLICT,
        "own_keys_off",
        "a save while off",
    )
    .await;

    // On again, the same key works.
    server
        .save_accepted(json!({ "own_keys_allowed": true }))
        .await;
    assert_eq!(member_reads(&server).await["rest_reason"], Value::Null);

    server
        .save_accepted(json!({ "own_keys_allowed": false }))
        .await;
    let deleted = member_sends(&server, Method::DELETE, None).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let without_key = member_reads(&server).await;
    assert_eq!(without_key["key_set"], false);
    assert_eq!(without_key["rest_reason"], "own_keys_off");
}

// AC: AI-13.5
#[tokio::test]
async fn ai_13_5_the_admin_lists_addresses_and_sees_how_many_people_use_each() {
    let server = AssistantServer::start("own-key-addresses").await;
    let address_id = add_address(&server, "http://models.example.com:8443/v1/").await;
    let chosen = member_reads(&server).await["providers"][2].clone();
    let expected = json!({
        "id": address_id, "name": "Company models",
        "host": "models.example.com:8443", "is_encrypted": false,
    });
    assert_eq!(chosen, expected, "the person is told the host alone");

    let own_key = json!({ "provider": address_id, "model": "a-model", "key": provider_key() });
    member_saves(&server, own_key).await;
    let listed = server.read().await["own_key_addresses"].clone();
    let expected = json!([{
        "id": address_id, "name": "Company models", "kind": "openai_compatible",
        "address": "http://models.example.com:8443/v1", "people_count": 1,
    }]);
    assert_eq!(listed, expected);

    let other = json!({ "name": "Other", "kind": "anthropic", "address": "https://a.example.com" });
    let with_id = |id: &str, name: &str| {
        json!({
            "id": id, "name": name, "kind": "anthropic", "address": "https://b.example.com",
        })
    };
    for (addresses, case) in [
        (json!("https://a.example.com"), "no list"),
        (json!([{ "name": "Other" }]), "no address"),
        (json!([other, other]), "a name twice"),
        (json!([with_id("openai", "Other")]), "an id nobody gave"),
        (
            json!([with_id(&address_id, "One"), with_id(&address_id, "Two")]),
            "an id twice",
        ),
        (
            json!([{
                "name": "Other", "kind": "anthropic",
                "address": "https://ada@a.example.com",
            }]),
            "a sign-in",
        ),
        (
            json!([{ "name": " ", "kind": "anthropic", "address": "https://a.example.com" }]),
            "no name",
        ),
    ] {
        let refused = server.save(json!({ "own_key_addresses": addresses })).await;
        assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY, "{case}");
        let field = refused.json()["error"]["fields"]["own_key_addresses"].clone();
        assert_eq!(field["code"], "own_key_addresses_invalid", "{case}");
    }

    // Off the list, the key rests and is still there.
    server
        .save_accepted(json!({ "own_key_addresses": [] }))
        .await;
    let rests = member_reads(&server).await;
    assert_eq!(rests["rest_reason"], "address_gone");
    assert_eq!(rests["provider"], json!(address_id));
    assert_eq!(rests["key_set"], true);
}

// AC: AI-13.5
#[tokio::test]
async fn ai_13_5_what_the_environment_sets_is_shown_and_cannot_be_changed() {
    let mut server = AssistantServer::start("own-keys-environment").await;
    let text = "Company models | openai_compatible | https://models.example.com/v1";
    server.given.own_keys_allowed = Some(true);
    server.given.own_key_addresses = addresses_of_environment(text);
    let read = server.read().await;
    assert_eq!(read["own_key_addresses"][0]["name"], "Company models");
    let set_by_environment = json!(["own_keys_allowed", "own_key_addresses"]);
    assert_eq!(read["set_by_environment"], set_by_environment);
    for change in [
        json!({ "own_keys_allowed": false }),
        json!({ "own_key_addresses": [] }),
    ] {
        let refused = server.save(change).await;
        assert_eq!(refused.status, StatusCode::CONFLICT);
        assert_eq!(refused.error_code(), "set_by_environment");
    }

    let provider = member_reads(&server).await["providers"][2]["id"].clone();
    let own_key = json!({ "provider": provider, "model": "a-model", "key": provider_key() });
    assert_eq!(
        member_saves(&server, own_key).await["rest_reason"],
        Value::Null
    );
    server.given.own_keys_allowed = Some(false);
    assert_eq!(member_reads(&server).await["rest_reason"], "own_keys_off");
}

// AC: AI-13.5
#[tokio::test]
async fn ai_13_5_the_switch_works_while_the_instance_s_provider_does_not() {
    let mut server = AssistantServer::start("own-keys-broken-provider").await;
    server.save_accepted(working_assistant_settings()).await;
    server.instance_key = InstanceKey::generate().expect("the system gives random bytes");
    assert_eq!(server.read().await["problem"], "key_required");
    let saved = server
        .save_accepted(json!({ "own_keys_allowed": false }))
        .await;
    assert_eq!(saved["own_keys_allowed"], false);
}

// AC: AI-13.7
#[tokio::test]
async fn ai_13_7_each_change_writes_an_event_with_the_name_of_the_provider() {
    let server = AssistantServer::start("own-key-events").await;
    let database = &server.people.database;
    let event_of = |kind, provider_name: &str| {
        let details = json!({ "ai_provider": provider_name });
        member_event(kind, "", MEMBER_USER_ID, details)
    };

    member_saves(&server, openai_key()).await;
    let set = event_of(AuditKind::AccountAiKeySet, "OpenAI");
    assert_eq!(stored_events(database).await, [set]);

    clear_audit_events(database).await;
    let same = json!({ "provider": "openai", "model": "example-model" });
    member_saves(&server, same).await;
    assert_eq!(stored_events(database).await, [], "nothing changed");
    let other = json!({ "provider": "anthropic", "model": "a-model", "key": provider_key() });
    member_saves(&server, other).await;
    let changed = event_of(AuditKind::AccountAiKeyChanged, "Anthropic");
    assert_eq!(stored_events(database).await, [changed]);

    clear_audit_events(database).await;
    member_sends(&server, Method::DELETE, None).await;
    member_sends(&server, Method::DELETE, None).await;
    let deleted = event_of(AuditKind::AccountAiKeyDeleted, "Anthropic");
    assert_eq!(stored_events(database).await, [deleted]);

    // Without its event no change is stored.
    member_saves(&server, openai_key()).await;
    let stored_before = stored_keys(&server).await;
    hide_audit_events(database).await;
    let other = json!({ "provider": "anthropic", "model": "a-model", "key": provider_key() });
    for (method, body) in [(Method::PUT, Some(other)), (Method::DELETE, None)] {
        let answer = member_sends(&server, method, body).await;
        assert_eq!(answer.status, StatusCode::INTERNAL_SERVER_ERROR);
    }
    assert!(stored_keys(&server).await == stored_before);
}

// AC: AI-13.7
#[tokio::test]
async fn ai_13_7_deleting_the_account_deletes_the_key() {
    let server = AssistantServer::start("own-key-account").await;
    member_saves(&server, openai_key()).await;
    assert_eq!(stored_keys(&server).await.len(), 1);
    let member_token = &server.people.member_token;
    let deleted = delete_own_account(&server.people, MEMBER_EMAIL, member_token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert!(stored_keys(&server).await.is_empty());
}

// AC: AI-13.8
#[tokio::test]
async fn ai_13_8_the_last_failure_is_shown_to_the_person_and_not_to_the_admin() {
    let server = AssistantServer::start("own-key-failure").await;
    member_saves(&server, openai_key()).await;
    let last_failure = LastFailure {
        at: fixed_now(),
        status: Some(401),
        failure: AssistantFailure::KeyRefused,
    };
    let own_keys = &server.people.database.database.own_keys;
    own_keys
        .store_own_key_failure(MEMBER_USER_ID, last_failure)
        .await
        .expect("the failure is stored");
    let told = member_reads(&server).await["last_failure"].clone();
    assert_eq!(told["status"], 401);
    assert_eq!(told["code"], "assistant_key_refused");
    assert_eq!(server.read().await["last_failure"], Value::Null);

    // Another key has not failed yet.
    let entered = member_saves(&server, openai_key()).await;
    assert_eq!(entered["last_failure"], Value::Null);
}
