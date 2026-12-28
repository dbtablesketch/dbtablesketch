//! What a signed-in person does at the provider, over the real router and a real database: connecting
//! their account and disconnecting it (TM-08.6), signing in again in place of a password and signing out
//! there (TM-08.9). Each check of the way back is tested where everything else is right.

mod common;

use std::sync::Arc;

use axum::http::header::LOCATION;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::access_changes::AccessChange;
use dbtablesketch_server::features::audit::event::AuditSource;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_EMAIL;
use dbtablesketch_server::features::single_sign_on::repository::DisconnectOutcome;
use dbtablesketch_server::features::single_sign_on::settings::GivenSingleSignOnSettings;
use dbtablesketch_server::features::single_sign_on::sign_in_attempt::ATTEMPT_LIFETIME;
use dbtablesketch_server::infrastructure::openid_provider::HttpOpenIdProvider;
use serde_json::{Value, json};
use time::Duration;

use common::audit_log::{hide_audit_events, member_event, stored_events};
use common::fake_openid_provider::{
    DISCOVERY_PATH, FakeOpenIdProvider, OtherProviderAnswer, query_of,
};
use common::provider_sign_in::{
    BrowserAtProvider, CALLBACK_PATH, CONNECT_PATH, CONNECTED_SUBJECT, DISCONNECT_PATH,
    PAGE_ACCEPT, SIGN_IN_AGAIN_PATH, START_PATH, starts_session,
};
use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_EMAIL, session_token};
use common::single_sign_on_server::{SingleSignOnServer, working_single_sign_on_settings};
use common::team_server::MEMBER_USER_ID;
use common::{fixed_now, test_password, valid_password};

const ACCOUNT_PATH: &str = "/api/account";
const PASSWORD_PATH: &str = "/api/account/password";
const SIGN_OUT_PATH: &str = "/api/auth/sign-out";
const OTHER_EMAIL: &str = "grace.hopper@example.com";

async fn start(test_name: &str) -> (SingleSignOnServer, FakeOpenIdProvider) {
    SingleSignOnServer::start_with_provider(&format!("connecting-{test_name}")).await
}

