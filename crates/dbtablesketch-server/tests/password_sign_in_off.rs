//! Password sign-in turned off (TM-08.8), over the real router and a real database: instance admins
//! still get in, also while the provider is down, and for everybody else no password signs in, is made
//! or is changed. Nobody learns whose password was right.

mod common;

use std::sync::Arc;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_EMAIL;
use dbtablesketch_server::features::single_sign_on::settings::GivenSingleSignOnSettings;
use dbtablesketch_server::infrastructure::openid_provider::HttpOpenIdProvider;
use serde_json::{Value, json};

use common::audit_log::{clear_audit_events, stored_events};
use common::fake_openid_provider::{DISCOVERY_PATH, FakeOpenIdProvider, OtherProviderAnswer};
use common::mailing_server::MailingServer;
use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_EMAIL};
use common::single_sign_on_server::{
    SINGLE_SIGN_ON_PATH, SingleSignOnServer, working_single_sign_on_settings,
};
use common::team_server::MEMBER_USER_ID;
use common::{test_password, valid_password};

const SIGN_IN_PATH: &str = "/api/auth/sign-in";
const SIGN_UP_PATH: &str = "/api/auth/sign-up";
const PUBLIC_PATH: &str = "/api/instance/public";
const RESET_PATH: &str = "/api/auth/password-reset";

async fn start(test_name: &str) -> (SingleSignOnServer, FakeOpenIdProvider) {
    let name = format!("password-off-{test_name}");
    let (server, provider) = SingleSignOnServer::start_with_provider(&name).await;
    server
        .save_accepted(json!({ "password_sign_in": false }))
        .await;
    clear_audit_events(&server.people.database).await;
    (server, provider)
}

async fn sign_in(server: &SingleSignOnServer, email: &str, password: &str) -> Answer {
    let body = json!({ "email": email, "password": password }).to_string();
    server
        .send(Method::POST, SIGN_IN_PATH, Some(&body), None)
        .await
}

async fn change_member(server: &SingleSignOnServer, sql: &'static str) {
    server.people.database.execute(sql, &[MEMBER_USER_ID]).await;
}

fn wrong_password() -> String {
    test_password("another word ", 3)
}

// AC: TM-08.8, SV-04.3
#[tokio::test]
async fn tm_08_8_everybody_but_an_admin_gets_the_answer_to_a_wrong_password() {
    let (server, _provider) = start("same-answer").await;
    let mut answers = Vec::new();
    for (email, password) in [
        (MEMBER_EMAIL, valid_password()),
        (MEMBER_EMAIL, wrong_password()),
        ("nobody@example.com", valid_password()),
        (OWNER_EMAIL, wrong_password()),
    ] {
        let verified_before = server.people.password_hasher.verify_count();
        let answer = sign_in(&server, email, &password).await;
        assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
        assert_eq!(answer.error_code(), "invalid_credentials");
        // As much work for each, so the time tells nothing either.
        let verified = server.people.password_hasher.verify_count() - verified_before;
        assert_eq!(verified, 1);
        answers.push(answer);
    }
    for sql in [
        "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE id = ?",
        "UPDATE users SET suspended_at = NULL, password_hash = NULL WHERE id = ?",
    ] {
        change_member(&server, sql).await;
        answers.push(sign_in(&server, MEMBER_EMAIL, &valid_password()).await);
    }
    assert!(
        answers.iter().all(|answer| *answer == answers[0]),
        "one answer for all, every byte and header"
    );
}

// AC: TM-08.8, SV-12.2
#[tokio::test]
async fn tm_08_8_a_right_password_counts_and_is_logged_as_a_failed_sign_in() {
    let (server, _provider) = start("counted").await;
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        let refused = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
        assert_eq!(refused.status, StatusCode::UNAUTHORIZED);
        server.settle_events().await;
    }
    let locked = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(locked.error_code(), "too_many_sign_ins");
    let events = stored_events(&server.people.database).await;
    assert_eq!(events.len(), FAILED_SIGN_INS_PER_EMAIL);
    for event in events {
        assert_eq!(event.kind, AuditKind::SignInFailed.as_str());
        assert_eq!(event.subject_id, MEMBER_USER_ID);
        let details = json!({ "way": "password", "failure": "password_sign_in_off" });
        assert_eq!(event.details, details);
    }
}

