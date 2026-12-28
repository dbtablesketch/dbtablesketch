//! The notices about an account's own security (AC-06.7, AC-05.5) over the real router, a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set) and the fake mail
//! server. No assertion message prints an address, a token or a password.

mod common;

use std::sync::Arc;

use axum::body::Body;
use axum::http::header::{ACCEPT, COOKIE, LOCATION};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::email::settings::SmtpSecurity;
use dbtablesketch_server::infrastructure::openid_provider::HttpOpenIdProvider;
use serde_json::{Value, json};

use common::fake_openid_provider::{FakeOpenIdProvider, query_of};
use common::fake_smtp_server::{FakeSmtpServerPlan, ReceivedMail, SmtpMoment};
use common::mailing_server::{MailingServer, PASSWORD_RESET_PATH};
use common::provider_sign_in::{
    CONNECT_PATH, DISCONNECT_PATH, PAGE_ACCEPT, PROVIDER_CODE, set_cookies,
};
use common::sharing_server::answer_of;
use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_EMAIL};
use common::single_sign_on_server::{SINGLE_SIGN_ON_PATH, working_single_sign_on_settings};
use common::{fixed_now, test_password, valid_password};

const ACCOUNT_PATH: &str = "/api/account";
const PASSWORD_PATH: &str = "/api/account/password";
const OTHER_EMAIL: &str = "grace.hopper@example.com";

fn new_password() -> String {
    test_password("copper kettle ", 2)
}

async fn send_as_member(
    mailing: &MailingServer,
    method: Method,
    path: &str,
    body: Value,
) -> Answer {
    let member_token = mailing.server.people.member_token.as_str();
    mailing
        .send(method, path, Some(body), Some(member_token))
        .await
}

async fn change_password(
    mailing: &MailingServer,
    current_password: &str,
    new_password: &str,
) -> Answer {
    let body = json!({ "current_password": current_password, "new_password": new_password });
    send_as_member(mailing, Method::POST, PASSWORD_PATH, body).await
}

async fn change_email(mailing: &MailingServer, email: &str, password: &str) -> Answer {
    let body = json!({ "email": email, "current_password": password });
    send_as_member(mailing, Method::PATCH, ACCOUNT_PATH, body).await
}

async fn reset_password(mailing: &MailingServer, token: &str, password: &str) -> Answer {
    let body = json!({ "token": token, "password": password });
    mailing
        .send(Method::PUT, PASSWORD_RESET_PATH, Some(body), None)
        .await
}

/// Checks a notice: to the member's first address, which was never confirmed, with what happened
/// and the server's address, and without a token or a way to turn it off.
fn assert_notice(mail: &ReceivedMail, what_happened: &str) {
    assert!(mail.recipients == [MEMBER_EMAIL], "the recipient");
    let text = mail.part("text/plain");
    assert!(text.contains(what_happened), "it says what happened");
    let addresses: Vec<&str> = text.lines().filter(|line| line.contains("://")).collect();
    assert_eq!(addresses.len(), 1);
    assert!(addresses[0] == "https://diagrams.example.com");
    assert!(!text.contains('#'), "it holds no token");
    assert!(!mail.content.contains("List-Unsubscribe"));
}

// AC: AC-06.7
#[tokio::test]
async fn ac_06_7_a_changed_password_sends_a_notice() {
    let mailing = MailingServer::start("notice-password").await;
    let changed = change_password(&mailing, &valid_password(), &new_password()).await;
    assert_eq!(changed.status, StatusCode::NO_CONTENT);
    let mails = mailing.mails();
    assert_eq!(mails.len(), 1);
    assert_notice(&mails[0], "was changed in its settings");
}

// AC: AC-05.5, AC-06.7
#[tokio::test]
async fn ac_05_5_a_password_set_with_a_link_sends_a_notice() {
    let mailing = MailingServer::start("notice-reset").await;
    let token = mailing.reset_token_for(MEMBER_EMAIL).await;
    let answer = reset_password(&mailing, &token, &new_password()).await;
    assert_eq!(answer.status, StatusCode::OK);
    let mails = mailing.mails();
    assert_eq!(mails.len(), 2);
    assert_notice(&mails[1], "was reset with a link");
}

// AC: AC-06.7
#[tokio::test]
async fn ac_06_7_a_changed_address_sends_a_notice_to_the_earlier_one() {
    let mailing = MailingServer::start("notice-email").await;
    let changed = change_email(&mailing, OTHER_EMAIL, &valid_password()).await;
    assert_eq!(changed.status, StatusCode::OK);
    let mails = mailing.mails();
    assert_eq!(mails.len(), 1);
    assert_notice(&mails[0], "now uses another email address");
    assert!(!mails[0].content.contains(OTHER_EMAIL));
}