/// A server whose member is connected, has no password and signed in at the provider: with the token of
/// that session.
async fn start_with_only_the_provider(
    test_name: &str,
) -> (SingleSignOnServer, FakeOpenIdProvider, String) {
    let (server, provider) = start(test_name).await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    server
        .people
        .database
        .execute(
            "UPDATE users SET password_hash = NULL WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let signed_in = server.sign_in_at_provider(&provider, "%2F").await;
    let token = session_token(&signed_in);
    (server, provider, token)
}

fn password_body() -> Value {
    json!({ "current_password": valid_password() })
}

async fn send(
    server: &SingleSignOnServer,
    method: Method,
    path: &str,
    body: Value,
    token: &str,
) -> Answer {
    server
        .send(method, path, Some(&body.to_string()), Some(token))
        .await
}

async fn send_to_connect(server: &SingleSignOnServer, token: &str) -> BrowserAtProvider {
    server
        .send_to_provider_from_session(CONNECT_PATH, password_body(), token)
        .await
}

/// Signs the person of this session in at the provider again.
async fn sign_in_again(
    server: &SingleSignOnServer,
    provider: &FakeOpenIdProvider,
    token: &str,
) -> Answer {
    let browser = server
        .send_to_provider_from_session(SIGN_IN_AGAIN_PATH, json!({}), token)
        .await;
    server.give_good_token(provider, &browser);
    server.come_back_with_session(&browser, token, "").await
}

/// Who is connected to [`CONNECTED_SUBJECT`] or anything else, as user and subject.
async fn identities(server: &SingleSignOnServer) -> Vec<Vec<String>> {
    server
        .people
        .database
        .text_rows(
            "SELECT user_id, subject FROM external_identities ORDER BY user_id, subject",
            &[],
        )
        .await
}

async fn account(server: &SingleSignOnServer, token: &str) -> Value {
    let answer = server
        .send(Method::GET, ACCOUNT_PATH, None, Some(token))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()["user"].clone()
}

async fn is_signed_in(server: &SingleSignOnServer, token: &str) -> bool {
    let answer = server
        .send(Method::GET, "/api/auth/session", None, Some(token))
        .await;
    answer.status == StatusCode::OK
}

fn assert_error(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
    assert!(!starts_session(answer), "{case}");
}

// AC: TM-08.6, SV-12.2
#[tokio::test]
async fn tm_08_6_a_person_connects_their_account_and_signs_in_there_from_then_on() {
    let (server, provider) = start("way-through").await;
    let token = server.people.member_token.clone();
    assert_eq!(account(&server, &token).await["provider_connected"], false);
    let session_count = server.session_count().await;

    let browser = send_to_connect(&server, &token).await;
    let sent_with = query_of(&browser.provider_address);
    assert!(!sent_with.contains_key("prompt"));
    server.give_good_token(&provider, &browser);
    let answer = server
        .come_back_with_session(&browser, &token, PAGE_ACCEPT)
        .await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
    assert_eq!(answer.header(LOCATION), Some("/settings/account"));
    assert!(!starts_session(&answer), "the session stays the same");
    assert_eq!(server.session_count().await, session_count);
    assert_eq!(
        identities(&server).await,
        [[MEMBER_USER_ID, CONNECTED_SUBJECT]]
    );
    let event = member_event(AuditKind::ProviderConnected, "", MEMBER_USER_ID, json!({}));
    assert_eq!(stored_events(&server.people.database).await, [event]);
    let connected = account(&server, &token).await;
    assert_eq!(connected["provider_connected"], true);
    assert_eq!(connected["has_password"], true);

    let signed_in = server.sign_in_at_provider(&provider, "%2F").await;
    assert_eq!(signed_in.status, StatusCode::SEE_OTHER);
    let session = account(&server, &session_token(&signed_in)).await;
    assert_eq!(session["email"], MEMBER_EMAIL);
}

// AC: TM-08.6, AC-01.7
#[tokio::test]
async fn tm_08_6_connecting_and_disconnecting_ask_for_the_password_and_count_wrong_ones() {
    for path in [CONNECT_PATH, DISCONNECT_PATH] {
        let (server, provider) = start("password").await;
        if path == DISCONNECT_PATH {
            server.connect(&provider.issuer, MEMBER_USER_ID).await;
        }
        let identities_before = identities(&server).await;
        let token = server.people.member_token.clone();
        for body in [json!({}), json!({ "current_password": "" })] {
            let missing = send(&server, Method::POST, path, body, &token).await;
            let unprocessable = StatusCode::UNPROCESSABLE_ENTITY;
            assert_error(&missing, unprocessable, "wrong_password", path);
        }
        let wrong = json!({ "current_password": test_password("tin lantern ", 2) });
        for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
            let refused = send(&server, Method::POST, path, wrong.clone(), &token).await;
            let unprocessable = StatusCode::UNPROCESSABLE_ENTITY;
            assert_error(&refused, unprocessable, "wrong_password", path);
        }
        let locked = send(&server, Method::POST, path, password_body(), &token).await;
        let too_many = StatusCode::TOO_MANY_REQUESTS;
        assert_error(&locked, too_many, "too_many_sign_ins", path);
        assert_eq!(server.attempt_count().await, 0, "{path}");
        assert_eq!(identities(&server).await, identities_before, "{path}");
    }
}

