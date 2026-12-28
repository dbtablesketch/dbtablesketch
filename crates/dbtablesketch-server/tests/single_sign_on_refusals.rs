//! What a sign-in at the provider is refused for (TM-08.3): each check of the way back and of the ID
//! token in a case in which everything else is right, so that no other check can be what refused it.

mod common;

use axum::http::StatusCode;
use dbtablesketch_server::features::single_sign_on::sign_in_attempt::{
    ATTEMPT_LIFETIME, MAX_ATTEMPTS, MAX_ATTEMPTS_OF_ADDRESS, SignInAtProvider,
};
use serde_json::{Value, json};
use time::Duration;

use common::fake_openid_provider::{
    DISCOVERY_PATH, FakeOpenIdProvider, OtherProviderAnswer, SigningKey, TOKEN_PATH,
    token_signed_with_secret, unsigned_token,
};
use common::fixed_now;
use common::provider_sign_in::{CALLBACK_PATH, PROVIDER_CODE, START_PATH, starts_session};
use common::sharing_server::Answer;
use common::single_sign_on_server::{
    SingleSignOnServer, client_secret, working_single_sign_on_settings,
};
use common::team_server::MEMBER_USER_ID;

/// A server with the provider set and the member connected.
async fn start(test_name: &str) -> (SingleSignOnServer, FakeOpenIdProvider) {
    let (server, provider) =
        SingleSignOnServer::start_with_provider(&format!("refusals-{test_name}")).await;
    server.connect(&provider.issuer, MEMBER_USER_ID).await;
    (server, provider)
}

/// Checks that the answer gives no session and tells nothing but the one code, and that no session and
/// no user was made: the two people of the server have one session each.
async fn assert_refused(server: &SingleSignOnServer, answer: &Answer, case: &str) {
    assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
    assert_eq!(answer.error_code(), "sign_in_failed", "{case}");
    assert!(!starts_session(answer), "{case}");
    assert_eq!(server.session_count().await, 2, "{case}");
    let user_count = server
        .people
        .database
        .count("SELECT COUNT(*) FROM users", &[])
        .await;
    assert_eq!(user_count, 2, "{case}");
}

