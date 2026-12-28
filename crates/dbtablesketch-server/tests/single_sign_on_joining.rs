//! Who may join with a sign-in at the provider (TM-08.5) over the real router and a real database: the
//! claim everybody needs, the accounts the admin's setting and an invitation make, and what an account
//! without a password is refused. Nobody is told that an email has an account (TM-08.4).

mod common;

use std::net::IpAddr;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use async_trait::async_trait;
use axum::body::Body;
use axum::extract::FromRef;
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE, COOKIE, LOCATION, ORIGIN};
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::access_changes::AccessChange;
use dbtablesketch_server::features::accounts::repository::User;
use dbtablesketch_server::features::accounts::reset_password::PasswordResetService;
use dbtablesketch_server::features::audit::event::AuditSource;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::client_address::UNKNOWN_CLIENT_ADDRESS;
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::single_sign_on::identity::{ProviderClaims, ProviderIdentity};
use dbtablesketch_server::features::single_sign_on::joining::{
    JoinedMember, JoiningMember, new_member,
};
use dbtablesketch_server::features::single_sign_on::repository::{
    ConnectOutcome, DisconnectOutcome, IdentityOfSession, SingleSignOnRepository,
};
use dbtablesketch_server::features::single_sign_on::sign_in_attempt::SignInAtProvider;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};
use time::OffsetDateTime;

use common::audit_log::{clear_audit_events, event_by, stored_events};
use common::fake_openid_provider::FakeOpenIdProvider;
use common::provider_sign_in::{CONNECTED_SUBJECT, START_PATH, set_cookies, starts_session};
use common::sharing_server::{
    Answer, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, answer_of, diagram_path, session_token,
};
use common::single_sign_on_server::SingleSignOnServer;
use common::team_server::MEMBER_USER_ID;
use common::{fixed_now, test_password, valid_password};

/// An email no account has.
const NEW_EMAIL: &str = "new@example.com";

/// What an invitation of the tests is to.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum InvitedTo {
    Team,
    Diagram,
    Instance,
}

const EVERY_KIND: [InvitedTo; 3] = [InvitedTo::Team, InvitedTo::Diagram, InvitedTo::Instance];

async fn start(test_name: &str) -> (SingleSignOnServer, FakeOpenIdProvider) {
    SingleSignOnServer::start_with_provider(&format!("joining-{test_name}")).await
}

/// The claims of somebody new with a confirmed email.
fn new_person() -> Value {
    json!({ "email": NEW_EMAIL, "email_verified": true, "name": "Mary Shaw" })
}

async fn sign_in_with(
    server: &SingleSignOnServer,
    provider: &FakeOpenIdProvider,
    claims: &Value,
) -> Answer {
    let browser = server.send_to_provider("%2Fd%2Fsome-id").await;
    server
        .come_back_with_claims(provider, &browser, claims)
        .await
}

async fn sign_in_with_invitation(
    server: &SingleSignOnServer,
    provider: &FakeOpenIdProvider,
    token: &str,
    claims: &Value,
) -> Answer {
    let browser = server.send_to_provider_with_invitation(token).await;
    server
        .come_back_with_claims(provider, &browser, claims)
        .await
}

async fn owner_sends(server: &SingleSignOnServer, path: &str, body: Value) -> Answer {
    let owner = Some(server.people.owner_token.as_str());
    let body = body.to_string();
    let answer = server.send(Method::POST, path, Some(&body), owner).await;
    assert_eq!(answer.status, StatusCode::CREATED, "{path}");
    answer
}

/// The owner's invitation for this email. Answers its token and the page it opens.
async fn invite(
    server: &SingleSignOnServer,
    invited_to: InvitedTo,
    email: &str,
) -> (String, String) {
    let (path, body, page) = match invited_to {
        InvitedTo::Team => {
            let team = owner_sends(server, "/api/teams", json!({ "name": "Shop" })).await;
            let team_id = team.json()["id"].as_str().expect("an id").to_owned();
            (
                format!("/api/teams/{team_id}/invitations"),
                json!({ "email": email, "role": "admin" }),
                format!("/?team={team_id}"),
            )
        }
        InvitedTo::Diagram => (
            format!("{}/invitations", diagram_path()),
            json!({ "email": email, "level": "comment" }),
            format!("/d/{LIBRARY_ID}"),
        ),
        InvitedTo::Instance => (
            "/api/instance/invitations".to_owned(),
            json!({ "email": email }),
            "/".to_owned(),
        ),
    };
    let made = owner_sends(server, &path, body).await.json();
    let link = made["link"].as_str().expect("the link");
    let (_, token) = link.split_once('#').expect("the token is behind the #");
    clear_audit_events(&server.people.database).await;
    (token.to_owned(), page)
}