// AC: TM-08.6, TM-08.9
#[tokio::test]
async fn tm_08_6_the_way_back_counts_only_with_the_session_it_was_started_from() {
    for path in [CONNECT_PATH, SIGN_IN_AGAIN_PATH] {
        for case in [
            "no session",
            "another person's",
            "another of the same person",
            "an ended one",
            "an expired one",
            "a suspended account",
        ] {
            let (server, provider) = start("session").await;
            if path == SIGN_IN_AGAIN_PATH {
                server.connect(&provider.issuer, MEMBER_USER_ID).await;
            }
            let identities_before = identities(&server).await;
            let token = server.people.member_token.clone();
            let browser = server
                .send_to_provider_from_session(path, password_body(), &token)
                .await;
            server.give_good_token(&provider, &browser);
            let database = &server.people.database;
            let (come_back_with, code) = match case {
                "no session" => (String::new(), "sign_in_failed"),
                "another person's" => (server.people.owner_token.clone(), "sign_in_failed"),
                "another of the same person" => {
                    let body = json!({ "email": MEMBER_EMAIL, "password": valid_password() });
                    let signed_in = server
                        .send(
                            Method::POST,
                            "/api/auth/sign-in",
                            Some(&body.to_string()),
                            None,
                        )
                        .await;
                    (session_token(&signed_in), "sign_in_failed")
                }
                "an ended one" => {
                    server
                        .send(Method::POST, SIGN_OUT_PATH, None, Some(&token))
                        .await;
                    assert_eq!(server.attempt_count().await, 0, "it goes with the session");
                    (token.clone(), "sign_in_failed")
                }
                "an expired one" => {
                    database
                        .execute(
                            "UPDATE sessions SET expires_at = '2026-12-13T09:30:00.000000Z' \
                             WHERE user_id = ?",
                            &[MEMBER_USER_ID],
                        )
                        .await;
                    (token.clone(), "sign_in_failed")
                }
                _ => {
                    database
                        .execute(
                            "UPDATE users SET suspended_at = '2026-12-13T09:00:00Z' WHERE id = ?",
                            &[MEMBER_USER_ID],
                        )
                        .await;
                    (token.clone(), "account_suspended")
                }
            };
            let session_count = server.session_count().await;
            let answer = server
                .come_back_with_session(&browser, &come_back_with, "")
                .await;
            let status = if code == "account_suspended" {
                StatusCode::FORBIDDEN
            } else {
                assert!(provider.token_requests().is_empty(), "{path}: {case}");
                StatusCode::UNAUTHORIZED
            };
            assert_error(&answer, status, code, &format!("{path}: {case}"));
            assert_eq!(server.session_count().await, session_count, "{case}");
            assert_eq!(identities(&server).await, identities_before, "{case}");
            assert_eq!(marked_session_count(&server).await, 0, "{path}: {case}");
        }
    }
}

/// How many sessions have a sign-in that was done again.
async fn marked_session_count(server: &SingleSignOnServer) -> i64 {
    server
        .people
        .database
        .count(
            "SELECT COUNT(*) FROM sessions WHERE signed_in_again_at IS NOT NULL",
            &[],
        )
        .await
}

// AC: TM-08.6, TM-08.9
#[tokio::test]
async fn tm_08_6_the_way_back_needs_the_cookie_of_the_browser_that_started() {
    for path in [CONNECT_PATH, SIGN_IN_AGAIN_PATH] {
        let (server, provider) = start("browser").await;
        let token = server.people.member_token.clone();
        let browser = server
            .send_to_provider_from_session(path, password_body(), &token)
            .await;
        server.give_good_token(&provider, &browser);
        let session_cookie = format!("dbtablesketch_session={token}");
        let answer = server
            .open(&browser.way_back(), &session_cookie, PAGE_ACCEPT)
            .await;
        assert_eq!(answer.header(LOCATION), Some("/login?error=sign_in_failed"));
        assert!(identities(&server).await.is_empty(), "{path}");
        assert_eq!(marked_session_count(&server).await, 0, "{path}");
    }
}

// AC: TM-08.3, TM-08.6, TM-08.9
#[tokio::test]
async fn tm_08_6_an_attempt_is_good_only_for_what_it_was_started_for() {
    let (server, provider) = start("purpose").await;
    let token = server.people.member_token.clone();

    // To sign in, with the session of somebody who is not connected: it connects nothing.
    let browser = server.send_to_provider("%2F").await;
    server.give_good_token(&provider, &browser);
    let answer = server.come_back_with_session(&browser, &token, "").await;
    assert_error(&answer, StatusCode::FORBIDDEN, "no_account", "to sign in");
    assert!(identities(&server).await.is_empty());

    // To sign in again, by somebody who is not connected: nor does this one.
    let answer = sign_in_again(&server, &provider, &token).await;
    let forbidden = StatusCode::FORBIDDEN;
    assert_error(&answer, forbidden, "sign_in_again", "to sign in again");
    assert!(identities(&server).await.is_empty());

    // To connect, or to sign in again, of an identity that could sign in: no session comes of it.
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let owner_token = server.people.owner_token.clone();
    for path in [CONNECT_PATH, SIGN_IN_AGAIN_PATH] {
        let session_count = server.session_count().await;
        let browser = server
            .send_to_provider_from_session(path, password_body(), &owner_token)
            .await;
        server.give_good_token(&provider, &browser);
        let answer = server.come_back(&browser).await;
        assert_error(&answer, StatusCode::UNAUTHORIZED, "sign_in_failed", path);
        assert_eq!(server.session_count().await, session_count, "{path}");
    }

    // To connect: it is no sign-in that was done again.
    assert_eq!(marked_session_count(&server).await, 0);
}

