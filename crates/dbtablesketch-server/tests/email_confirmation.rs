//! Confirming the address of an account (AC-06.1, AC-06.2) over the real router, a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), the fake mail server and a
//! clock the test moves. No assertion message prints an address, a token or an id.

mod common;

use axum::http::header::RETRY_AFTER;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::email_confirmation::mail_limit::MAILS_PER_ACCOUNT;
use serde_json::{Value, json};
use time::Duration;

use common::mailing_server::{MailingServer, PASSWORD_RESET_PATH};
use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_EMAIL};
use common::{fixed_now, test_password, valid_password};

const CONFIRMATION_PATH: &str = "/api/account/email-confirmation";
const ACCOUNT_PATH: &str = "/api/account";
const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";
const OTHER_EMAIL: &str = "grace.hopper@example.com";

/// The two people of the tests.
#[derive(Clone, Copy)]
enum Person {
    Owner,
    Member,
}

struct ConfirmationServer {
    mailing: MailingServer,
}

impl ConfirmationServer {
    async fn start(test_name: &str) -> Self {
        Self {
            mailing: MailingServer::start(&format!("confirmation-{test_name}")).await,
        }
    }

    async fn send(
        &self,
        person: Person,
        method: Method,
        path: &str,
        body: Option<Value>,
    ) -> Answer {
        let people = &self.mailing.server.people;
        let session_token = match person {
            Person::Owner => &people.owner_token,
            Person::Member => &people.member_token,
        };
        self.mailing
            .send(method, path, body, Some(session_token))
            .await
    }

    async fn ask(&self, person: Person) -> Answer {
        self.send(person, Method::POST, CONFIRMATION_PATH, None)
            .await
    }

    /// Asks for a link and answers the token of its mail.
    async fn token_for(&self, person: Person) -> String {
        let count_before = self.mailing.mails().len();
        assert_eq!(self.ask(person).await.status, StatusCode::ACCEPTED);
        assert_eq!(self.mailing.mails().len(), count_before + 1);
        self.mailing.last_token()
    }

    async fn confirm(&self, person: Person, token: &str) -> Answer {
        let body = Some(json!({ "token": token }));
        self.send(person, Method::PUT, CONFIRMATION_PATH, body)
            .await
    }

    /// What the person's own account says about the address.
    async fn is_confirmed(&self, person: Person) -> bool {
        let answer = self.send(person, Method::GET, ACCOUNT_PATH, None).await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()["user"]["email_confirmed"]
            .as_bool()
            .expect("the account says whether its address is confirmed")
    }

    async fn change_member_email(&self, email: &str) -> Answer {
        let body = json!({ "email": email, "current_password": valid_password() });
        self.send(Person::Member, Method::PATCH, ACCOUNT_PATH, Some(body))
            .await
    }

    /// How many confirmation and reset links are open.
    async fn open_link_counts(&self) -> (i64, i64) {
        let database = &self.mailing.server.people.database;
        (
            database
                .count("SELECT COUNT(*) FROM email_confirmations", &[])
                .await,
            database
                .count("SELECT COUNT(*) FROM password_resets", &[])
                .await,
        )
    }
}

fn assert_not_found(answer: &Answer) {
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.error_code(), "confirmation_not_found");
}

// AC: AC-06.1
#[tokio::test]
async fn ac_06_1_the_link_of_the_mail_confirms_the_address() {
    let confirmation = ConfirmationServer::start("confirms").await;
    assert!(!confirmation.is_confirmed(Person::Member).await);

    let asked = confirmation.ask(Person::Member).await;
    assert_eq!(asked.status, StatusCode::ACCEPTED);
    assert!(asked.body.is_empty());
    let mails = confirmation.mailing.mails();
    assert_eq!(mails.len(), 1);
    assert!(mails[0].recipients == [MEMBER_EMAIL]);
    let link = confirmation.mailing.last_link();
    assert!(link.starts_with("https://diagrams.example.com/confirm-email#"));
    assert!(!confirmation.is_confirmed(Person::Member).await);

    let token = confirmation.mailing.last_token();
    let confirmed = confirmation.confirm(Person::Member, &token).await;
    assert_eq!(confirmed.status, StatusCode::NO_CONTENT);
    assert!(confirmation.is_confirmed(Person::Member).await);
    assert!(!confirmation.is_confirmed(Person::Owner).await);

    let asked_again = confirmation.ask(Person::Member).await;
    assert_eq!(asked_again.status, StatusCode::CONFLICT);
    assert_eq!(asked_again.error_code(), "email_already_confirmed");
    assert_eq!(confirmation.mailing.mails().len(), 1);
}