async fn count(server: &SingleSignOnServer, sql: &'static str) -> i64 {
    server.people.database.count(sql, &[]).await
}

async fn user_count(server: &SingleSignOnServer) -> i64 {
    count(server, "SELECT COUNT(*) FROM users").await
}

async fn invitation_count(server: &SingleSignOnServer) -> i64 {
    count(server, "SELECT COUNT(*) FROM invitations").await
}

async fn change_instance_settings(server: &SingleSignOnServer, changes: Value) {
    let owner = Some(server.people.owner_token.as_str());
    let body = changes.to_string();
    let saved = server
        .send(Method::PUT, "/api/instance/settings", Some(&body), owner)
        .await;
    assert_eq!(saved.status, StatusCode::OK);
}

async fn let_sign_ins_make_accounts(server: &SingleSignOnServer) {
    server
        .save_accepted(json!({ "sso_creates_accounts": true }))
        .await;
    clear_audit_events(&server.people.database).await;
}

/// The body every identity gets that has no account here and may not join.
async fn stranger_body(server: &SingleSignOnServer, provider: &FakeOpenIdProvider) -> Vec<u8> {
    let claims = json!({ "sub": "somebody-without-an-email" });
    let answer = sign_in_with(server, provider, &claims).await;
    assert_eq!(answer.status, StatusCode::FORBIDDEN);
    assert_eq!(answer.error_code(), "no_account");
    answer.body
}