// AC: TM-08.6
#[tokio::test]
async fn tm_08_6_an_identity_of_another_account_and_a_second_one_are_refused() {
    let (server, provider) = start("in-use").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let owner_token = server.people.owner_token.clone();
    for (accept, status) in [
        ("", StatusCode::CONFLICT),
        (PAGE_ACCEPT, StatusCode::SEE_OTHER),
    ] {
        let browser = send_to_connect(&server, &owner_token).await;
        server.give_good_token(&provider, &browser);
        let answer = server
            .come_back_with_session(&browser, &owner_token, accept)
            .await;
        assert_eq!(answer.status, status);
        if accept.is_empty() {
            assert_eq!(answer.error_code(), "identity_in_use");
        } else {
            let page = answer.header(LOCATION);
            assert_eq!(page, Some("/settings/account?error=identity_in_use"));
        }
    }

    let member_token = server.people.member_token.clone();
    let again = send(
        &server,
        Method::POST,
        CONNECT_PATH,
        password_body(),
        &member_token,
    )
    .await;
    assert_error(&again, StatusCode::CONFLICT, "already_connected", "started");

    // Started twice before either came back.
    let first = send_to_connect(&server, &owner_token).await;
    let second = send_to_connect(&server, &owner_token).await;
    for (browser, subject) in [(&first, "first"), (&second, "second")] {
        let mut claims = server.good_claims(&provider, browser);
        claims["sub"] = json!(subject);
        provider.give_token(&provider.signing_key.token(&claims));
        let answer = server
            .come_back_with_session(browser, &owner_token, "")
            .await;
        if subject == "first" {
            assert_eq!(answer.status, StatusCode::SEE_OTHER);
        } else {
            assert_error(&answer, StatusCode::CONFLICT, "already_connected", subject);
        }
    }
    assert_eq!(identities(&server).await.len(), 2);
}

// AC: TM-08.5, TM-08.6
#[tokio::test]
async fn tm_08_6_an_identity_without_the_required_claim_is_not_connected() {
    let (server, provider) = start("claim").await;
    let claim = json!({ "required_claim": "groups", "required_claim_value": "designers" });
    server.save_accepted(claim).await;
    let token = server.people.member_token.clone();
    let browser = send_to_connect(&server, &token).await;
    server.give_good_token(&provider, &browser);
    let answer = server
        .come_back_with_session(&browser, &token, PAGE_ACCEPT)
        .await;
    let page = answer.header(LOCATION);
    assert_eq!(page, Some("/settings/account?error=no_account"));
    assert!(identities(&server).await.is_empty());
}

// AC: TM-08.6, TM-08.9
#[tokio::test]
async fn tm_08_6_a_refusal_leads_back_to_the_page_that_asked() {
    let (server, provider) = start("refusal-page").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let token = server.people.owner_token.clone();
    for (next, page) in [
        (json!({}), "/settings/account?error=sign_in_again"),
        (
            json!({ "next": "/settings/account?change=email#email" }),
            "/settings/account?change=email&error=sign_in_again#email",
        ),
        (
            json!({ "next": "https://example.com" }),
            "/?error=sign_in_again",
        ),
    ] {
        let browser = server
            .send_to_provider_from_session(SIGN_IN_AGAIN_PATH, next, &token)
            .await;
        server.give_good_token(&provider, &browser);
        let answer = server
            .come_back_with_session(&browser, &token, PAGE_ACCEPT)
            .await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER);
        assert_eq!(answer.header(LOCATION), Some(page));
    }

    let too_late = send_to_connect(&server, &token).await;
    server.people.clock.set(fixed_now() + ATTEMPT_LIFETIME);
    server.give_good_token(&provider, &too_late);
    let answer = server
        .come_back_with_session(&too_late, &token, PAGE_ACCEPT)
        .await;
    let page = answer.header(LOCATION);
    assert_eq!(page, Some("/settings/account?error=sign_in_failed"));
}

