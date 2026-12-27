//! The email settings (SV-11.1 to SV-11.3) over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a password.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::SecretSetting;
use dbtablesketch_server::features::email::settings::{GivenEmailSettings, SmtpSecurity};
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use serde_json::{Value, json};

use common::email_server::{EMAIL_PATH, EmailServer, mail_password, working_email_settings};
use common::sharing_server::Answer;
use common::test_password;

/// What a new instance answers.
fn new_instance_email_settings() -> Value {
    json!({
        "enabled": false,
        "problem": null,
        "host": "",
        "port": 587,
        "security": "starttls",
        "username": "",
        "password_set": false,
        "sender_address": "",
        "sender_name": "",
        "public_url_set": true,
        "set_by_environment": [],
    })
}

/// The answer to [`working_email_settings`].
fn working_answer() -> Value {
    json!({
        "enabled": true,
        "problem": null,
        "host": "smtp.example.com",
        "port": 587,
        "security": "starttls",
        "username": "diagrams",
        "password_set": true,
        "sender_address": "diagrams@example.com",
        "sender_name": "Diagrams",
        "public_url_set": true,
        "set_by_environment": [],
    })
}

/// Checks a refusal's status and code.
fn assert_refused(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

/// The refused fields and their codes, in the answer's order.
fn refused_fields(answer: &Answer) -> Vec<(String, String)> {
    let body = answer.json();
    let fields = body["error"]["fields"]
        .as_object()
        .expect("the answer lists the fields");
    fields
        .iter()
        .map(|(name, field)| {
            let code = field["code"].as_str().expect("a field has a code");
            (name.clone(), code.to_owned())
        })
        .collect()
}

// AC: SV-11.1
#[tokio::test]
async fn sv_11_1_only_the_instance_admin_reads_and_changes_the_email_settings() {
    let server = EmailServer::start("forbidden").await;
    let body = working_email_settings().to_string();
    let member = Some(server.people.member_token.as_str());
    for (session_token, status, code) in [
        (member, StatusCode::FORBIDDEN, "forbidden"),
        (None, StatusCode::UNAUTHORIZED, "unauthenticated"),
    ] {
        let read = server
            .send(Method::GET, EMAIL_PATH, None, session_token)
            .await;
        assert_refused(&read, status, code, "a read");
        for body in [body.as_str(), "{}", "not JSON"] {
            let save = server
                .send(Method::PUT, EMAIL_PATH, Some(body), session_token)
                .await;
            assert_refused(&save, status, code, "a save");
        }
    }
    assert!(server.stored_rows().await.is_empty());
    assert_eq!(server.read().await, new_instance_email_settings());
}

// AC: SV-11.1
#[tokio::test]
async fn sv_11_1_the_admin_turns_email_on_and_off_again() {
    let server = EmailServer::start("on-and-off").await;
    assert!(server.working_settings().await.is_none());

    let saved = server.save_accepted(working_email_settings()).await;
    assert_eq!(saved, working_answer());
    assert_eq!(server.read().await, working_answer());
    assert!(server.sends_with_the_mail_password().await);

    let turned_off = server.save_accepted(json!({ "enabled": false })).await;
    assert_eq!(turned_off["enabled"], false);
    assert_eq!(turned_off["host"], "smtp.example.com");
    assert!(server.working_settings().await.is_none());

    // Turned on again, the password is still there.
    server.save_accepted(json!({ "enabled": true })).await;
    assert!(server.sends_with_the_mail_password().await);
}

// AC: SV-11.1
#[tokio::test]
async fn sv_11_1_a_wrong_value_answers_422_with_every_refused_field() {
    let server = EmailServer::start("fields").await;
    let refused = server
        .save(json!({
            "enabled": "yes",
            "host": "smtp.example.com:587",
            "port": 0,
            "security": "ssl",
            "username": "two\nlines",
            "password": "",
            "sender_address": "diagrams",
            "sender_name": "Diagrams\r\nBcc: grace@example.com",
            "colour": "blue",
        }))
        .await;
    assert_refused(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "wrong values",
    );
    let mut fields = refused_fields(&refused);
    fields.sort_unstable();
    let expected = [
        ("colour", "unknown_setting"),
        ("enabled", "setting_boolean_required"),
        ("host", "host_invalid"),
        ("password", "password_invalid"),
        ("port", "port_invalid"),
        ("security", "security_invalid"),
        ("sender_address", "sender_address_invalid"),
        ("sender_name", "sender_name_invalid"),
        ("username", "username_invalid"),
    ]
    .map(|(name, code)| (name.to_owned(), code.to_owned()));
    assert_eq!(fields, expected);

    let incomplete = server.save(json!({ "enabled": true })).await;
    let mut fields = refused_fields(&incomplete);
    fields.sort_unstable();
    let expected = [
        ("host", "host_required"),
        ("sender_address", "sender_address_required"),
    ]
    .map(|(name, code)| (name.to_owned(), code.to_owned()));
    assert_eq!(fields, expected);

    let without_username = server.save(json!({ "password": mail_password() })).await;
    assert_eq!(
        refused_fields(&without_username),
        [("username".to_owned(), "username_required".to_owned())]
    );
    assert!(server.stored_rows().await.is_empty());
}

// AC: SV-11.1
#[tokio::test]
async fn sv_11_1_email_needs_the_public_url() {
    let mut server = EmailServer::start("public-url").await;
    let public_url = server.public_url.take();
    let refused = server.save(working_email_settings()).await;
    assert_refused(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "public_url_required",
        "turning email on",
    );
    assert!(server.stored_rows().await.is_empty());
    // The page learns it before anybody turns email on.
    assert_eq!(server.read().await["public_url_set"], false);

    server.public_url = public_url;
    server.save_accepted(working_email_settings()).await;
    server.public_url = None;
    assert_eq!(server.read().await["problem"], "public_url_required");
    assert!(server.working_settings().await.is_none());
    server.save_accepted(json!({ "enabled": false })).await;
}

// AC: SV-11.2
#[tokio::test]
async fn sv_11_2_a_stored_password_is_kept_but_never_goes_to_another_server() {
    let server = EmailServer::start("other-server").await;
    server.save_accepted(working_email_settings()).await;

    let renamed = server
        .save_accepted(json!({ "sender_name": "Shop diagrams" }))
        .await;
    assert_eq!(renamed["password_set"], true);
    assert!(server.sends_with_the_mail_password().await);

    let stored_before = server.stored_rows().await;
    for change in [
        json!({ "host": "smtp.example.net" }),
        json!({ "port": 2525 }),
        json!({ "security": "tls" }),
        // Turned off first, the change would only be a step on the way.
        json!({ "enabled": false, "host": "smtp.example.net" }),
    ] {
        let refused = server.save(change.clone()).await;
        assert_refused(
            &refused,
            StatusCode::UNPROCESSABLE_ENTITY,
            "password_required",
            &change.to_string(),
        );
        assert_eq!(
            refused_fields(&refused),
            [("password".to_owned(), "password_required".to_owned())]
        );
    }
    assert!(
        server.stored_rows().await == stored_before,
        "nothing was saved"
    );

    let moved = server
        .save_accepted(json!({ "host": "smtp.example.net", "password": mail_password() }))
        .await;
    assert_eq!(moved["host"], "smtp.example.net");
    assert!(server.sends_with_the_mail_password().await);
}

// AC: SV-11.2
#[tokio::test]
async fn sv_11_2_a_password_can_be_forgotten() {
    let server = EmailServer::start("forgotten").await;
    server.save_accepted(working_email_settings()).await;
    let still_needed = server.save(json!({ "password": null })).await;
    assert_refused(
        &still_needed,
        StatusCode::UNPROCESSABLE_ENTITY,
        "password_required",
        "a username without a password",
    );

    let without_sign_in = server.save_accepted(json!({ "username": "" })).await;
    assert_eq!(without_sign_in["password_set"], false);
    assert_eq!(without_sign_in["problem"], Value::Null);
    let settings = server.working_settings().await.expect("email works");
    assert!(settings.password.is_none());
    let rows = server.stored_rows().await;
    let stored: Value = serde_json::from_str(&rows[0][1]).expect("the row is JSON");
    assert_eq!(stored["encrypted_password"], Value::Null);
}

// AC: SV-11.3
#[tokio::test]
async fn sv_11_3_the_environment_wins_over_the_page_and_cannot_be_changed_there() {
    let mut server = EmailServer::start("environment").await;
    server.save_accepted(working_email_settings()).await;
    server.given = GivenEmailSettings {
        host: Some("mail.example.org".to_owned()),
        port: Some(465),
        security: Some(SmtpSecurity::Tls),
        username: Some("operator".to_owned()),
        password: Some(SecretSetting::new(test_password("copper kettle ", 2))),
        ..GivenEmailSettings::default()
    };
    let read = server.read().await;
    assert_eq!(read["host"], "mail.example.org");
    assert_eq!(read["port"], 465);
    assert_eq!(read["security"], "tls");
    assert_eq!(read["username"], "operator");
    assert_eq!(read["sender_address"], "diagrams@example.com");
    assert_eq!(read["problem"], Value::Null);
    assert_eq!(
        read["set_by_environment"],
        json!([
            "enabled", "host", "port", "security", "username", "password"
        ])
    );
    let settings = server.working_settings().await.expect("email works");
    assert!(
        settings.password == server.given.password,
        "the given password is used"
    );

    let stored_before = server.stored_rows().await;
    let refused = server
        .save(json!({ "host": "smtp.example.net", "port": "wrong", "sender_name": "Shop" }))
        .await;
    assert_refused(
        &refused,
        StatusCode::CONFLICT,
        "set_by_environment",
        "fields of the environment",
    );
    let mut fields = refused_fields(&refused);
    fields.sort_unstable();
    let expected = ["host", "port"].map(|name| (name.to_owned(), "set_by_environment".to_owned()));
    assert_eq!(fields, expected);
    assert!(
        server.stored_rows().await == stored_before,
        "nothing was saved"
    );

    let renamed = server.save_accepted(json!({ "sender_name": "Shop" })).await;
    assert_eq!(renamed["sender_name"], "Shop");
}

// AC: SV-11.2
// AC: SV-11.3
#[tokio::test]
async fn sv_11_3_a_password_and_a_server_from_two_places_never_meet() {
    let mut server = EmailServer::start("two-places").await;
    server.save_accepted(working_email_settings()).await;

    // The page's password with a server of the environment.
    server.given.host = Some("mail.example.org".to_owned());
    let read = server.read().await;
    assert_eq!(read["password_set"], false);
    assert_eq!(read["problem"], "password_required");
    assert!(server.working_settings().await.is_none());

    // The environment's password with the page's server.
    server.given = GivenEmailSettings {
        password: Some(SecretSetting::new(test_password("copper kettle ", 2))),
        ..GivenEmailSettings::default()
    };
    let read = server.read().await;
    assert_eq!(read["host"], "");
    assert_eq!(read["problem"], "host_required");
    assert!(server.working_settings().await.is_none());
    let refused = server.save(json!({ "host": "smtp.example.net" })).await;
    assert_refused(
        &refused,
        StatusCode::CONFLICT,
        "set_by_environment",
        "a server for the environment's password",
    );
}

// AC: SV-11.3
#[tokio::test]
async fn sv_11_3_with_another_key_email_is_off_until_the_password_is_entered_again() {
    let mut server = EmailServer::start("another-key").await;
    server.save_accepted(working_email_settings()).await;
    server.instance_key = InstanceKey::generate().expect("the system gives random bytes");

    let read = server.read().await;
    assert_eq!(read["enabled"], true);
    assert_eq!(read["password_set"], false);
    assert_eq!(read["problem"], "password_required");
    assert!(server.working_settings().await.is_none());
    let refused = server.save(json!({ "sender_name": "Shop" })).await;
    assert_refused(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "password_required",
        "another field",
    );

    let entered = server
        .save_accepted(json!({ "password": mail_password() }))
        .await;
    assert_eq!(entered, working_answer());
    assert!(server.sends_with_the_mail_password().await);
}

// AC: SV-11.5
#[tokio::test]
async fn sv_11_5_a_username_without_security_is_refused() {
    let server = EmailServer::start("insecure").await;
    let mut settings = working_email_settings();
    settings["security"] = json!("none");
    for is_enabled in [true, false] {
        settings["enabled"] = json!(is_enabled);
        let refused = server.save(settings.clone()).await;
        assert_refused(
            &refused,
            StatusCode::UNPROCESSABLE_ENTITY,
            "insecure_sign_in",
            "a username without security",
        );
    }
    assert!(server.stored_rows().await.is_empty());

    let without_sign_in = server
        .save_accepted(json!({
            "enabled": true,
            "host": "localhost",
            "security": "none",
            "sender_address": "diagrams@example.com",
        }))
        .await;
    assert_eq!(without_sign_in["port"], 25);
    assert_eq!(without_sign_in["problem"], Value::Null);
}
