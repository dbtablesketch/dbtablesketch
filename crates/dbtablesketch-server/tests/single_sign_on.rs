//! Signing in at the provider (TM-08.2 to TM-08.4, TM-08.7) over the real router and a real database,
//! with a provider that runs inside the test: the way through, the session it gives, and who gets none.

mod common;

use axum::body::Body;
use axum::http::header::{CACHE_CONTROL, HOST, LOCATION, REFERRER_POLICY};
use axum::http::{Method, Request, StatusCode};
use base64::Engine;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::client_address::UNKNOWN_CLIENT_ADDRESS;
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_ADDRESS;
use serde_json::json;
use sha2::{Digest, Sha256};
use time::Duration;

use common::audit_log::{event_by, stored_events};
use common::fake_openid_provider::{AUTHORIZE_PATH, FakeOpenIdProvider, query_of};
use common::fixed_now;
use common::provider_sign_in::{
    CALLBACK_PATH, PAGE_ACCEPT, PROVIDER_CODE, START_PATH, set_cookies, starts_session,
};
use common::sharing_server::{MEMBER_EMAIL, OWNER_EMAIL, answer_of, session_token};
use common::single_sign_on_server::{
    SingleSignOnServer, client_secret, working_single_sign_on_settings,
};
use common::team_server::MEMBER_USER_ID;

const SESSION_PATH: &str = "/api/auth/session";