// AC: TM-08.6, SV-12.2, RT-04.4
#[tokio::test]
async fn tm_08_6_disconnecting_ends_the_other_sessions_from_the_provider_only() {
    let (server, provider) = start("disconnect").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let password_token = server.people.member_token.clone();
    let this_token = session_token(&server.sign_in_at_provider(&provider, "%2F").await);
    let other_token = session_token(&server.sign_in_at_provider(&provider, "%2F").await);
    common::audit_log::clear_audit_events(&server.people.database).await;
    server.people.access_changes.take();

    let answer = send(
        &server,
        Method::POST,
        DISCONNECT_PATH,
        password_body(),
        &this_token,
    )
    .await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    assert_eq!(
        server.people.access_changes.take(),
        [AccessChange::OfPerson(MEMBER_USER_ID.to_owned())]
    );
    assert!(identities(&server).await.is_empty());
    assert!(
        is_signed_in(&server, &this_token).await,
        "the one that asked"
    );
    assert!(is_signed_in(&server, &password_token).await, "a password's");
    assert!(!is_signed_in(&server, &other_token).await, "the other one");
    let kind = AuditKind::ProviderDisconnected;
    let event = member_event(kind, "", MEMBER_USER_ID, json!({}));
    assert_eq!(stored_events(&server.people.database).await, [event]);

    let again = send(
        &server,
        Method::POST,
        DISCONNECT_PATH,
        password_body(),
        &this_token,
    )
    .await;
    assert_error(&again, StatusCode::NOT_FOUND, "not_found", "twice");
    let signed_in = server.sign_in_at_provider(&provider, "%2F").await;
    assert_eq!(signed_in.error_code(), "no_account");
}

// AC: TM-08.6
#[tokio::test]
async fn tm_08_6_of_two_disconnects_at_once_one_is_done() {
    let (server, provider) = start("disconnect-twice").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let token = server.people.member_token.clone();
    let disconnect = || {
        send(
            &server,
            Method::POST,
            DISCONNECT_PATH,
            password_body(),
            &token,
        )
    };
    let (one, other) = tokio::join!(disconnect(), disconnect());
    let mut statuses = [one.status, other.status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::NO_CONTENT, StatusCode::NOT_FOUND]);
}

// AC: TM-08.6
#[tokio::test]
async fn tm_08_6_the_last_way_to_sign_in_stays() {
    let (server, provider, token) = start_with_only_the_provider("last-way").await;
    for body in [json!({}), password_body()] {
        let refused = send(&server, Method::POST, DISCONNECT_PATH, body, &token).await;
        let conflict = StatusCode::CONFLICT;
        assert_error(&refused, conflict, "last_sign_in_method", "no password");
    }
    // Judged once more where it is stored, for a request that looked before.
    let outcome = server
        .state()
        .single_sign_on
        .disconnect_identity(
            MEMBER_USER_ID,
            &provider.issuer,
            &session_token_hash(&token),
            AuditSource::by_user(MEMBER_USER_ID, fixed_now()),
        )
        .await
        .expect("the database answers");
    assert_eq!(outcome, DisconnectOutcome::LastSignInMethod);
    assert_eq!(identities(&server).await.len(), 1);
}

// AC: TM-08.6, TM-08.8
#[tokio::test]
async fn tm_08_6_a_password_that_signs_nobody_in_is_no_other_way() {
    for (is_admin, status) in [
        (false, StatusCode::CONFLICT),
        (true, StatusCode::NO_CONTENT),
    ] {
        let (server, provider) = start("password-off").await;
        server
            .save_accepted(json!({ "password_sign_in": false }))
            .await;
        let (user_id, token) = if is_admin {
            let email = OWNER_EMAIL;
            let sql = "SELECT id FROM users WHERE email = ?";
            let owner_id = server.people.database.text(sql, &[email]).await;
            (owner_id, server.people.owner_token.clone())
        } else {
            (
                MEMBER_USER_ID.to_owned(),
                server.people.member_token.clone(),
            )
        };
        server.connect(&provider.issuer, &user_id).await;
        let answer = send(
            &server,
            Method::POST,
            DISCONNECT_PATH,
            password_body(),
            &token,
        )
        .await;
        assert_eq!(answer.status, status, "an admin: {is_admin}");
    }
}

// AC: TM-08.4, TM-08.6
#[tokio::test]
async fn tm_08_6_an_identity_of_an_earlier_provider_is_no_connection() {
    let (server, provider) = start("earlier-provider").await;
    server
        .connect("https://id.example.com", MEMBER_USER_ID)
        .await;
    let token = server.people.member_token.clone();
    assert_eq!(account(&server, &token).await["provider_connected"], false);
    let refused = send(
        &server,
        Method::POST,
        DISCONNECT_PATH,
        password_body(),
        &token,
    )
    .await;
    assert_error(&refused, StatusCode::NOT_FOUND, "not_found", "disconnect");
    let browser = send_to_connect(&server, &token).await;
    server.give_good_token(&provider, &browser);
    let connected = server.come_back_with_session(&browser, &token, "").await;
    assert_eq!(connected.status, StatusCode::SEE_OTHER);
    assert_eq!(identities(&server).await.len(), 2);
}