// AC: AC-06.7
#[tokio::test]
async fn ac_06_7_a_refused_change_sends_no_notice() {
    let mailing = MailingServer::start("notice-refused").await;
    let password = valid_password();
    let wrong_password = test_password("tin lantern ", 2);
    let unprocessable = StatusCode::UNPROCESSABLE_ENTITY;
    for (case, answer, status) in [
        (
            "a wrong current password",
            change_password(&mailing, &wrong_password, &new_password()).await,
            unprocessable,
        ),
        (
            "a short new password",
            change_password(&mailing, &password, "short").await,
            unprocessable,
        ),
        (
            "a new address with a wrong password",
            change_email(&mailing, OTHER_EMAIL, &wrong_password).await,
            unprocessable,
        ),
        (
            "somebody else's address",
            change_email(&mailing, OWNER_EMAIL, &password).await,
            StatusCode::CONFLICT,
        ),
        (
            "an unknown reset link",
            reset_password(&mailing, &"0".repeat(64), &new_password()).await,
            StatusCode::NOT_FOUND,
        ),
        // These two are stored, and change nothing a notice is about.
        (
            "the same address in another case",
            change_email(&mailing, "Grace@Example.com", &password).await,
            StatusCode::OK,
        ),
        (
            "a new name",
            send_as_member(
                &mailing,
                Method::PATCH,
                ACCOUNT_PATH,
                json!({ "name": "Grace" }),
            )
            .await,
            StatusCode::OK,
        ),
    ] {
        assert_eq!(answer.status, status, "{case}");
    }
    assert!(mailing.mails().is_empty());
}

// AC: AC-06.7
#[tokio::test]
async fn ac_06_7_a_change_is_stored_with_email_off_and_when_the_mail_is_refused() {
    let plan = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected)
        .replying(SmtpMoment::Content, "550 Not here");
    let mailing = MailingServer::start_with("notice-not-sent", plan).await;
    let changed = change_password(&mailing, &valid_password(), &new_password()).await;
    assert_eq!(changed.status, StatusCode::NO_CONTENT, "a refused mail");

    let connection_count = mailing.mail_server.received().connection_count;
    mailing
        .server
        .save_accepted(json!({ "enabled": false }))
        .await;
    let changed = change_password(&mailing, &new_password(), &valid_password()).await;
    assert_eq!(changed.status, StatusCode::NO_CONTENT, "email off");
    let received = mailing.mail_server.received();
    assert_eq!(received.connection_count, connection_count);
}

// AC: AC-06.7, TM-08.6
#[tokio::test]
async fn ac_06_7_a_connected_and_a_disconnected_provider_send_a_notice() {
    let mut mailing = MailingServer::start("notice-provider").await;
    let provider = FakeOpenIdProvider::start().await;
    mailing.server.openid_provider = Arc::new(HttpOpenIdProvider::default());
    let owner_token = mailing.server.people.owner_token.clone();
    let settings = working_single_sign_on_settings(&provider.issuer);
    let saved = mailing
        .send(
            Method::PUT,
            SINGLE_SIGN_ON_PATH,
            Some(settings),
            Some(&owner_token),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);

    let password = json!({ "current_password": valid_password() });
    let started = send_as_member(&mailing, Method::POST, CONNECT_PATH, password.clone()).await;
    assert_eq!(started.status, StatusCode::OK);
    assert!(mailing.mails().is_empty(), "nothing is connected yet");
    let answered = started.json();
    let sent_with = query_of(answered["provider_address"].as_str().expect("an address"));
    let now = fixed_now().unix_timestamp();
    let claims = json!({
        "iss": provider.issuer,
        "sub": "subject-of-the-member",
        "aud": "diagrams",
        "exp": now + 3600,
        "iat": now,
        "nonce": sent_with["nonce"],
    });
    provider.give_token(&provider.signing_key.token(&claims));
    let attempt_cookie = set_cookies(&started).remove(0);
    let attempt_cookie = attempt_cookie.split(';').next().expect("a cookie");
    let member_token = &mailing.server.people.member_token;
    let way_back = Request::get(format!(
        "/api/auth/oidc/callback?code={PROVIDER_CODE}&state={}",
        sent_with["state"]
    ))
    .header(
        COOKIE,
        format!("{attempt_cookie}; dbtablesketch_session={member_token}"),
    )
    .header(ACCEPT, PAGE_ACCEPT)
    .body(Body::empty())
    .expect("the request is valid");
    let connected = answer_of(mailing.server.state(), way_back).await;
    assert!(connected.header(LOCATION) == Some("/settings/account"));
    mailing.settle().await;
    let mails = mailing.mails();
    assert_eq!(mails.len(), 1);
    assert_notice(&mails[0], "was connected to the sign-in provider");

    let disconnected = send_as_member(&mailing, Method::POST, DISCONNECT_PATH, password).await;
    assert_eq!(disconnected.status, StatusCode::NO_CONTENT);
    let mails = mailing.mails();
    assert_eq!(mails.len(), 2);
    assert_notice(&mails[1], "was disconnected from the sign-in provider");
}