// AC: AC-06.1
#[tokio::test]
async fn ac_06_1_only_the_accounts_own_answer_says_whether_it_is_confirmed() {
    let confirmation = ConfirmationServer::start("own-answer").await;
    let token = confirmation.token_for(Person::Member).await;
    confirmation.confirm(Person::Member, &token).await;
    let renamed = confirmation
        .send(
            Person::Member,
            Method::PATCH,
            ACCOUNT_PATH,
            Some(json!({ "name": "Grace" })),
        )
        .await;
    assert_eq!(renamed.json()["user"]["email_confirmed"], true);
    let listed = confirmation
        .send(Person::Owner, Method::GET, "/api/instance/users", None)
        .await;
    assert_eq!(listed.status, StatusCode::OK);
    assert!(!String::from_utf8_lossy(&listed.body).contains("confirmed"));
}

// AC: AC-06.1
#[tokio::test]
async fn ac_06_1_every_token_that_does_not_work_gets_the_same_404() {
    let confirmation = ConfirmationServer::start("dead-links").await;
    let unknown = confirmation.confirm(Person::Member, &"0".repeat(64)).await;
    assert_not_found(&unknown);
    let is_same = |answer: &Answer| answer.status == unknown.status && answer.body == unknown.body;
    assert!(is_same(&confirmation.confirm(Person::Member, "").await));

    let replaced = confirmation.token_for(Person::Member).await;
    let token = confirmation.token_for(Person::Member).await;
    let answer = confirmation.confirm(Person::Member, &replaced).await;
    assert!(is_same(&answer), "replaced");

    // Somebody else's session confirms nobody and leaves the link working.
    let answer = confirmation.confirm(Person::Owner, &token).await;
    assert!(is_same(&answer), "another account");
    assert!(!confirmation.is_confirmed(Person::Owner).await);
    assert!(!confirmation.is_confirmed(Person::Member).await);

    let answer = confirmation.confirm(Person::Member, &token).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    let answer = confirmation.confirm(Person::Member, &token).await;
    assert!(is_same(&answer), "used");
}

// AC: AC-06.1
#[tokio::test]
async fn ac_06_1_a_link_works_for_24_hours() {
    let confirmation = ConfirmationServer::start("lifetime").await;
    let expired = confirmation.token_for(Person::Member).await;
    confirmation.mailing.advance(Duration::hours(24));
    assert_not_found(&confirmation.confirm(Person::Member, &expired).await);
    assert!(!confirmation.is_confirmed(Person::Member).await);

    let token = confirmation.token_for(Person::Member).await;
    confirmation
        .mailing
        .advance(Duration::hours(24) - Duration::SECOND);
    let answer = confirmation.confirm(Person::Member, &token).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
}