// AC: SV-12.4, TM-08.6
#[tokio::test]
async fn sv_12_4_connecting_and_disconnecting_without_their_event_are_undone() {
    for is_connecting in [true, false] {
        let (server, provider) = start("event-fails").await;
        let token = server.people.member_token.clone();
        let answer = if is_connecting {
            let browser = send_to_connect(&server, &token).await;
            server.give_good_token(&provider, &browser);
            hide_audit_events(&server.people.database).await;
            server.come_back_with_session(&browser, &token, "").await
        } else {
            server.connect(&provider.issuer, MEMBER_USER_ID).await;
            hide_audit_events(&server.people.database).await;
            send(
                &server,
                Method::POST,
                DISCONNECT_PATH,
                password_body(),
                &token,
            )
            .await
        };
        assert_eq!(answer.status, StatusCode::INTERNAL_SERVER_ERROR);
        let identity_count = identities(&server).await.len();
        assert_eq!(identity_count, usize::from(!is_connecting));
    }
}

// AC: TM-08.9
#[tokio::test]
async fn tm_08_9_an_account_without_a_password_signs_in_again_for_what_asks_for_one() {
    let deletion = json!({ "confirmation": MEMBER_EMAIL });
    let new_password = json!({ "new_password": test_password("copper kettle ", 2) });
    for (method, path, body, status) in [
        (
            Method::PATCH,
            ACCOUNT_PATH,
            json!({ "email": OTHER_EMAIL }),
            StatusCode::OK,
        ),
        (
            Method::POST,
            PASSWORD_PATH,
            new_password,
            StatusCode::NO_CONTENT,
        ),
        (
            Method::DELETE,
            ACCOUNT_PATH,
            deletion,
            StatusCode::NO_CONTENT,
        ),
    ] {
        let case = format!("{method} {path}");
        let (server, provider, token) = start_with_only_the_provider("again").await;
        assert_eq!(account(&server, &token).await["has_password"], false);
        // More often than wrong passwords may be tried: there is nothing to guess.
        for _ in 0..=FAILED_SIGN_INS_PER_EMAIL {
            let refused = send(&server, method.clone(), path, body.clone(), &token).await;
            assert_error(&refused, StatusCode::FORBIDDEN, "sign_in_again", &case);
        }

        let browser = server
            .send_to_provider_from_session(SIGN_IN_AGAIN_PATH, json!({}), &token)
            .await;
        let sent_with = query_of(&browser.provider_address);
        assert_eq!(sent_with["prompt"], "login");
        assert_eq!(sent_with["max_age"], "0");
        server.give_good_token(&provider, &browser);
        let session_count = server.session_count().await;
        let answer = server.come_back_with_session(&browser, &token, "").await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER, "{case}");
        assert_eq!(answer.header(LOCATION), Some("/settings/account"));
        assert!(!starts_session(&answer));
        assert_eq!(server.session_count().await, session_count);

        let done = send(&server, method, path, body, &token).await;
        assert_eq!(done.status, status, "{case}");
    }
}

// AC: TM-08.9
#[tokio::test]
async fn tm_08_9_signing_in_again_is_good_for_five_minutes_and_one_session() {
    let (server, provider, token) = start_with_only_the_provider("five-minutes").await;
    let other_token = session_token(&server.sign_in_at_provider(&provider, "%2F").await);
    let signed_in = sign_in_again(&server, &provider, &token).await;
    assert_eq!(signed_in.status, StatusCode::SEE_OTHER);
    let change_email = async |token: &str, email: &str| {
        let body = json!({ "email": email });
        send(&server, Method::PATCH, ACCOUNT_PATH, body, token).await
    };
    let refused = change_email(&other_token, OTHER_EMAIL).await;
    assert_error(
        &refused,
        StatusCode::FORBIDDEN,
        "sign_in_again",
        "another session",
    );

    let almost_over = fixed_now() + Duration::minutes(5) - Duration::SECOND;
    server.people.clock.set(almost_over);
    let changed = change_email(&token, OTHER_EMAIL).await;
    assert_eq!(changed.status, StatusCode::OK);
    let changed = change_email(&token, "hopper@example.com").await;
    assert_eq!(changed.status, StatusCode::OK, "it is not used up");
    server.people.clock.set(fixed_now() + Duration::minutes(5));
    let refused = change_email(&token, OTHER_EMAIL).await;
    assert_error(&refused, StatusCode::FORBIDDEN, "sign_in_again", "too late");
}