// AC: TM-08.8
#[tokio::test]
async fn tm_08_8_an_admin_signs_in_with_a_password_while_the_provider_is_down() {
    let (server, provider) = start("admin").await;
    let status = OtherProviderAnswer::Status(StatusCode::SERVICE_UNAVAILABLE);
    provider.answer_otherwise(DISCOVERY_PATH, Some(status));
    let signed_in = sign_in(&server, OWNER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.status, StatusCode::OK);
    // And turns it on again for the others, whose sessions went on all the time.
    let member = Some(server.people.member_token.as_str());
    let session = server
        .send(Method::GET, "/api/auth/session", None, member)
        .await;
    assert_eq!(session.status, StatusCode::OK);
    server
        .save_accepted(json!({ "password_sign_in": true }))
        .await;
    let signed_in = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.status, StatusCode::OK);
}

// AC: TM-08.8
#[tokio::test]
async fn tm_08_8_the_public_answer_says_passwords_are_off_also_with_a_broken_provider() {
    let (mut server, _provider) = start("public-answer").await;
    async fn read_public(server: &SingleSignOnServer) -> Value {
        server
            .send(Method::GET, PUBLIC_PATH, None, None)
            .await
            .json()
    }
    let public = read_public(&server).await;
    assert_eq!(public["password_sign_in"], false);
    assert_eq!(public["provider_name"], "Example");

    // Nobody can sign in at the provider now, and an admin still has to find the form.
    let public_url = server.public_url.take();
    let public = read_public(&server).await;
    assert_eq!(public["password_sign_in"], false);
    assert_eq!(public.get("provider_name"), None);

    server.public_url = public_url;
    server
        .save_accepted(json!({ "password_sign_in": true }))
        .await;
    assert_eq!(read_public(&server).await.get("password_sign_in"), None);
}

// AC: TM-08.8, TM-08.5
#[tokio::test]
async fn tm_08_8_nobody_makes_an_account_with_a_password() {
    let (server, provider) = start("sign-up").await;
    let owner = Some(server.people.owner_token.as_str());
    let open = json!({ "sign_up_open": true, "invitations_create_accounts": true }).to_string();
    let saved = server
        .send(Method::PUT, "/api/instance/settings", Some(&open), owner)
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    let public = server.send(Method::GET, PUBLIC_PATH, None, None).await;
    assert_eq!(public.json()["sign_up_open"], false);

    let person = json!({
        "name": "Mary Shaw",
        "email": "new@example.com",
        "password": valid_password(),
    });
    let body = person.to_string();
    let refused = server
        .send(Method::POST, SIGN_UP_PATH, Some(&body), None)
        .await;
    assert_eq!(refused.status, StatusCode::FORBIDDEN);
    assert_eq!(refused.error_code(), "sign_up_closed");

    let user_count = "SELECT COUNT(*) FROM users";
    for (path, body) in [
        ("/api/teams", json!({ "name": "Shop" })),
        ("", json!({ "email": "new@example.com" })),
    ] {
        // To a team, then to the instance.
        let path = if path.is_empty() {
            "/api/instance/invitations".to_owned()
        } else {
            let made = server
                .send(Method::POST, path, Some(&body.to_string()), owner)
                .await;
            let team_id = made.json()["id"].as_str().expect("an id").to_owned();
            format!("/api/teams/{team_id}/invitations")
        };
        let body = json!({ "email": "new@example.com", "role": "member" }).to_string();
        let invited = server.send(Method::POST, &path, Some(&body), owner).await;
        assert_eq!(invited.status, StatusCode::CREATED, "{path}");
        let answered = invited.json();
        let link = answered["link"].as_str().expect("a link");
        let (_, token) = link.split_once('#').expect("a token");

        let body = json!({ "token": token }).to_string();
        let opened = server
            .send(Method::POST, "/api/invitations/read", Some(&body), None)
            .await;
        assert_eq!(opened.status, StatusCode::OK, "{path}");
        assert_eq!(opened.json()["can_create_account"], false, "{path}");
        let mut body = person.clone();
        body["token"] = json!(token);
        let refused = server
            .send(
                Method::POST,
                "/api/invitations/sign-up",
                Some(&body.to_string()),
                None,
            )
            .await;
        assert_eq!(refused.status, StatusCode::FORBIDDEN, "{path}");
        assert_eq!(refused.error_code(), "sign_up_closed", "{path}");
        let database = &server.people.database;
        assert_eq!(database.count(user_count, &[]).await, 2, "{path}");

        // At the provider the invitation still makes one.
        if path.starts_with("/api/instance") {
            let browser = server.send_to_provider_with_invitation(token).await;
            let claims = json!({ "sub": "somebody-new", "email": "new@example.com" });
            let joined = server
                .come_back_with_claims(&provider, &browser, &claims)
                .await;
            assert_eq!(joined.status, StatusCode::SEE_OTHER);
            assert_eq!(database.count(user_count, &[]).await, 3);
        }
    }
}