// AC: TM-08.2, TM-08.3
#[tokio::test]
async fn tm_08_3_a_connected_person_signs_in_and_opens_the_page_they_asked_for() {
    let (server, provider) = SingleSignOnServer::start_with_provider("way-through").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;

    let browser = server.send_to_provider("%2Fd%2Fsome-id%3Fview%3Dall").await;
    let sent_with = query_of(&browser.provider_address);
    assert!(
        browser
            .provider_address
            .starts_with(&provider.address(AUTHORIZE_PATH))
    );
    for (name, value) in [
        ("response_type", "code"),
        ("client_id", "diagrams"),
        ("code_challenge_method", "S256"),
        (
            "redirect_uri",
            "https://diagrams.example.com/api/auth/oidc/callback",
        ),
    ] {
        assert_eq!(sent_with[name], value, "{name}");
    }
    assert!(sent_with["scope"].split(' ').any(|scope| scope == "openid"));

    server.give_good_token(&provider, &browser);
    let answer = server.come_back(&browser).await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
    assert_eq!(answer.header(LOCATION), Some("/d/some-id?view=all"));
    assert_eq!(answer.header(CACHE_CONTROL), Some("no-store"));
    assert_eq!(answer.header(REFERRER_POLICY), Some("no-referrer"));
    let token = session_token(&answer);
    let session = server
        .send(Method::GET, SESSION_PATH, None, Some(&token))
        .await;
    assert_eq!(session.status, StatusCode::OK);
    assert_eq!(session.json()["user"]["email"], MEMBER_EMAIL);

    let token_requests = provider.token_requests();
    assert_eq!(token_requests.len(), 1);
    let form = &token_requests[0].form;
    assert_eq!(form["grant_type"], "authorization_code");
    assert_eq!(form["code"], PROVIDER_CODE);
    assert_eq!(form["redirect_uri"], sent_with["redirect_uri"]);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(form["code_verifier"].as_bytes()));
    assert!(
        challenge == sent_with["code_challenge"],
        "the verifier belongs to the challenge"
    );
    assert!(!form.contains_key("client_secret"));
    let authorization = token_requests[0]
        .authorization
        .strip_prefix("Basic ")
        .and_then(|encoded| STANDARD.decode(encoded).ok())
        .expect("HTTP Basic");
    assert!(authorization.starts_with(b"diagrams:"));
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_the_client_secret_goes_into_the_body_for_a_provider_that_takes_it_only_there() {
    let server = SingleSignOnServer::start("secret-in-body").await;
    let provider = FakeOpenIdProvider::start().await;
    provider.change_discovery(
        "token_endpoint_auth_methods_supported",
        json!(["client_secret_post"]),
    );
    server
        .save_accepted(working_single_sign_on_settings(&provider.issuer))
        .await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let answer = server.sign_in_at_provider(&provider, "%2F").await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
    let token_request = provider.token_requests().remove(0);
    assert!(token_request.form["client_secret"] == client_secret());
    assert!(token_request.authorization.is_empty());
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_the_attempt_s_cookie_is_for_this_browser_and_ten_minutes() {
    let (server, provider) = SingleSignOnServer::start_with_provider("cookie").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    let started = server.open(START_PATH, "", PAGE_ACCEPT).await;
    let cookies = set_cookies(&started);
    assert_eq!(cookies.len(), 1);
    let (_, attributes) = cookies[0].split_once("; ").expect("attributes");
    assert_eq!(
        attributes,
        "HttpOnly; SameSite=Lax; Path=/; Max-Age=600; Secure"
    );
    let finished = server.sign_in_at_provider(&provider, "%2F").await;
    assert!(
        set_cookies(&finished).iter().any(|cookie| cookie
            .starts_with("dbtablesketch_provider_sign_in=; ")
            && cookie.contains("Max-Age=0")),
        "it goes when the sign-in is over"
    );
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_the_way_back_starts_with_the_public_url_whatever_host_was_asked() {
    let (server, _provider) = SingleSignOnServer::start_with_provider("host").await;
    let request = Request::get(START_PATH)
        .header(HOST, "elsewhere.example.com")
        .body(Body::empty())
        .expect("the request is valid");
    let answer = answer_of(server.state(), request).await;
    let address = answer.header(LOCATION).expect("a redirect");
    assert_eq!(
        query_of(address)["redirect_uri"],
        "https://diagrams.example.com/api/auth/oidc/callback"
    );
}

// AC: TM-08.2
#[tokio::test]
async fn tm_08_2_next_leads_to_no_other_site() {
    let (server, provider) = SingleSignOnServer::start_with_provider("next").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    for next in [
        "https%3A%2F%2Fexample.com",
        "%2F%2Fexample.com",
        "%2F.%2F%2Fexample.com",
    ] {
        let answer = server.sign_in_at_provider(&provider, next).await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER);
        assert_eq!(answer.header(LOCATION), Some("/"), "{next}");
    }
}

// AC: TM-08.2
#[tokio::test]
async fn tm_08_2_without_a_provider_both_addresses_answer_404() {
    let server = SingleSignOnServer::start("no-provider").await;
    for path in [START_PATH, CALLBACK_PATH] {
        for accept in ["", PAGE_ACCEPT] {
            let answer = server.open(path, "", accept).await;
            assert_eq!(answer.status, StatusCode::NOT_FOUND, "{path}");
            assert_eq!(answer.error_code(), "not_found");
        }
    }
}

// AC: TM-08.4
#[tokio::test]
async fn tm_08_4_an_identity_that_is_not_connected_gets_nothing_whatever_its_email() {
    let (server, provider) = SingleSignOnServer::start_with_provider("not-connected").await;
    let before = server.people.database.contents().await;
    let mut bodies = Vec::new();
    for (email, is_verified) in [
        (OWNER_EMAIL, true),
        (OWNER_EMAIL, false),
        (MEMBER_EMAIL, true),
        (MEMBER_EMAIL, false),
        ("nobody@example.com", true),
    ] {
        let browser = server.send_to_provider("%2F").await;
        let mut claims = server.good_claims(&provider, &browser);
        claims["email"] = json!(email);
        claims["email_verified"] = json!(is_verified);
        provider.give_token(&provider.signing_key.token(&claims));
        let answer = server.come_back(&browser).await;
        assert_eq!(answer.status, StatusCode::FORBIDDEN, "{email}");
        assert_eq!(answer.error_code(), "no_account");
        assert!(!starts_session(&answer));
        bodies.push(answer.body);
    }
    bodies.dedup();
    assert_eq!(bodies.len(), 1, "every answer is the same");
    let body: serde_json::Value = serde_json::from_slice(&bodies[0]).expect("JSON");
    assert_eq!(
        body["error"]["message"],
        "This sign-in has no account here. If you have one, sign in with your password and connect \
         Example in your account settings."
    );
    server.settle_events().await;
    assert!(
        server.people.database.contents().await == before,
        "nothing changed"
    );
}

// AC: TM-08.4
#[tokio::test]
async fn tm_08_4_the_same_subject_of_another_issuer_is_somebody_else() {
    let (server, provider) = SingleSignOnServer::start_with_provider("other-issuer").await;
    server
        .connect("https://id.example.com", MEMBER_USER_ID)
        .await;
    let answer = server.sign_in_at_provider(&provider, "%2F").await;
    assert_eq!(answer.error_code(), "no_account");
}

// AC: TM-08.7
#[tokio::test]
async fn tm_08_7_a_session_from_the_provider_ends_after_its_hours_however_much_it_is_used() {
    for (setting, hours) in [(None, 24), (Some(1), 1), (Some(720), 720)] {
        let (server, provider) =
            SingleSignOnServer::start_with_provider(&format!("hours-{hours}")).await;
        server.connect(&provider.issuer, MEMBER_USER_ID).await;
        if let Some(session_hours) = setting {
            server
                .save_accepted(json!({ "sso_session_hours": session_hours }))
                .await;
        }
        let answer = server.sign_in_at_provider(&provider, "%2F").await;
        let max_age = format!("Max-Age={}; ", hours * 3600);
        assert!(set_cookies(&answer)[0].contains(&max_age), "{hours}");
        let token = session_token(&answer);
        let signed_in_at = fixed_now();
        let lifetime = Duration::hours(hours);
        // Used all along, more than a day apart for the longest.
        for used_after in [lifetime / 4, lifetime / 2, lifetime - Duration::SECOND] {
            server.people.clock.set(signed_in_at + used_after);
            let used = server
                .send(Method::GET, SESSION_PATH, None, Some(&token))
                .await;
            assert_eq!(used.status, StatusCode::OK, "{hours}: {used_after}");
            assert!(!starts_session(&used), "it is not renewed");
        }
        server.people.clock.set(signed_in_at + lifetime);
        let ended = server
            .send(Method::GET, SESSION_PATH, None, Some(&token))
            .await;
        assert_eq!(ended.status, StatusCode::UNAUTHORIZED, "{hours}");
        assert_eq!(ended.error_code(), "unauthenticated");
    }
}

// AC: TM-08.7, SV-12.2
#[tokio::test]
async fn tm_08_7_a_suspended_account_gets_no_session_and_the_log_says_so() {
    let (server, provider) = SingleSignOnServer::start_with_provider("suspended").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    server
        .people
        .database
        .execute(
            "UPDATE users SET suspended_at = '2026-12-13T09:00:00Z' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let session_count = server.session_count().await;
    let answer = server.sign_in_at_provider(&provider, "%2F").await;
    assert_eq!(answer.status, StatusCode::FORBIDDEN);
    assert_eq!(answer.error_code(), "account_suspended");
    assert!(!starts_session(&answer));
    assert_eq!(server.session_count().await, session_count);
    server.settle_events().await;
    let details = json!({ "way": "provider", "failure": "account_suspended" });
    let event = event_by(
        "operator",
        AuditKind::SignInFailed,
        "",
        MEMBER_USER_ID,
        details,
    );
    assert_eq!(stored_events(&server.people.database).await, [event]);
}

// AC: SV-12.2
#[tokio::test]
async fn sv_12_2_a_sign_in_at_the_provider_is_logged_with_its_way_and_address() {
    let (server, provider) = SingleSignOnServer::start_with_provider("event").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    server.sign_in_at_provider(&provider, "%2F").await;
    let details = json!({ "way": "provider" });
    let event = event_by(
        MEMBER_USER_ID,
        AuditKind::SignedIn,
        "",
        MEMBER_USER_ID,
        details,
    );
    assert_eq!(stored_events(&server.people.database).await, [event]);
    let sessions = server
        .people
        .database
        .text_rows(
            "SELECT user_id FROM sessions WHERE signed_in_with = 'provider'",
            &[],
        )
        .await;
    assert_eq!(sessions, [[MEMBER_USER_ID]]);
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_browser_is_led_to_the_sign_in_page_with_the_code_of_the_refusal() {
    let (server, provider) = SingleSignOnServer::start_with_provider("browser").await;
    let browser = server.send_to_provider("%2Fd%2Fsome-id").await;
    server.give_good_token(&provider, &browser);
    let refused = server
        .open(&browser.way_back(), &browser.cookie(), PAGE_ACCEPT)
        .await;
    assert_eq!(refused.status, StatusCode::SEE_OTHER);
    assert_eq!(
        refused.header(LOCATION),
        Some("/login?error=no_account&next=%2Fd%2Fsome-id")
    );
    assert_eq!(refused.header(REFERRER_POLICY), Some("no-referrer"));

    let used = server
        .open(&browser.way_back(), &browser.cookie(), PAGE_ACCEPT)
        .await;
    assert_eq!(used.header(LOCATION), Some("/login?error=sign_in_failed"));
}

// AC: TM-08.3, SV-04.11
#[tokio::test]
async fn tm_08_3_an_address_with_too_many_failed_sign_ins_waits_here_too() {
    let (server, provider) = SingleSignOnServer::start_with_provider("limit").await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    // What fails here counts for nothing, or one wrong setting would lock an office out.
    for _ in 0..=FAILED_SIGN_INS_PER_ADDRESS {
        let refused = server.open(CALLBACK_PATH, "", "").await;
        assert_eq!(refused.status, StatusCode::UNAUTHORIZED);
    }
    let browser = server.send_to_provider("%2F").await;
    server.give_good_token(&provider, &browser);
    for number in 0..FAILED_SIGN_INS_PER_ADDRESS {
        server.people.sign_in_limiter.record_failure(
            UNKNOWN_CLIENT_ADDRESS,
            &format!("person-{number}@example.com"),
            fixed_now(),
        );
    }
    let way_back = browser.way_back();
    for path in [START_PATH, way_back.as_str()] {
        let answer = server.open(path, &browser.cookie(), "").await;
        assert_eq!(answer.status, StatusCode::TOO_MANY_REQUESTS);
        assert_eq!(answer.error_code(), "too_many_sign_ins");
        assert!(!starts_session(&answer));
    }
    assert_eq!(server.attempt_count().await, 1, "the attempt is not used");
    assert!(provider.token_requests().is_empty());
}