// AC: TM-08.9
#[tokio::test]
async fn tm_08_9_it_stands_for_no_password_the_account_has() {
    let (server, provider) = start("has-password").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let token = server.people.member_token.clone();
    let signed_in = sign_in_again(&server, &provider, &token).await;
    assert_eq!(signed_in.status, StatusCode::SEE_OTHER);
    let body = json!({ "email": OTHER_EMAIL });
    let refused = send(&server, Method::PATCH, ACCOUNT_PATH, body, &token).await;
    let unprocessable = StatusCode::UNPROCESSABLE_ENTITY;
    assert_error(&refused, unprocessable, "wrong_password", "without it");
}

// AC: TM-08.9
#[tokio::test]
async fn tm_08_9_only_the_same_identity_counts() {
    let (server, provider, token) = start_with_only_the_provider("same-identity").await;
    let browser = server
        .send_to_provider_from_session(SIGN_IN_AGAIN_PATH, json!({}), &token)
        .await;
    let mut claims = server.good_claims(&provider, &browser);
    claims["sub"] = json!("subject-of-somebody-else");
    provider.give_token(&provider.signing_key.token(&claims));
    let answer = server.come_back_with_session(&browser, &token, "").await;
    assert_error(&answer, StatusCode::FORBIDDEN, "sign_in_again", "another");
    assert_eq!(marked_session_count(&server).await, 0);
}

// AC: TM-08.9
#[tokio::test]
async fn tm_08_9_the_time_the_provider_names_has_to_be_from_the_last_five_minutes() {
    let (server, provider, token) = start_with_only_the_provider("auth-time").await;
    let now = fixed_now().unix_timestamp();
    for (seconds_ago, is_taken) in [
        (0, true),
        (299, true),
        (300, false),
        (-60, true),
        (-61, false),
    ] {
        server
            .people
            .database
            .execute("UPDATE sessions SET signed_in_again_at = NULL", &[])
            .await;
        let browser = server
            .send_to_provider_from_session(SIGN_IN_AGAIN_PATH, json!({}), &token)
            .await;
        let mut claims = server.good_claims(&provider, &browser);
        claims["auth_time"] = json!(now - seconds_ago);
        provider.give_token(&provider.signing_key.token(&claims));
        let answer = server.come_back_with_session(&browser, &token, "").await;
        let marked_count = marked_session_count(&server).await;
        if is_taken {
            assert_eq!(answer.status, StatusCode::SEE_OTHER, "{seconds_ago}");
        } else {
            assert_error(&answer, StatusCode::FORBIDDEN, "sign_in_again", "the time");
        }
        assert_eq!(marked_count, i64::from(is_taken), "{seconds_ago}");
    }

    // The five minutes run from the time the provider names, not from the way back.
    let browser = server
        .send_to_provider_from_session(SIGN_IN_AGAIN_PATH, json!({}), &token)
        .await;
    let mut claims = server.good_claims(&provider, &browser);
    claims["auth_time"] = json!(now - 240);
    provider.give_token(&provider.signing_key.token(&claims));
    server.come_back_with_session(&browser, &token, "").await;
    server.people.clock.set(fixed_now() + Duration::minutes(1));
    let body = json!({ "email": OTHER_EMAIL });
    let refused = send(&server, Method::PATCH, ACCOUNT_PATH, body, &token).await;
    assert_error(&refused, StatusCode::FORBIDDEN, "sign_in_again", "too late");
}

// AC: TM-08.6, TM-08.9
#[tokio::test]
async fn tm_08_9_with_a_first_password_the_account_can_be_disconnected() {
    let (server, provider, token) = start_with_only_the_provider("first-password").await;
    sign_in_again(&server, &provider, &token).await;
    let password = test_password("copper kettle ", 2);
    let body = json!({ "new_password": password });
    let stored = send(&server, Method::POST, PASSWORD_PATH, body, &token).await;
    assert_eq!(stored.status, StatusCode::NO_CONTENT);
    let without_it = send(&server, Method::POST, DISCONNECT_PATH, json!({}), &token).await;
    let unprocessable = StatusCode::UNPROCESSABLE_ENTITY;
    assert_error(&without_it, unprocessable, "wrong_password", "without it");
    let body = json!({ "current_password": password });
    let disconnected = send(&server, Method::POST, DISCONNECT_PATH, body, &token).await;
    assert_eq!(disconnected.status, StatusCode::NO_CONTENT);
}