/// Saves these single sign-on settings as the instance admin.
async fn save_settings(mailing: &MailingServer, changes: Value) {
    let owner_token = mailing.server.people.owner_token.clone();
    let saved = mailing
        .send(
            Method::PUT,
            SINGLE_SIGN_ON_PATH,
            Some(changes),
            Some(&owner_token),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
}

// AC: TM-08.8, AC-05.3
#[tokio::test]
async fn tm_08_8_a_password_reset_changes_nothing_for_anybody_but_an_admin() {
    let mut mailing = MailingServer::start("password-off-reset").await;
    let provider = FakeOpenIdProvider::start().await;
    mailing.server.openid_provider = Arc::new(HttpOpenIdProvider::default());
    save_settings(&mailing, working_single_sign_on_settings(&provider.issuer)).await;
    let earlier_token = mailing.reset_token_for(MEMBER_EMAIL).await;
    save_settings(&mailing, json!({ "password_sign_in": false })).await;

    let set_password = async |token: &str| {
        let body = json!({ "token": token, "password": wrong_password() });
        mailing
            .send(Method::PUT, RESET_PATH, Some(body), None)
            .await
    };
    let refused = set_password(&earlier_token).await;
    let unknown = set_password("no-such-token").await;
    assert_eq!(refused.error_code(), "reset_link_not_found");
    assert!(refused == unknown, "as for a link nobody made");

    let mail_count = mailing.mails().len();
    let body = json!({ "email": MEMBER_EMAIL });
    let asked = mailing
        .send(Method::POST, RESET_PATH, Some(body), None)
        .await;
    assert_eq!(asked.status, StatusCode::ACCEPTED);
    let mails = mailing.mails();
    assert_eq!(mails.len(), mail_count + 1);
    let text = mails.last().expect("a mail").part("text/plain");
    assert!(text.contains("Continue with Example"));
    assert!(!text.contains("has no password"), "it has one");
    assert!(!text.contains("://"), "no link");

    let admin_token = mailing.reset_token_for(OWNER_EMAIL).await;
    let changed = set_password(&admin_token).await;
    assert!(changed.status.is_success(), "an admin's");
}

// AC: TM-08.8
#[tokio::test]
async fn tm_08_8_no_save_and_no_environment_leaves_everybody_without_a_way_in() {
    let (mut server, provider) = start("way-in").await;
    let refused = server.save(json!({ "issuer": "" })).await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    let fields = &refused.json()["error"]["fields"];
    assert_eq!(fields["password_sign_in"]["code"], "provider_required");
    let both = json!({ "issuer": "", "password_sign_in": true });
    assert_eq!(server.save_accepted(both).await["password_sign_in"], true);

    // Turned off for a provider of the environment that is not there any more.
    let settings = working_single_sign_on_settings(&provider.issuer);
    server.given = GivenSingleSignOnSettings {
        issuer: Some(provider.issuer.clone()),
        ..GivenSingleSignOnSettings::default()
    };
    server
        .save_accepted(json!({
            "client_id": settings["client_id"],
            "client_secret": settings["client_secret"],
            "password_sign_in": false,
        }))
        .await;
    let refused = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(refused.status, StatusCode::UNAUTHORIZED);
    server.given = GivenSingleSignOnSettings::default();
    assert_eq!(server.read().await["password_sign_in"], true);
    let signed_in = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.status, StatusCode::OK);
    // The next provider does not turn passwords off again by itself.
    let saved = server.save_accepted(settings).await;
    assert_eq!(saved["password_sign_in"], true);

    // Turned off by the environment without any provider.
    server.save_accepted(json!({ "issuer": "" })).await;
    server.given = GivenSingleSignOnSettings {
        password_sign_in: Some(false),
        ..GivenSingleSignOnSettings::default()
    };
    let signed_in = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.status, StatusCode::OK);
}

// AC: TM-08.8
#[tokio::test]
async fn tm_08_8_the_settings_say_how_many_people_have_not_connected_yet() {
    let (server, provider) = start("not-connected").await;
    let not_connected = async || server.read().await["people_not_connected"].clone();
    assert_eq!(not_connected().await, 2);
    server
        .connect("https://id.example.com", MEMBER_USER_ID)
        .await;
    assert_eq!(not_connected().await, 2, "another provider");
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    assert_eq!(not_connected().await, 1);
    server
        .people
        .database
        .execute(
            "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE email = ?",
            &[OWNER_EMAIL],
        )
        .await;
    let sql = "SELECT COUNT(*) FROM users WHERE suspended_at IS NOT NULL";
    assert_eq!(server.people.database.count(sql, &[]).await, 1);
    let count = server
        .state()
        .single_sign_on
        .count_people_not_connected(&provider.issuer)
        .await
        .expect("the database answers");
    assert_eq!(count, 0, "a suspended person");
}