// AC: AC-06.1
#[tokio::test]
async fn ac_06_1_an_account_gets_3_mails_in_an_hour() {
    let confirmation = ConfirmationServer::start("limit").await;
    let mut token = String::new();
    for _ in 0..MAILS_PER_ACCOUNT {
        token = confirmation.token_for(Person::Member).await;
    }
    confirmation.mailing.advance(Duration::minutes(20));
    let refused = confirmation.ask(Person::Member).await;
    assert_eq!(refused.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(refused.error_code(), "too_many_email_confirmations");
    assert_eq!(refused.header(RETRY_AFTER), Some("2400"));
    assert_eq!(confirmation.mailing.mails().len(), 3);

    // The limit is each account's own, and what it refuses leaves the last link working.
    confirmation.token_for(Person::Owner).await;
    confirmation.mailing.advance(Duration::minutes(40));
    let answer = confirmation.confirm(Person::Member, &token).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    for _ in 1..MAILS_PER_ACCOUNT {
        confirmation.token_for(Person::Owner).await;
    }
    confirmation.mailing.advance(Duration::minutes(20));
    confirmation.token_for(Person::Owner).await;
}

// AC: AC-06.1
#[tokio::test]
async fn ac_06_1_without_email_no_confirmation_is_sent() {
    let mut confirmation = ConfirmationServer::start("off").await;
    let public_url = confirmation.mailing.server.public_url.take();
    let without_public_url = confirmation.ask(Person::Member).await;
    assert_eq!(without_public_url.status, StatusCode::CONFLICT);
    assert_eq!(without_public_url.error_code(), "email_not_configured");

    confirmation.mailing.server.public_url = public_url;
    confirmation
        .mailing
        .server
        .save_accepted(json!({ "enabled": false }))
        .await;
    let while_off = confirmation.ask(Person::Member).await;
    assert_eq!(while_off.status, StatusCode::CONFLICT);
    assert_eq!(while_off.error_code(), "email_not_configured");
    assert_eq!(confirmation.open_link_counts().await, (0, 0));
    assert!(confirmation.mailing.mails().is_empty());
}

// AC: AC-06.1
#[tokio::test]
async fn ac_06_1_the_table_holds_only_the_hash_of_the_token() {
    let confirmation = ConfirmationServer::start("hash").await;
    let token = confirmation.token_for(Person::Member).await;
    assert_eq!(token.len(), 64);
    assert!(token.bytes().all(|byte| byte.is_ascii_hexdigit()));
    let database = &confirmation.mailing.server.people.database;
    let stored_hash = database
        .text("SELECT token_hash FROM email_confirmations", &[])
        .await;
    assert!(stored_hash == session_token_hash(&token));
    let tables = format!("{:?}", database.contents().await);
    assert!(!tables.contains(&token), "a table holds the token");
}

// AC: AC-06.1
#[tokio::test]
async fn ac_06_1_of_two_requests_at_once_one_uses_the_link() {
    let confirmation = ConfirmationServer::start("at-once").await;
    let token_hash = session_token_hash(&confirmation.token_for(Person::Member).await);
    let repository = confirmation.mailing.server.state().email_confirmations;
    let (first, second) = tokio::join!(
        repository.use_confirmation(MEMBER_USER_ID, &token_hash, fixed_now()),
        repository.use_confirmation(MEMBER_USER_ID, &token_hash, fixed_now()),
    );
    let first = first.expect("the first request ends");
    let second = second.expect("the second request ends");
    assert!(first != second, "one request uses the link");
    assert!(confirmation.is_confirmed(Person::Member).await);
}

// AC: AC-06.2
#[tokio::test]
async fn ac_06_2_another_address_is_unconfirmed_and_voids_the_open_links() {
    let confirmation = ConfirmationServer::start("other-address").await;
    let confirmation_token = confirmation.token_for(Person::Member).await;
    let reset_token = confirmation.mailing.reset_token_for(MEMBER_EMAIL).await;
    assert_eq!(confirmation.open_link_counts().await, (1, 1));

    // A change that is refused, and the same address in another case, void nothing.
    let refused = confirmation.change_member_email(OWNER_EMAIL).await;
    assert_eq!(refused.error_code(), "email_taken");
    let same_address = confirmation.change_member_email("Grace@Example.com").await;
    assert_eq!(same_address.status, StatusCode::OK);
    assert_eq!(confirmation.open_link_counts().await, (1, 1));

    let changed = confirmation.change_member_email(OTHER_EMAIL).await;
    assert_eq!(changed.status, StatusCode::OK);
    assert_eq!(confirmation.open_link_counts().await, (0, 0));

    // Not even once the account has its earlier address again.
    let changed_back = confirmation.change_member_email(MEMBER_EMAIL).await;
    assert_eq!(changed_back.status, StatusCode::OK);
    assert_not_found(
        &confirmation
            .confirm(Person::Member, &confirmation_token)
            .await,
    );
    let body = json!({ "token": reset_token, "password": test_password("copper kettle ", 2) });
    let answer = confirmation
        .mailing
        .send(Method::PUT, PASSWORD_RESET_PATH, Some(body), None)
        .await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.error_code(), "reset_link_not_found");
}

// AC: AC-06.2
#[tokio::test]
async fn ac_06_2_a_confirmed_address_is_unconfirmed_after_a_change() {
    let confirmation = ConfirmationServer::start("unconfirmed").await;
    let token = confirmation.token_for(Person::Member).await;
    confirmation.confirm(Person::Member, &token).await;
    confirmation.change_member_email("Grace@Example.com").await;
    assert!(confirmation.is_confirmed(Person::Member).await);

    let changed = confirmation.change_member_email(OTHER_EMAIL).await;
    assert_eq!(changed.json()["user"]["email_confirmed"], false);
    assert!(!confirmation.is_confirmed(Person::Member).await);

    // The link to the new address confirms it.
    let token = confirmation.token_for(Person::Member).await;
    let mails = confirmation.mailing.mails();
    assert!(mails.last().expect("a mail arrived").recipients == [OTHER_EMAIL]);
    let answer = confirmation.confirm(Person::Member, &token).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    assert!(confirmation.is_confirmed(Person::Member).await);
}