// AC: TM-08.9
#[tokio::test]
async fn tm_08_9_signing_out_names_where_to_sign_out_of_the_provider() {
    let (mut server, provider) = start("sign-out").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let sign_out = async |server: &SingleSignOnServer, token: &str| {
        let answer = server
            .send(Method::POST, SIGN_OUT_PATH, None, Some(token))
            .await;
        let cookies = common::provider_sign_in::set_cookies(&answer);
        assert!(cookies.len() == 1 && cookies[0].starts_with("dbtablesketch_session=; "));
        assert!(!is_signed_in(server, token).await, "the session has ended");
        answer
    };

    let token = session_token(&server.sign_in_at_provider(&provider, "%2F").await);
    let answer = sign_out(&server, &token).await;
    assert_eq!(answer.status, StatusCode::OK);
    let address = format!("{}?client_id=diagrams", provider.address("/sign-out"));
    let expected = json!({
        "provider_sign_out": { "provider_name": "Example", "address": address }
    });
    assert_eq!(answer.json(), expected);

    let password_token = server.people.member_token.clone();
    let answer = sign_out(&server, &password_token).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT, "from a password");

    for case in ["no address", "no answer"] {
        let token = session_token(&server.sign_in_at_provider(&provider, "%2F").await);
        if case == "no address" {
            provider.change_discovery("end_session_endpoint", Value::Null);
        } else {
            let nothing = Some(OtherProviderAnswer::Nothing);
            provider.answer_otherwise(DISCOVERY_PATH, nothing);
        }
        // One that remembers nothing of the provider.
        server.openid_provider = Arc::new(HttpOpenIdProvider::default());
        let answer = sign_out(&server, &token).await;
        assert_eq!(answer.status, StatusCode::NO_CONTENT, "{case}");
    }
}

// AC: TM-08.2, TM-08.6, TM-08.9
#[tokio::test]
async fn tm_08_2_without_a_provider_there_is_nothing_to_connect_to() {
    let server = SingleSignOnServer::start("connecting-no-provider").await;
    let token = server.people.member_token.clone();
    for path in [CONNECT_PATH, DISCONNECT_PATH, SIGN_IN_AGAIN_PATH] {
        let answer = send(&server, Method::POST, path, password_body(), &token).await;
        assert_error(&answer, StatusCode::NOT_FOUND, "not_found", path);
    }
    assert_eq!(account(&server, &token).await["provider_connected"], false);
}

// AC: SV-03.1, TM-08.5
#[tokio::test]
async fn sv_03_1_before_setup_a_provider_of_the_environment_makes_nobody() {
    let mut server = SingleSignOnServer::start("connecting-before-setup").await;
    let provider = FakeOpenIdProvider::start().await;
    // Sent there while there is an admin, so that the way back is right but for the setup.
    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    server
        .save_accepted(json!({ "sso_creates_accounts": true }))
        .await;
    let browser = server.send_to_provider("%2F").await;
    let mut claims = server.good_claims(&provider, &browser);
    claims["email"] = json!("new@example.com");
    claims["email_verified"] = json!(true);
    provider.give_token(&provider.signing_key.token(&claims));
    server.given = GivenSingleSignOnSettings {
        creates_accounts: Some(true),
        ..GivenSingleSignOnSettings::default()
    };
    for sql in ["DELETE FROM diagrams", "DELETE FROM users"] {
        server.people.database.execute(sql, &[]).await;
    }

    let started = server.open(START_PATH, "", "").await;
    let body = json!({ "invitation_token": "00" }).to_string();
    let started_with_invitation = server
        .send(Method::POST, START_PATH, Some(&body), None)
        .await;
    let came_back = server.come_back(&browser).await;
    for (case, answer) in [
        ("start", started),
        ("start with an invitation", started_with_invitation),
        (CALLBACK_PATH, came_back),
    ] {
        assert_error(&answer, StatusCode::CONFLICT, "setup_required", case);
    }
    let sql = "SELECT COUNT(*) FROM users";
    assert_eq!(server.people.database.count(sql, &[]).await, 0);
}