fn assert_no_account(answer: &Answer, stranger_body: &[u8], case: &str) {
    assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
    assert!(answer.body == stranger_body, "{case}: another body");
    assert!(!starts_session(answer), "{case}");
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_with_the_setting_on_a_first_sign_in_makes_a_member_without_a_password() {
    let (server, provider) = start("makes-account").await;
    let_sign_ins_make_accounts(&server).await;
    let first = sign_in_with(&server, &provider, &new_person()).await;
    assert_eq!(first.status, StatusCode::SEE_OTHER);
    assert_eq!(first.header(LOCATION), Some("/d/some-id"));
    assert!(set_cookies(&first)[0].contains("Max-Age=86400; "));

    let database = &server.people.database;
    let stored = database
        .text_rows(
            "SELECT id, name, role, COALESCE(password_hash, 'none'), \
             COALESCE(email_confirmed_at, 'never') FROM users WHERE email = ?",
            &[NEW_EMAIL],
        )
        .await;
    assert_eq!(stored.len(), 1);
    let user_id = stored[0][0].as_str();
    assert_eq!(stored[0][1..4], ["Mary Shaw", "member", "none"]);
    assert!(stored[0][4].starts_with("2026-12-13T09:30:00"));
    let identities = database
        .text_rows(
            "SELECT issuer, subject, user_id FROM external_identities",
            &[],
        )
        .await;
    assert!(identities == [[provider.issuer.as_str(), CONNECTED_SUBJECT, user_id]]);
    let ways = database
        .text_rows(
            "SELECT signed_in_with FROM sessions WHERE user_id = ?",
            &[user_id],
        )
        .await;
    assert_eq!(ways, [["provider"]]);
    // Making the account is no sign-in of its own in the log.
    let details = json!({ "way": "provider" });
    let created = event_by(user_id, AuditKind::AccountCreated, "", user_id, details);
    assert_eq!(stored_events(database).await, [created]);

    // From now on the subject counts, whatever email comes with it.
    let again = sign_in_with(&server, &provider, &json!({ "email": OWNER_EMAIL })).await;
    let token = session_token(&again);
    let session = server
        .send(Method::GET, "/api/auth/session", None, Some(&token))
        .await;
    assert_eq!(session.json()["user"]["email"], NEW_EMAIL);
    assert_eq!(user_count(&server).await, 3);
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_an_email_counts_as_confirmed_only_when_the_provider_writes_true() {
    let (server, provider) = start("confirmed").await;
    let_sign_ins_make_accounts(&server).await;
    for (number, (is_verified, is_confirmed)) in [
        (json!(true), true),
        (json!(false), false),
        // Some providers write a text. Signing in works there, and the email is not confirmed.
        (json!("true"), false),
        (Value::Null, false),
    ]
    .into_iter()
    .enumerate()
    {
        let email = format!("person-{number}@example.com");
        let claims = json!({
            "sub": format!("person-{number}"),
            "email": email,
            "email_verified": is_verified,
            // As a text too, as some providers write it.
            "updated_at": "2026-12-13T09:30:00.000Z",
        });
        let answer = sign_in_with(&server, &provider, &claims).await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER, "{is_verified}");
        let confirmed_count = server
            .people
            .database
            .count(
                "SELECT COUNT(*) FROM users WHERE email = ? AND email_confirmed_at IS NOT NULL",
                &[&email],
            )
            .await;
        assert_eq!(confirmed_count == 1, is_confirmed, "{is_verified}");
    }
}

// AC: TM-08.4, TM-08.5
#[tokio::test]
async fn tm_08_5_nobody_joins_and_nobody_learns_whose_email_has_an_account() {
    let (server, provider) = start("no-account").await;
    let expected_body = stranger_body(&server, &provider).await;
    let before = server.people.database.contents().await;
    // The setting is off on a new instance.
    let answer = sign_in_with(&server, &provider, &new_person()).await;
    assert_no_account(&answer, &expected_body, "the setting is off");
    assert!(server.people.database.contents().await == before);

    let_sign_ins_make_accounts(&server).await;
    let before = server.people.database.contents().await;
    for (case, claims) in [
        (
            "the admin's email",
            json!({ "email": OWNER_EMAIL, "email_verified": true }),
        ),
        (
            "a member's, not verified",
            json!({ "email": MEMBER_EMAIL, "email_verified": false }),
        ),
        (
            "in another case",
            json!({ "email": " GRACE@Example.com ", "email_verified": true }),
        ),
        ("no email", json!({ "name": "Mary Shaw" })),
        ("no address", json!({ "email": "mary" })),
    ] {
        let answer = sign_in_with(&server, &provider, &claims).await;
        assert_no_account(&answer, &expected_body, case);
    }
    server.settle_events().await;
    assert!(
        server.people.database.contents().await == before,
        "nothing changed"
    );
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_without_the_required_claim_everybody_gets_what_a_stranger_gets() {
    let (server, provider) = start("required-claim").await;
    let expected_body = stranger_body(&server, &provider).await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    server
        .save_accepted(json!({
            "required_claim": "groups",
            "required_claim_value": "designers",
            "sso_creates_accounts": true,
        }))
        .await;
    let (token, _) = invite(&server, InvitedTo::Team, NEW_EMAIL).await;
    let refused_groups = [Value::Null, json!("staff"), json!(["staff"]), json!(true)];

    for is_suspended in [false, true] {
        if is_suspended {
            server
                .people
                .database
                .execute(
                    "UPDATE users SET suspended_at = '2026-12-13T09:00:00Z' WHERE id = ?",
                    &[MEMBER_USER_ID],
                )
                .await;
        }
        let before = server.people.database.contents().await;
        for groups in &refused_groups {
            let case = format!("suspended: {is_suspended}, {groups}");
            let connected = json!({ "groups": groups });
            let answer = sign_in_with(&server, &provider, &connected).await;
            assert_no_account(&answer, &expected_body, &case);
            let mut stranger = new_person();
            stranger["sub"] = json!("a-stranger");
            stranger["groups"] = groups.clone();
            let answer = sign_in_with(&server, &provider, &stranger).await;
            assert_no_account(&answer, &expected_body, &case);
            let answer = sign_in_with_invitation(&server, &provider, &token, &stranger).await;
            assert_no_account(&answer, &expected_body, &case);
        }
        server.settle_events().await;
        assert!(
            server.people.database.contents().await == before,
            "no session, no user and no event that names somebody"
        );
    }

    let mut stranger = new_person();
    stranger["sub"] = json!("a-stranger");
    stranger["groups"] = json!(["staff", "designers"]);
    let answer = sign_in_with(&server, &provider, &stranger).await;
    assert!(starts_session(&answer), "with the value they join");
    let suspended = sign_in_with(&server, &provider, &json!({ "groups": "designers" })).await;
    assert_eq!(suspended.error_code(), "account_suspended");
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_an_invitation_makes_the_account_and_lets_the_person_in_at_once() {
    for invited_to in EVERY_KIND {
        let (server, provider) = start(&format!("invited-{invited_to:?}").to_lowercase()).await;
        // The one to the instance works whatever the settings say about sign-up (SV-10.2).
        change_instance_settings(
            &server,
            json!({
                "sign_up_open": false,
                "invitations_create_accounts": invited_to != InvitedTo::Instance,
            }),
        )
        .await;
        let (token, page) = invite(&server, invited_to, "New@Example.com").await;
        let answer = sign_in_with_invitation(&server, &provider, &token, &new_person()).await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER, "{invited_to:?}");
        assert!(answer.header(LOCATION) == Some(page.as_str()));
        assert!(starts_session(&answer));
        assert_eq!(invitation_count(&server).await, 0, "it is used up");

        let database = &server.people.database;
        let user_id = database
            .text(
                "SELECT id FROM users WHERE email = ? AND role = 'member' \
                 AND password_hash IS NULL",
                &[NEW_EMAIL],
            )
            .await;
        let admin_count = database
            .count(
                "SELECT COUNT(*) FROM team_members WHERE user_id = ? AND role = 'admin'",
                &[&user_id],
            )
            .await;
        assert_eq!(admin_count == 1, invited_to == InvitedTo::Team);
        let grant_count = database
            .count(
                "SELECT COUNT(*) FROM diagram_user_grants WHERE user_id = ? AND level = 'comment'",
                &[&user_id],
            )
            .await;
        assert_eq!(grant_count == 1, invited_to == InvitedTo::Diagram);
        let details = json!({ "way": "invitation" });
        let created = event_by(&user_id, AuditKind::AccountCreated, "", &user_id, details);
        assert!(stored_events(database).await.contains(&created));
    }
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_an_invitation_for_another_email_makes_nothing() {
    for invited_to in EVERY_KIND {
        let (server, provider) = start(&format!("mismatch-{invited_to:?}").to_lowercase()).await;
        let_sign_ins_make_accounts(&server).await;
        let (token, _) = invite(&server, invited_to, "invited@example.com").await;
        let before = server.people.database.contents().await;
        let mut bodies = Vec::new();
        for email in [json!(NEW_EMAIL), json!(MEMBER_EMAIL), Value::Null] {
            let claims = json!({ "email": email, "email_verified": true });
            let answer = sign_in_with_invitation(&server, &provider, &token, &claims).await;
            assert_eq!(answer.status, StatusCode::FORBIDDEN);
            assert_eq!(answer.error_code(), "invitation_email_mismatch");
            assert!(!starts_session(&answer));
            bodies.push(answer.body);
        }
        bodies.dedup();
        assert_eq!(bodies.len(), 1, "it tells of no account");
        assert!(server.people.database.contents().await == before);
    }
}

// AC: TM-08.4, TM-08.5
#[tokio::test]
async fn tm_08_5_an_invitation_for_somebody_with_an_account_connects_nothing() {
    for invited_to in EVERY_KIND {
        let (server, provider) = start(&format!("has-account-{invited_to:?}").to_lowercase()).await;
        let expected_body = stranger_body(&server, &provider).await;
        let (token, _) = invite(&server, invited_to, MEMBER_EMAIL).await;
        let before = server.people.database.contents().await;
        let claims = json!({ "email": MEMBER_EMAIL, "email_verified": true });
        let answer = sign_in_with_invitation(&server, &provider, &token, &claims).await;
        assert_no_account(&answer, &expected_body, "the email has an account");
        assert!(
            server.people.database.contents().await == before,
            "the invitation is still there and the person is not in"
        );
    }
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_while_sign_up_is_closed_an_invitation_to_a_team_makes_no_account() {
    let (server, provider) = start("closed").await;
    let expected_body = stranger_body(&server, &provider).await;
    let (token, page) = invite(&server, InvitedTo::Team, NEW_EMAIL).await;
    // Turned off while the browser is at the provider.
    let browser = server.send_to_provider_with_invitation(&token).await;
    change_instance_settings(
        &server,
        json!({ "sign_up_open": false, "invitations_create_accounts": false }),
    )
    .await;
    let answer = server
        .come_back_with_claims(&provider, &browser, &new_person())
        .await;
    assert_no_account(&answer, &expected_body, "closed");
    assert_eq!(user_count(&server).await, 2);
    assert_eq!(invitation_count(&server).await, 1);

    // The setting for everybody from the provider is a way in of its own.
    let_sign_ins_make_accounts(&server).await;
    let answer = sign_in_with_invitation(&server, &provider, &token, &new_person()).await;
    assert!(answer.header(LOCATION) == Some(page.as_str()));
    assert_eq!(invitation_count(&server).await, 0);
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_an_invitation_that_ended_meanwhile_makes_no_account() {
    for (case, end_sql) in [
        ("revoked", "DELETE FROM invitations"),
        (
            "expired",
            "UPDATE invitations SET expires_at = '2026-12-13T09:30:00Z'",
        ),
        (
            "of a suspended person",
            "UPDATE users SET suspended_at = '2026-12-13T09:00:00Z' WHERE role = 'admin'",
        ),
    ] {
        let (server, provider) = start(&format!("ended-{}", case.replace(' ', "-"))).await;
        let expected_body = stranger_body(&server, &provider).await;
        let (token, _) = invite(&server, InvitedTo::Team, NEW_EMAIL).await;
        let browser = server.send_to_provider_with_invitation(&token).await;
        server.people.database.execute(end_sql, &[]).await;
        let answer = server
            .come_back_with_claims(&provider, &browser, &new_person())
            .await;
        assert_no_account(&answer, &expected_body, case);
        assert_eq!(user_count(&server).await, 2, "{case}");
    }
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_a_connected_person_with_an_invitation_signs_in_and_does_not_use_it() {
    let (server, provider) = start("connected-invited").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let (token, _) = invite(&server, InvitedTo::Team, MEMBER_EMAIL).await;
    let answer = sign_in_with_invitation(&server, &provider, &token, &json!({})).await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
    assert_eq!(
        answer.header(LOCATION),
        Some("/invite"),
        "to accept it there"
    );
    assert!(starts_session(&answer));
    assert_eq!(invitation_count(&server).await, 1);
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_the_way_from_an_invitation_keeps_only_its_token_s_hash() {
    let (server, provider) = start("start").await;
    let (token, _) = invite(&server, InvitedTo::Team, NEW_EMAIL).await;
    let body = json!({ "invitation_token": token, "next": "/d/some-id" }).to_string();
    let answer = server
        .send(Method::POST, START_PATH, Some(&body), None)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_eq!(answer.header(CACHE_CONTROL), Some("no-store"));
    let address = answer.json()["provider_address"].to_string();
    assert!(address.contains(&provider.issuer));
    assert!(!address.contains(&token), "the provider gets no token");
    let database = &server.people.database;
    let stored = database
        .text_rows(
            "SELECT next, invitation_token_hash FROM sign_in_attempts",
            &[],
        )
        .await;
    assert!(stored == [["/d/some-id".to_owned(), session_token_hash(&token)]]);
    let tables = format!("{:?}", database.contents().await);
    assert!(!tables.contains(&token), "a table holds the token");
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_the_way_from_an_invitation_that_does_not_work_is_refused() {
    let (server, _provider) = start("start-refused").await;
    let unknown = json!({ "invitation_token": "0".repeat(64) }).to_string();
    for (body, status, code) in [
        (
            unknown.as_str(),
            StatusCode::NOT_FOUND,
            "invitation_not_found",
        ),
        ("{}", StatusCode::BAD_REQUEST, "invalid_json"),
        ("", StatusCode::BAD_REQUEST, "invalid_json"),
    ] {
        let answer = server
            .send(Method::POST, START_PATH, Some(body), None)
            .await;
        assert_eq!(answer.status, status, "{body}");
        assert_eq!(answer.error_code(), code, "{body}");
        assert!(set_cookies(&answer).is_empty());
    }
    let from_elsewhere = Request::post(START_PATH)
        .header(CONTENT_TYPE, "application/json")
        .header(ORIGIN, "https://example.com")
        .body(Body::from(unknown))
        .expect("the request is valid");
    let answer = answer_of(server.state(), from_elsewhere).await;
    assert_eq!(answer.error_code(), "cross_origin");
    assert_eq!(server.attempt_count().await, 0);

    let without_provider = SingleSignOnServer::start("joining-start-no-provider").await;
    let answer = without_provider
        .send(Method::POST, START_PATH, Some("{}"), None)
        .await;
    assert_eq!(answer.status, StatusCode::NOT_FOUND);
    assert_eq!(answer.error_code(), "not_found");
}

fn identity(subject: &str) -> ProviderIdentity {
    ProviderIdentity {
        issuer: "https://id.example.com".to_owned(),
        subject: subject.to_owned(),
        authenticated_at: None,
        claims: ProviderClaims::new(serde_json::Map::new()),
    }
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_two_first_sign_ins_at_once_make_one_account() {
    let (server, _provider) = start("at-once").await;
    let repository = server.state().single_sign_on;
    for (number, [first, second]) in [
        // One identity with one email, one with a new email, and two with one email.
        [("one", "one@example.com"), ("one", "one@example.com")],
        [("two", "two@example.com"), ("two", "other@example.com")],
        [
            ("three", "three@example.com"),
            ("four", "THREE@example.com"),
        ],
    ]
    .into_iter()
    .enumerate()
    {
        let join = async |(subject, email): (&str, &str)| {
            let identity = identity(subject);
            let joining = JoiningMember {
                new_user: new_member(email, &identity.claims, fixed_now()),
                identity: &identity,
                invitation: None,
            };
            repository
                .create_joining_member(joining, UNKNOWN_CLIENT_ADDRESS)
                .await
                .expect("the database answers")
        };
        let (first, second) = tokio::join!(join(first), join(second));
        let joined_count = [&first, &second].into_iter().flatten().count();
        assert_eq!(joined_count, 1, "pair {number}");
        let expected_count = 2 + 1 + i64::try_from(number).expect("a small number");
        assert_eq!(user_count(&server).await, expected_count, "pair {number}");
        let identity_count = count(&server, "SELECT COUNT(*) FROM external_identities").await;
        assert_eq!(identity_count, expected_count - 2, "pair {number}");
    }
}

/// The real repository, whose first lookup of an identity comes too early to find it.
struct EarlyLookup {
    repository: Arc<dyn SingleSignOnRepository>,
    has_looked: AtomicBool,
}

#[async_trait]
impl SingleSignOnRepository for EarlyLookup {
    async fn store_attempt(
        &self,
        attempt: SignInAtProvider,
        now: OffsetDateTime,
    ) -> Result<(), AppError> {
        self.repository.store_attempt(attempt, now).await
    }

    async fn take_attempt(&self, state_hash: &str) -> Result<Option<SignInAtProvider>, AppError> {
        self.repository.take_attempt(state_hash).await
    }

    async fn find_user_by_identity(
        &self,
        issuer: &str,
        subject: &str,
    ) -> Result<Option<User>, AppError> {
        if !self.has_looked.swap(true, Ordering::SeqCst) {
            return Ok(None);
        }
        self.repository.find_user_by_identity(issuer, subject).await
    }

    async fn create_joining_member(
        &self,
        joining: JoiningMember<'_>,
        client_address: IpAddr,
    ) -> Result<Option<JoinedMember>, AppError> {
        self.repository
            .create_joining_member(joining, client_address)
            .await
    }

    async fn has_identity(&self, user_id: &str, issuer: &str) -> Result<bool, AppError> {
        self.repository.has_identity(user_id, issuer).await
    }

    async fn connect_identity(
        &self,
        connecting: IdentityOfSession<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<ConnectOutcome, AppError> {
        self.repository
            .connect_identity(connecting, audit_source)
            .await
    }

    async fn disconnect_identity(
        &self,
        user_id: &str,
        issuer: &str,
        kept_session_token_hash: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<DisconnectOutcome, AppError> {
        self.repository
            .disconnect_identity(user_id, issuer, kept_session_token_hash, audit_source)
            .await
    }

    async fn list_provider_team_names(&self, user_id: &str) -> Result<Vec<String>, AppError> {
        self.repository.list_provider_team_names(user_id).await
    }

    async fn count_people_not_connected(&self, issuer: &str) -> Result<i64, AppError> {
        self.repository.count_people_not_connected(issuer).await
    }

    async fn record_sign_in_again(
        &self,
        signing_in: IdentityOfSession<'_>,
        signed_in_at: OffsetDateTime,
        now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        self.repository
            .record_sign_in_again(signing_in, signed_in_at, now)
            .await
    }
}

// AC: TM-08.5
#[tokio::test]
async fn tm_08_5_the_later_of_two_first_sign_ins_signs_in_to_the_account_of_the_other() {
    let (server, provider) = start("later").await;
    let_sign_ins_make_accounts(&server).await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let browser = server.send_to_provider("%2F").await;
    let mut claims = server.good_claims(&provider, &browser);
    claims["email"] = json!(MEMBER_EMAIL);
    provider.give_token(&provider.signing_key.token(&claims));
    let state = server.state();
    let state = AppState {
        single_sign_on: Arc::new(EarlyLookup {
            repository: state.single_sign_on.clone(),
            has_looked: AtomicBool::new(false),
        }),
        ..state
    };
    let way_back = Request::get(browser.way_back())
        .header(COOKIE, browser.cookie())
        .body(Body::empty())
        .expect("the request is valid");
    let answer = answer_of(state, way_back).await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
    assert!(starts_session(&answer));
    assert_eq!(user_count(&server).await, 2);
}

async fn sign_in_with_password(server: &SingleSignOnServer, email: &str, password: &str) -> Answer {
    let body = json!({ "email": email, "password": password }).to_string();
    server
        .send(Method::POST, "/api/auth/sign-in", Some(&body), None)
        .await
}

// AC: TM-08.5, SV-04.3
#[tokio::test]
async fn tm_08_5_an_account_without_a_password_answers_as_a_wrong_one_does_until_it_gets_one() {
    let (server, provider) = start("no-password").await;
    let_sign_ins_make_accounts(&server).await;
    let joined = sign_in_with(&server, &provider, &new_person()).await;
    let token = session_token(&joined);
    let password_hasher = &server.people.password_hasher;

    let wrong_password =
        sign_in_with_password(&server, MEMBER_EMAIL, &test_password("rusty anchor ", 2)).await;
    assert_eq!(wrong_password.error_code(), "invalid_credentials");
    // The second one is what the dummy hash of the fake hasher stands for, and still no way in.
    for password in [valid_password(), test_password("ymmud", 1)] {
        let verifications_before = password_hasher.verify_count();
        let answer = sign_in_with_password(&server, NEW_EMAIL, &password).await;
        assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
        assert!(answer.body == wrong_password.body, "the same body");
        assert_eq!(password_hasher.verify_count(), verifications_before + 1);
    }

    let new_password = test_password("copper kettle ", 2);
    let change = json!({ "current_password": valid_password(), "new_password": new_password });
    let refused = server
        .send(
            Method::POST,
            "/api/account/password",
            Some(&change.to_string()),
            Some(&token),
        )
        .await;
    assert_eq!(refused.error_code(), "sign_in_again");

    // The operator's `reset-password` command gives it one.
    let operator_reset = PasswordResetService::from_ref(&server.state());
    let user = operator_reset
        .user_with_email(NEW_EMAIL)
        .await
        .expect("the account is found");
    operator_reset
        .reset_password(&user, new_password.clone())
        .await
        .expect("the password is stored");
    let answer = sign_in_with_password(&server, NEW_EMAIL, &new_password).await;
    assert_eq!(answer.status, StatusCode::OK);
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_an_account_made_with_an_invitation_tells_the_connections_of_the_person() {
    for invited_to in EVERY_KIND {
        let name = format!("tells-{invited_to:?}").to_lowercase();
        let (server, provider) = start(&name).await;
        let (token, _) = invite(&server, invited_to, NEW_EMAIL).await;
        server.people.access_changes.take();
        let answer = sign_in_with_invitation(&server, &provider, &token, &new_person()).await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER, "{invited_to:?}");
        let user_id = server
            .people
            .database
            .text("SELECT id FROM users WHERE email = ?", &[NEW_EMAIL])
            .await;
        assert_eq!(
            server.people.access_changes.take(),
            [AccessChange::OfPerson(user_id)],
            "{invited_to:?}"
        );
    }
}
