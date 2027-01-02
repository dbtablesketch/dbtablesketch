//! Turning a kind of notification off from its mail (AC-06.6) over the real router, a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set) and the fake mail server. No
//! assertion message prints an address, a token or an id.

mod common;

use axum::body::Body;
use axum::http::header::{CONTENT_TYPE, LOCATION};
use axum::http::{Method, Request, StatusCode};
use serde_json::json;

use common::fake_smtp_server::ReceivedMail;
use common::invitation_steps::{READ_PATH, assert_error};
use common::mailing_server::{MailingServer, PASSWORD_RESET_PATH};
use common::notification_steps::{
    grant_to_member, prepare_team, stored_choices, take_grant_from_member,
};
use common::sharing_server::{Answer, answer_of};
use common::team_server::MEMBER_USER_ID;
use common::valid_password;

const UNSUBSCRIBE_PATH: &str = "/api/unsubscribe";

async fn start(test_name: &str) -> MailingServer {
    let mailing = MailingServer::start(&format!("unsubscribe-{test_name}")).await;
    prepare_team(&mailing.server).await;
    mailing
}

/// The mail of a new grant to the member.
async fn granted_mail(mailing: &MailingServer) -> ReceivedMail {
    let count_before = mailing.mails().len();
    grant_to_member(&mailing.server, "view").await;
    mailing.settle().await;
    let mut mails = mailing.mails();
    assert_eq!(mails.len(), count_before + 1);
    mails.pop().expect("a mail arrived")
}

/// The value of the mail's header with this name, its folded lines joined.
fn header_of(mail: &ReceivedMail, name: &str) -> Option<String> {
    let (headers, _) = mail.content.split_once("\n\n").expect("a mail has a body");
    let unfolded = headers.replace("\n ", " ").replace("\n\t", " ");
    let prefix = format!("{name}:");
    unfolded
        .lines()
        .find_map(|line| line.strip_prefix(&prefix))
        .map(|value| value.trim().to_owned())
}

/// The token of the link that ends the mail.
fn token_of(mail: &ReceivedMail) -> String {
    let text = mail.part("text/plain");
    let link = text.trim_end().lines().last().expect("the mail has a text");
    link.strip_prefix("https://diagrams.example.com/unsubscribe#")
        .expect("the mail ends with the link")
        .to_owned()
}

/// What a mail service sends: no cookie and no `Origin`.
async fn one_click(mailing: &MailingServer, path: &str) -> Answer {
    let request = Request::post(path)
        .header(CONTENT_TYPE, "application/x-www-form-urlencoded")
        .body(Body::from("List-Unsubscribe=One-Click"))
        .expect("the request is valid");
    answer_of(mailing.server.state(), request).await
}

async fn press_button(mailing: &MailingServer, token: &str) -> Answer {
    let body = json!({ "token": token }).to_string();
    mailing
        .server
        .send(Method::POST, UNSUBSCRIBE_PATH, Some(&body), None)
        .await
}

/// Checks that only the member's choice for the kind of a grant is stored, as off.
async fn assert_only_the_kind_is_off(mailing: &MailingServer) {
    let choices = stored_choices(&mailing.server).await;
    assert_eq!(choices.len(), 1);
    assert!(choices[0][0] == MEMBER_USER_ID, "the account");
    assert_eq!(choices[0][1..], ["diagram_shared", "off"]);
}

// AC: AC-06.6
#[tokio::test]
async fn ac_06_6_a_mail_service_turns_the_kind_off_with_the_address_of_the_header() {
    let mailing = start("one-click").await;
    let mail = granted_mail(&mailing).await;
    assert_eq!(
        header_of(&mail, "List-Unsubscribe-Post").as_deref(),
        Some("List-Unsubscribe=One-Click")
    );
    let address = header_of(&mail, "List-Unsubscribe").expect("the mail has the header");
    let path = address
        .strip_prefix("<https://diagrams.example.com")
        .and_then(|rest| rest.strip_suffix('>'))
        .expect("the header has one HTTPS address");
    assert!(
        path == format!("{UNSUBSCRIBE_PATH}/{}", token_of(&mail)),
        "the header and the link have the same token"
    );

    for case in ["the first time", "again"] {
        let answer = one_click(&mailing, path).await;
        assert_eq!(answer.status, StatusCode::OK, "{case}");
        assert_only_the_kind_is_off(&mailing).await;
    }
    let mail_count = mailing.mails().len();
    take_grant_from_member(&mailing.server).await;
    grant_to_member(&mailing.server, "view").await;
    mailing.settle().await;
    assert_eq!(mailing.mails().len(), mail_count, "the kind is off");
}