/// A sign-in with these claims, signed as a good token is.
async fn sign_in_with_claims(
    server: &SingleSignOnServer,
    provider: &FakeOpenIdProvider,
    changes: &Value,
) -> Answer {
    let browser = server.send_to_provider("%2F").await;
    let mut claims = server.good_claims(provider, &browser);
    for (name, value) in changes.as_object().expect("the changes are an object") {
        let claims = claims.as_object_mut().expect("the claims are an object");
        if value.is_null() {
            claims.remove(name);
        } else {
            claims.insert(name.clone(), value.clone());
        }
    }
    provider.give_token(&provider.signing_key.token(&claims));
    server.come_back(&browser).await
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_wrong_or_missing_state_is_refused() {
    let (server, provider) = start("state").await;
    let browser = server.send_to_provider("%2F").await;
    server.give_good_token(&provider, &browser);
    let state = &browser.state;
    for (case, way_back) in [
        ("missing", format!("{CALLBACK_PATH}?code={PROVIDER_CODE}")),
        (
            "empty",
            format!("{CALLBACK_PATH}?code={PROVIDER_CODE}&state="),
        ),
        (
            "wrong",
            format!(
                "{CALLBACK_PATH}?code={PROVIDER_CODE}&state={}",
                "0".repeat(64)
            ),
        ),
        (
            "twice",
            format!("{CALLBACK_PATH}?code={PROVIDER_CODE}&state={state}&state={state}"),
        ),
    ] {
        let answer = server.open(&way_back, &browser.cookie(), "").await;
        assert_refused(&server, &answer, case).await;
    }
    assert!(provider.token_requests().is_empty(), "no code was used");
    let good = server.come_back(&browser).await;
    assert_eq!(good.status, StatusCode::SEE_OTHER, "the right one works");
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_used_state_is_refused() {
    let (server, provider) = start("used").await;
    let browser = server.send_to_provider("%2F").await;
    server.give_good_token(&provider, &browser);
    let good = server.come_back(&browser).await;
    assert_eq!(good.status, StatusCode::SEE_OTHER);
    let again = server.come_back(&browser).await;
    assert_eq!(again.status, StatusCode::UNAUTHORIZED);
    assert_eq!(again.error_code(), "sign_in_failed");
    assert!(!starts_session(&again));
    assert_eq!(server.session_count().await, 3);
    assert_eq!(provider.token_requests().len(), 1);
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_two_answers_with_one_state_at_the_same_moment_give_one_session() {
    let (server, provider) = start("same-moment").await;
    let browser = server.send_to_provider("%2F").await;
    server.give_good_token(&provider, &browser);
    let (one, other) = tokio::join!(server.come_back(&browser), server.come_back(&browser));
    let mut statuses = [one.status, other.status];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::SEE_OTHER, StatusCode::UNAUTHORIZED]);
    assert_eq!(server.session_count().await, 3);
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_state_is_refused_ten_minutes_after_it_was_made() {
    let (server, provider) = start("expired").await;
    let too_late = server.send_to_provider("%2F").await;
    server.give_good_token(&provider, &too_late);
    server.people.clock.set(fixed_now() + ATTEMPT_LIFETIME);
    let answer = server.come_back(&too_late).await;
    assert_refused(&server, &answer, "too late").await;

    let in_time = server.send_to_provider("%2F").await;
    server.give_good_token(&provider, &in_time);
    let almost_over = ATTEMPT_LIFETIME * 2 - Duration::SECOND;
    server.people.clock.set(fixed_now() + almost_over);
    let answer = server.come_back(&in_time).await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_state_of_another_browser_is_refused_and_gone() {
    let (server, provider) = start("other-browser").await;
    let other_browser = server.send_to_provider("%2F").await;
    for (case, cookie) in [
        ("without a cookie", String::new()),
        ("with the cookie of another", other_browser.cookie()),
        (
            "with an empty cookie",
            "dbtablesketch_provider_sign_in=".to_owned(),
        ),
    ] {
        let browser = server.send_to_provider("%2F").await;
        server.give_good_token(&provider, &browser);
        let answer = server.open(&browser.way_back(), &cookie, "").await;
        assert_refused(&server, &answer, case).await;
        let own = server.come_back(&browser).await;
        assert_refused(&server, &own, "whoever saw a state uses it up").await;
    }
    assert!(provider.token_requests().is_empty());
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_token_with_one_wrong_claim_is_refused() {
    let (server, provider) = start("claims").await;
    let now = fixed_now().unix_timestamp();
    for (case, changes) in [
        ("another issuer", json!({ "iss": "https://id.example.com" })),
        ("no issuer", json!({ "iss": null })),
        ("another audience", json!({ "aud": "another-client" })),
        ("no audience", json!({ "aud": null })),
        ("an empty audience", json!({ "aud": [] })),
        (
            "a second audience and nobody it was made for",
            json!({ "aud": ["diagrams", "another-client"] }),
        ),
        (
            "a second audience it was made for",
            json!({ "aud": ["diagrams", "another-client"], "azp": "another-client" }),
        ),
        (
            "made for another client",
            json!({ "azp": "another-client" }),
        ),
        ("another nonce", json!({ "nonce": "0".repeat(64) })),
        ("no nonce", json!({ "nonce": null })),
        ("expired this moment", json!({ "exp": now })),
        ("expired an hour ago", json!({ "exp": now - 3600 })),
        ("no expiry", json!({ "exp": null })),
        ("no subject", json!({ "sub": null })),
        ("an empty subject", json!({ "sub": "" })),
        ("a subject too long", json!({ "sub": "a".repeat(256) })),
    ] {
        let answer = sign_in_with_claims(&server, &provider, &changes).await;
        assert_refused(&server, &answer, case).await;
    }
    for (case, changes) in [
        ("as it should be", json!({})),
        ("a second left", json!({ "exp": now + 1 })),
        (
            "a second audience and made for this server",
            json!({ "aud": ["diagrams", "another-client"], "azp": "diagrams" }),
        ),
    ] {
        let answer = sign_in_with_claims(&server, &provider, &changes).await;
        assert_eq!(answer.status, StatusCode::SEE_OTHER, "{case}");
    }
}

/// How a test signs the claims of a token that are all right.
type TokenSigner = fn(&FakeOpenIdProvider, &Value) -> String;

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_token_that_the_provider_s_key_did_not_sign_is_refused() {
    let (server, provider) = start("signature").await;
    // A provider that says it offers them changes nothing.
    provider.change_discovery(
        "id_token_signing_alg_values_supported",
        json!(["none", "HS256", "ES256"]),
    );
    let settings = working_single_sign_on_settings(&provider.issuer);
    server.save_accepted(settings).await;
    let cases: [(&str, TokenSigner); 6] = [
        (
            "another key under the name of the listed one",
            |_, claims| SigningKey::new("first-key").token(claims),
        ),
        ("a key that is not listed", |_, claims| {
            SigningKey::new("unknown-key").token(claims)
        }),
        ("the algorithm none", |_, claims| unsigned_token(claims)),
        ("HS256 with the client secret", |_, claims| {
            token_signed_with_secret(claims, &client_secret())
        }),
        ("the signature of other claims", |provider, claims| {
            let mut other_claims = claims.clone();
            other_claims["sub"] = json!("somebody-else");
            let other_token = provider.signing_key.token(&other_claims);
            let token = provider.signing_key.token(claims);
            let (signed_part, _) = token.rsplit_once('.').expect("three parts");
            let (_, other_signature) = other_token.rsplit_once('.').expect("three parts");
            format!("{signed_part}.{other_signature}")
        }),
        ("no signature", |provider, claims| {
            let token = provider.signing_key.token(claims);
            let (signed_part, _) = token.rsplit_once('.').expect("three parts");
            format!("{signed_part}.")
        }),
    ];
    for (case, sign) in cases {
        let browser = server.send_to_provider("%2F").await;
        let claims = server.good_claims(&provider, &browser);
        provider.give_token(&sign(&provider, &claims));
        let answer = server.come_back(&browser).await;
        assert_refused(&server, &answer, case).await;
    }
    let good = server.sign_in_at_provider(&provider, "%2F").await;
    assert_eq!(good.status, StatusCode::SEE_OTHER);
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_new_key_of_the_provider_is_found() {
    let (server, provider) = start("new-key").await;
    let new_key = SigningKey::new("second-key");
    provider.list_keys(&[&new_key]);
    // More than the pause for unknown keys after the settings were saved.
    server.people.clock.set(fixed_now() + Duration::minutes(2));
    let browser = server.send_to_provider("%2F").await;
    provider.give_token(&new_key.token(&server.good_claims(&provider, &browser)));
    let answer = server.come_back(&browser).await;
    assert_eq!(answer.status, StatusCode::SEE_OTHER);
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_provider_that_gives_no_token_signs_nobody_in() {
    let (server, provider) = start("no-token").await;
    let elsewhere = FakeOpenIdProvider::start().await;
    let refusal_text = json!({ "error": "invalid_grant" }).to_string();
    for (case, other_answer) in [
        (
            "an error",
            OtherProviderAnswer::Status(StatusCode::BAD_REQUEST),
        ),
        (
            "a redirect",
            OtherProviderAnswer::Redirect(elsewhere.address(TOKEN_PATH)),
        ),
        ("a refusal", OtherProviderAnswer::Text(refusal_text)),
        ("no JSON", OtherProviderAnswer::Text("<html>".to_owned())),
        (
            "no ID token",
            OtherProviderAnswer::Text(
                json!({ "access_token": "access", "token_type": "Bearer" }).to_string(),
            ),
        ),
    ] {
        let browser = server.send_to_provider("%2F").await;
        server.give_good_token(&provider, &browser);
        provider.answer_otherwise(TOKEN_PATH, Some(other_answer));
        let answer = server.come_back(&browser).await;
        assert_refused(&server, &answer, case).await;
    }
    assert!(elsewhere.requested_paths().is_empty());

    // The person turned back at the provider.
    provider.answer_otherwise(TOKEN_PATH, None);
    let browser = server.send_to_provider("%2F").await;
    server.give_good_token(&provider, &browser);
    let turned_back = format!(
        "{CALLBACK_PATH}?error=access_denied&state={}",
        browser.state
    );
    let answer = server.open(&turned_back, &browser.cookie(), "").await;
    assert_refused(&server, &answer, "turned back").await;
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_an_answer_of_another_provider_is_refused() {
    let (server, provider) = start("other-provider").await;
    for (case, issuer, is_good) in [
        ("named", "https%3A%2F%2Fid.example.com".to_owned(), false),
        ("its own", provider.issuer.replace(':', "%3A"), true),
    ] {
        let browser = server.send_to_provider("%2F").await;
        server.give_good_token(&provider, &browser);
        let way_back = format!("{}&iss={issuer}", browser.way_back());
        let answer = server.open(&way_back, &browser.cookie(), "").await;
        if is_good {
            assert_eq!(answer.status, StatusCode::SEE_OTHER, "{case}");
        } else {
            assert_refused(&server, &answer, case).await;
        }
    }

    // The admin sets another provider while somebody is at the first one.
    let browser = server.send_to_provider("%2F").await;
    let new_provider = FakeOpenIdProvider::start().await;
    server
        .save_accepted(working_single_sign_on_settings(&new_provider.issuer))
        .await;
    server.connect(&new_provider.issuer, MEMBER_USER_ID).await;
    server.give_good_token(&new_provider, &browser);
    let answer = server.come_back(&browser).await;
    assert_eq!(answer.error_code(), "sign_in_failed");
    assert!(new_provider.token_requests().is_empty());
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_a_provider_that_is_down_starts_no_attempt() {
    let (mut server, provider) = start("down").await;
    // As after a start of the server: nothing is remembered.
    server.openid_provider = Default::default();
    let status = OtherProviderAnswer::Status(StatusCode::SERVICE_UNAVAILABLE);
    provider.answer_otherwise(DISCOVERY_PATH, Some(status));
    let answer = server.open(START_PATH, "", "").await;
    assert_refused(&server, &answer, "down").await;
    assert_eq!(server.attempt_count().await, 0);
}

fn attempt(number: i64, client_address: &str) -> SignInAtProvider {
    SignInAtProvider {
        state_hash: format!("state-{client_address}-{number}"),
        browser_token_hash: "browser".to_owned(),
        issuer: "https://id.example.com".to_owned(),
        nonce: "nonce".to_owned(),
        pkce_verifier: "verifier".to_owned(),
        next: "/".to_owned(),
        client_address: client_address.to_owned(),
        expires_at: fixed_now() + Duration::seconds(number),
    }
}

// AC: TM-08.3
#[tokio::test]
async fn tm_08_3_old_attempts_go_and_one_address_pushes_out_only_its_own() {
    let (server, _provider) = start("bounds").await;
    let attempts = server.state().single_sign_on;
    let store = async |new_attempt: SignInAtProvider, now| {
        attempts
            .store_attempt(new_attempt, now)
            .await
            .expect("the attempt is stored");
    };
    store(attempt(1, "192.0.2.1"), fixed_now()).await;
    for number in 1..=MAX_ATTEMPTS_OF_ADDRESS + 1 {
        store(attempt(number, "192.0.2.2"), fixed_now()).await;
    }
    assert_eq!(server.attempt_count().await, MAX_ATTEMPTS_OF_ADDRESS + 1);
    let take = async |state_hash: &str| {
        attempts
            .take_attempt(state_hash)
            .await
            .expect("the database answers")
            .is_some()
    };
    assert!(!take("state-192.0.2.2-1").await, "the oldest went");
    assert!(take("state-192.0.2.2-2").await);
    assert!(take("state-192.0.2.1-1").await, "nobody else's did");

    let all_expired = fixed_now() + Duration::seconds(MAX_ATTEMPTS_OF_ADDRESS + 1);
    let newest = attempt(MAX_ATTEMPTS_OF_ADDRESS + 2, "192.0.2.3");
    store(newest, all_expired).await;
    assert_eq!(server.attempt_count().await, 1);

    // As many as there may be in all, each from an address of its own.
    server
        .people
        .database
        .execute(
            "WITH RECURSIVE numbers(number) AS (SELECT 1 UNION ALL SELECT number + 1 FROM numbers \
             WHERE number < CAST(? AS INTEGER)) \
             INSERT INTO sign_in_attempts (state_hash, browser_token_hash, issuer, nonce, \
             pkce_verifier, next, client_address, expires_at) \
             SELECT 'many-' || CAST(number AS TEXT), 'browser', 'https://id.example.com', 'nonce', \
             'verifier', '/', 'address-' || CAST(number AS TEXT), '2027-01-01T00:00:00Z' FROM numbers",
            &[&MAX_ATTEMPTS.to_string()],
        )
        .await;
    let mut latest = attempt(1, "192.0.2.4");
    latest.expires_at = fixed_now() + Duration::days(30);
    store(latest, fixed_now()).await;
    assert_eq!(server.attempt_count().await, MAX_ATTEMPTS);
    assert!(take("state-192.0.2.4-1").await);
}
