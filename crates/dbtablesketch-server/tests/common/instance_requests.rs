//! A request for every line of the instance's table of routes, and the server they are sent to: one
//! with a mail server when the request needs one.

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::email::settings::SmtpSecurity;
use dbtablesketch_server::features::instance::route_rules::{INSTANCE_PATH, InstanceRouteRule};
use serde_json::json;

use super::assistant_server::{ASSISTANT_PATH, working_assistant_settings};
use super::audit_log::clear_audit_events;
use super::avatar_steps::{set_photo, small_photo};
use super::email_server::{EmailServer, working_email_settings};
use super::fake_smtp_server::{FakeSmtpServer, FakeSmtpServerPlan};
use super::invitation_steps::NEW_EMAIL;
use super::sharing_server::{Answer, MEMBER_EMAIL};
use super::single_sign_on_server::working_single_sign_on_settings;
use super::team_requests::INVITATION_ID;
use super::team_server::MEMBER_USER_ID;

/// The path of the test mail below the instance's.
const TEST_MAIL_PATH: &str = "/email/test";

/// The path of the assistant's test request below the instance's.
const ASSISTANT_TEST_PATH: &str = "/assistant/test";

/// A valid body for a line of the table and what it answers whoever may send it. A new line needs one
/// here.
pub fn example_request(rule: &InstanceRouteRule) -> (Option<String>, StatusCode) {
    match (rule.method.as_str(), rule.path) {
        (
            "GET",
            "/public"
            | "/settings"
            | "/email"
            | "/single-sign-on"
            | "/assistant"
            | "/update-check"
            | "/audit"
            | "/audit/people"
            | "/audit/export"
            | "/users"
            | "/users/{user_id}/deletion"
            | "/invitations",
        )
        | ("POST", TEST_MAIL_PATH | ASSISTANT_TEST_PATH | "/update-check") => {
            (None, StatusCode::OK)
        }
        // One of the three has the value it has on a new instance.
        ("PUT", "/settings") => (
            Some(
                json!({
                    "sign_up_open": true,
                    "playground_open": true,
                    "playground_table_cap": 20,
                })
                .to_string(),
            ),
            StatusCode::OK,
        ),
        ("PUT" | "DELETE", "/users/{user_id}/suspension")
        | ("DELETE", "/users/{user_id}/avatar") => (None, StatusCode::NO_CONTENT),
        ("DELETE", "/users/{user_id}") => (
            Some(json!({ "confirmation": MEMBER_EMAIL }).to_string()),
            StatusCode::NO_CONTENT,
        ),
        ("POST", "/invitations") => (
            Some(json!({ "email": NEW_EMAIL }).to_string()),
            StatusCode::CREATED,
        ),
        ("POST", "/invitations/{invitation_id}/send-again") => (None, StatusCode::OK),
        ("DELETE", "/invitations/{invitation_id}") => (None, StatusCode::NO_CONTENT),
        ("PUT", "/users/{user_id}/role") => (
            Some(json!({ "role": "admin" }).to_string()),
            StatusCode::NO_CONTENT,
        ),
        ("PUT", "/email") => (Some(working_email_settings().to_string()), StatusCode::OK),
        ("PUT", "/single-sign-on") => (
            Some(working_single_sign_on_settings("https://id.example.com").to_string()),
            StatusCode::OK,
        ),
        ("PUT", "/assistant") => (
            Some(working_assistant_settings().to_string()),
            StatusCode::OK,
        ),
        (method, path) => panic!("add a request for {method} {INSTANCE_PATH}{path} to this test"),
    }
}

/// A server on which the admin's request for this line is done, with an empty log. The member is
/// suspended for the line that ends it and has a photo for the one that removes it, and an invitation is pending for the ones that revoke it or send it again. The
/// mail server runs as long as it is held.
pub async fn start_for(
    rule: &InstanceRouteRule,
    test_name: &str,
) -> (EmailServer, Option<FakeSmtpServer>) {
    let mut server = EmailServer::start(test_name).await;
    let database = &server.people.database;
    if rule.method == Method::DELETE && rule.path == "/users/{user_id}/suspension" {
        database
            .execute(
                "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
    }
    if rule.path == "/users/{user_id}/avatar" {
        set_photo(&server.people, small_photo(1), &server.people.member_token).await;
    }
    if rule.path.starts_with("/invitations/{invitation_id}") {
        database
            .execute(
                "INSERT INTO invitations (id, token_hash, email, invited_by, expires_at) \
                 SELECT ?, 'hash', ?, id, '2026-12-20T09:30:00Z' FROM users WHERE role = 'admin'",
                &[INVITATION_ID, NEW_EMAIL],
            )
            .await;
    }
    if rule.path == ASSISTANT_TEST_PATH {
        let settings = working_assistant_settings().to_string();
        let admin_token = Some(server.people.owner_token.as_str());
        let answer = server
            .send(Method::PUT, ASSISTANT_PATH, Some(&settings), admin_token)
            .await;
        assert_eq!(answer.status, StatusCode::OK, "the settings are saved");
        clear_audit_events(&server.people.database).await;
    }
    if rule.path != TEST_MAIL_PATH {
        return (server, None);
    }
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Tls).start().await;
    server.mail_sender = Arc::new(mail_server.trusting_sender());
    server.save_accepted(mail_server.email_settings()).await;
    clear_audit_events(&server.people.database).await;
    (server, Some(mail_server))
}

/// The request for this line of the table, about the member when it is about a person, signed in when a session token is given.
pub async fn send(
    server: &EmailServer,
    rule: &InstanceRouteRule,
    session_token: Option<&str>,
) -> Answer {
    let (body, _) = example_request(rule);
    let path = format!("/api{INSTANCE_PATH}{}", rule.path)
        .replace("{user_id}", MEMBER_USER_ID)
        .replace("{invitation_id}", INVITATION_ID);
    server
        .send(rule.method.clone(), &path, body.as_deref(), session_token)
        .await
}