// AC: AC-06.6
#[tokio::test]
async fn ac_06_6_the_link_works_signed_out_and_only_once_its_button_is_pressed() {
    let mailing = start("button").await;
    let token = token_of(&granted_mail(&mailing).await);
    let contents_before = mailing.server.people.database.contents().await;
    let opened = mailing
        .server
        .send(
            Method::GET,
            &format!("{UNSUBSCRIBE_PATH}/{token}"),
            None,
            None,
        )
        .await;
    assert_eq!(opened.status, StatusCode::SEE_OTHER);
    let page_path = format!("/unsubscribe#{token}");
    assert!(opened.header(LOCATION) == Some(&page_path), "the page");
    let contents = mailing.server.people.database.contents().await;
    assert!(contents == contents_before, "opening changed a table");

    let pressed = press_button(&mailing, &token).await;
    assert_eq!(pressed.status, StatusCode::OK);
    assert_eq!(pressed.json(), json!({ "kind": "diagram_shared" }));
    assert_only_the_kind_is_off(&mailing).await;
}

// AC: AC-06.6
#[tokio::test]
async fn ac_06_6_without_https_the_mail_has_the_link_and_no_headers() {
    let mut mailing = start("http").await;
    mailing.server.public_url = Some("http://diagrams.example.com".to_owned());
    let mail = granted_mail(&mailing).await;
    assert!(!mail.content.contains("List-Unsubscribe"));
    let text = mail.part("text/plain");
    let last_line = text.trim_end().lines().last().unwrap_or_default();
    assert!(last_line.starts_with("http://diagrams.example.com/unsubscribe#diagram_shared."));
}

// AC: AC-06.6
#[tokio::test]
async fn ac_06_6_a_changed_token_answers_404_and_turns_nothing_off() {
    let mailing = start("changed").await;
    let token = token_of(&granted_mail(&mailing).await);
    let (_, signature) = token.rsplit_once('.').expect("the token has a signature");
    let owner_user_id = mailing
        .server
        .people
        .database
        .text("SELECT id FROM users WHERE id <> ?", &[MEMBER_USER_ID])
        .await;
    let changed_end = if token.ends_with('0') { '1' } else { '0' };
    for (case, forged) in [
        (
            "another signature",
            format!("{}{changed_end}", &token[..token.len() - 1]),
        ),
        ("in capitals", token.to_uppercase()),
        (
            "another kind",
            format!("invitation_accepted.{MEMBER_USER_ID}.{signature}"),
        ),
        (
            "another account",
            format!("diagram_shared.{owner_user_id}.{signature}"),
        ),
        ("no token", "nothing".to_owned()),
    ] {
        let path = format!("{UNSUBSCRIBE_PATH}/{forged}");
        for (way, answer) in [
            ("one click", one_click(&mailing, &path).await),
            ("the page", press_button(&mailing, &forged).await),
            (
                "opening",
                mailing.server.send(Method::GET, &path, None, None).await,
            ),
        ] {
            assert_error(
                &answer,
                StatusCode::NOT_FOUND,
                "unsubscribe_link_not_found",
                &format!("{case}, {way}"),
            );
        }
    }
    assert!(stored_choices(&mailing.server).await.is_empty());

    mailing
        .server
        .people
        .database
        .execute("DELETE FROM users WHERE id = ?", &[MEMBER_USER_ID])
        .await;
    let answer = press_button(&mailing, &token).await;
    assert_error(
        &answer,
        StatusCode::NOT_FOUND,
        "unsubscribe_link_not_found",
        "a deleted account",
    );
}

// AC: AC-06.6
#[tokio::test]
async fn ac_06_6_a_token_can_do_nothing_else() {
    let mailing = start("nothing-else").await;
    let token = token_of(&granted_mail(&mailing).await);
    let server = &mailing.server;
    let contents_before = server.people.database.contents().await;
    let token_body = json!({ "token": token }).to_string();
    let reset_body = json!({ "token": token, "password": valid_password() }).to_string();
    let member_token = Some(server.people.member_token.as_str());
    for (case, method, path, body, session_token, status) in [
        (
            "a session",
            Method::GET,
            "/api/account",
            None,
            Some(token.as_str()),
            StatusCode::UNAUTHORIZED,
        ),
        (
            "a password reset",
            Method::PUT,
            PASSWORD_RESET_PATH,
            Some(&reset_body),
            None,
            StatusCode::NOT_FOUND,
        ),
        (
            "a confirmation",
            Method::PUT,
            "/api/account/email-confirmation",
            Some(&token_body),
            member_token,
            StatusCode::NOT_FOUND,
        ),
        (
            "an invitation",
            Method::POST,
            READ_PATH,
            Some(&token_body),
            None,
            StatusCode::NOT_FOUND,
        ),
    ] {
        let answer = server
            .send(method, path, body.map(String::as_str), session_token)
            .await;
        assert_eq!(answer.status, status, "{case}");
    }
    let contents = server.people.database.contents().await;
    assert!(contents == contents_before, "a token changed a table");
}
