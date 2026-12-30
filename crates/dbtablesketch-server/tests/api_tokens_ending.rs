//! What ends an API token, what lets it rest and what is noted of its use (AP-01.6, AP-01.8), at `/v1`
//! and at `/mcp` (MC-05.1), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set) with a fake clock. No assertion message prints a token.

mod common;

use std::sync::Arc;

use axum::extract::FromRef;
use axum::http::header::WWW_AUTHENTICATE;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::api::idempotency::IdempotencyService;
use dbtablesketch_server::features::api_tokens::daily_clean_up::run_daily_token_clean_ups;
use dbtablesketch_server::features::api_tokens::service::ApiTokenService;
use serde_json::{Value, json};
use time::{Duration, OffsetDateTime};

use common::clock_advancing_timer::ClockAdvancingTimer;
use common::fake_openid_provider::FakeOpenIdProvider;
use common::mcp_requests::{assert_mcp_answer, assert_without_session, tool_list_request};
use common::sharing_server::{Answer, MEMBER_EMAIL, SharingServer, answer_of};
use common::single_sign_on_server::SingleSignOnServer;
use common::team_server::{MEMBER_USER_ID, TEAM_NAME, TeamServer};
use common::user_requests::{delete_own_account, send_suspension};
use common::v1_requests::{
    assert_v1_answer, example_path, example_request, make_api_token, routes_with_token, v1_get,
    v1_request,
};
use common::{fixed_now, test_password, valid_password};

const LIST_PATH: &str = "/v1/diagrams";
const OWN_TOKENS_PATH: &str = "/api/account/tokens";

/// The longest time after a sign-in that a token works whose person has no other way to sign in.
const THIRTY_DAYS: Duration = Duration::days(30);

/// Checks that the token is answered as one nobody ever made.
async fn assert_unknown(server: &SharingServer, token: &str, case: &str) {
    let unknown_text = format!("dbts_pat_{}", "0a".repeat(32));
    let unknown = v1_get(server, LIST_PATH, Some(&unknown_text)).await;
    assert_eq!(unknown.error_code(), "invalid_token", "{case}");
    let ended = v1_get(server, LIST_PATH, Some(token)).await;
    assert!(ended == unknown, "{case}: answered as an unknown one");
    let ended = server.send_request(tool_list_request(Some(token))).await;
    assert_without_session(&ended, case);
    assert_eq!(ended.status, unknown.status, "{case}: /mcp");
    assert!(ended.body == unknown.body, "{case}: /mcp answers the same");
    let challenge = ended.header(WWW_AUTHENTICATE);
    assert_eq!(challenge, unknown.header(WWW_AUTHENTICATE), "{case}: /mcp");
}

async fn assert_works(server: &SharingServer, token: &str, case: &str) {
    let answer = v1_get(server, LIST_PATH, Some(token)).await;
    assert_eq!(answer.status, StatusCode::OK, "{case}");
    let answer = server.send_request(tool_list_request(Some(token))).await;
    assert_mcp_answer(&answer, case);
    assert_eq!(answer.status, StatusCode::OK, "{case}: /mcp");
}

// AC: AP-01.6, MC-05.1
#[tokio::test]
async fn ap_01_6_a_suspended_persons_token_is_unknown_from_the_next_request_on() {
    let server = SharingServer::start("ending-suspended").await;
    let made = make_api_token(&server, &server.member_token, None, "read").await;
    assert_works(&server, &made.token, "before").await;
    for (method, case) in [(Method::PUT, "suspended"), (Method::DELETE, "unsuspended")] {
        let changed = send_suspension(&server, method, MEMBER_USER_ID, &server.owner_token).await;
        assert_eq!(changed.status, StatusCode::NO_CONTENT, "{case}");
        assert_unknown(&server, &made.token, case).await;
    }
}

// AC: AP-01.6, MC-05.1
#[tokio::test]
async fn ap_01_6_a_deleted_persons_token_is_unknown_from_the_next_request_on() {
    let server = SharingServer::start("ending-deleted").await;
    let made = make_api_token(&server, &server.member_token, None, "read").await;
    assert_works(&server, &made.token, "before").await;
    let deleted = delete_own_account(&server, MEMBER_EMAIL, &server.member_token).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    assert_unknown(&server, &made.token, "deleted").await;
}

// AC: AP-01.6, MC-05.1
#[tokio::test]
async fn ap_01_6_a_teams_token_ends_with_the_membership_and_the_team_and_a_personal_one_stays() {
    let team_server = TeamServer::start("ending-team").await;
    let server = &team_server.server;
    let team_id = Some(team_server.team_id.as_str());
    let own = make_api_token(server, &server.member_token, None, "read").await;
    let member_path = team_server.team_path(&format!("/members/{MEMBER_USER_ID}"));
    let left_path = team_server.team_path("/members/me");
    let team_path = team_server.team_path("");
    let confirmation = json!({ "confirmation": TEAM_NAME }).to_string();
    for (case, session_token, path, body) in [
        ("left", &server.member_token, &left_path, None),
        ("removed", &server.owner_token, &member_path, None),
        (
            "the team deleted",
            &server.owner_token,
            &team_path,
            Some(confirmation.as_str()),
        ),
    ] {
        team_server.set_role(MEMBER_USER_ID, "member").await;
        let of_team = make_api_token(server, &server.member_token, team_id, "read").await;
        assert_works(server, &of_team.token, case).await;
        let ended = server
            .send(Method::DELETE, path, body, Some(session_token))
            .await;
        assert_eq!(ended.status, StatusCode::NO_CONTENT, "{case}");
        assert_unknown(server, &of_team.token, case).await;
        if body.is_none() {
            team_server.set_role(MEMBER_USER_ID, "member").await;
            assert_unknown(server, &of_team.token, "joined again").await;
        }
        assert_works(server, &own.token, case).await;
    }
}

// AC: AP-01.6, MC-05.1
#[tokio::test]
async fn ap_01_6_a_changed_password_ends_no_token() {
    let server = SharingServer::start("ending-password").await;
    let made = make_api_token(&server, &server.member_token, None, "read").await;
    let body = json!({
        "current_password": valid_password(),
        "new_password": test_password("another word ", 3),
    });
    let changed = server
        .send(
            Method::POST,
            "/api/account/password",
            Some(&body.to_string()),
            Some(&server.member_token),
        )
        .await;
    assert!(changed.status.is_success(), "{}", changed.status);
    assert_works(&server, &made.token, "the password changed").await;
}

fn assert_says_to_sign_in(answer: &Answer, case: &str) {
    assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
    let expected = json!({ "error": {
        "code": "sign_in_again",
        "message": "Sign in to this server in a browser, then this API token works again.",
    } });
    assert_eq!(answer.json(), expected, "{case}");
    assert_eq!(answer.header(WWW_AUTHENTICATE), None, "{case}");
}

/// A server with the provider, to which the member is connected, and a token of the member, whose last
/// sign-in was at [`fixed_now`].
struct ServerWithProvider {
    server: SingleSignOnServer,
    provider: FakeOpenIdProvider,
    member_api_token: String,
}

impl ServerWithProvider {
    async fn start(test_name: &str) -> Self {
        let name = format!("ending-{test_name}");
        let (server, provider) = SingleSignOnServer::start_with_provider(&name).await;
        server.connect(&provider.issuer, MEMBER_USER_ID).await;
        let session_token = &server.people.member_token;
        let made = make_api_token(&server.people, session_token, None, "read").await;
        Self {
            server,
            provider,
            member_api_token: made.token,
        }
    }

    /// Reads the list with the token so long after [`fixed_now`].
    async fn read_after(&self, passed: Duration, api_token: &str) -> Answer {
        self.server.people.clock.set(fixed_now() + passed);
        let request = v1_request(Method::GET, LIST_PATH, Some(api_token));
        let answer = answer_of(self.server.state(), request).await;
        self.server.people.settle_api_token_uses().await;
        assert_v1_answer(&answer, LIST_PATH);
        answer
    }

    /// Checks that the member's token rests so long after [`fixed_now`], and says only what to do, on
    /// every route.
    async fn assert_rests_after(&self, passed: Duration) {
        self.server.people.clock.set(fixed_now() + passed);
        for rule in routes_with_token() {
            let path = example_path(rule);
            let case = format!("{} {path} after {passed}", rule.method);
            let request = example_request(rule, Some(&self.member_api_token));
            let answer = answer_of(self.server.state(), request).await;
            assert_v1_answer(&answer, &case);
            assert_says_to_sign_in(&answer, &case);
        }
        let request = tool_list_request(Some(&self.member_api_token));
        let answer = answer_of(self.server.state(), request).await;
        let case = format!("/mcp after {passed}");
        assert_without_session(&answer, &case);
        assert_says_to_sign_in(&answer, &case);
    }

    async fn assert_works_after(&self, passed: Duration) {
        let answer = self.read_after(passed, &self.member_api_token).await;
        assert_eq!(answer.status, StatusCode::OK, "{passed}");
    }

    /// Turns password sign-in on or off, while the admin's session still works.
    async fn set_password_sign_in(&self, is_on: bool) {
        self.server.people.clock.set(fixed_now());
        let changes = json!({ "password_sign_in": is_on });
        self.server.save_accepted(changes).await;
    }

    /// The member signs in at the provider so long after [`fixed_now`].
    async fn sign_in_after(&self, passed: Duration) {
        self.server.people.clock.set(fixed_now() + passed);
        let signed_in = self.server.sign_in_at_provider(&self.provider, "%2F").await;
        assert_eq!(signed_in.status, StatusCode::SEE_OTHER);
    }
}

// AC: AP-01.6, MC-05.1
#[tokio::test]
async fn ap_01_6_a_token_of_an_account_without_a_password_rests_30_days_after_the_last_sign_in() {
    let people = ServerWithProvider::start("rests").await;
    people
        .server
        .people
        .database
        .execute(
            "UPDATE users SET password_hash = NULL WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let one_second = Duration::seconds(1);
    people.assert_works_after(THIRTY_DAYS).await;
    people.assert_rests_after(THIRTY_DAYS + one_second).await;

    // One sign-in wakes it, for as long again.
    let signed_in_after = Duration::days(40);
    people.sign_in_after(signed_in_after).await;
    people.assert_works_after(signed_in_after).await;
    people
        .assert_works_after(signed_in_after + THIRTY_DAYS)
        .await;
    people
        .assert_rests_after(signed_in_after + THIRTY_DAYS + one_second)
        .await;

    // Once it has expired it is as good as unknown, whether it rests or not.
    let expired = people
        .read_after(Duration::days(90), &people.member_api_token)
        .await;
    assert_eq!(expired.error_code(), "invalid_token");
}

// AC: AP-01.6, MC-05.1
#[tokio::test]
async fn ap_01_6_a_token_whose_person_never_signed_in_rests_without_a_password() {
    let people = ServerWithProvider::start("never").await;
    people
        .server
        .people
        .database
        .execute(
            "UPDATE users SET password_hash = NULL, last_sign_in_at = NULL WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    people.assert_rests_after(Duration::ZERO).await;
}

// AC: AP-01.6, MC-05.1, TM-08.8
#[tokio::test]
async fn ap_01_6_a_token_rests_while_password_sign_in_is_off_but_not_an_admins() {
    let people = ServerWithProvider::start("password-off").await;
    let sharing_server = &people.server.people;
    let owner_token = &sharing_server.owner_token;
    let of_admin = make_api_token(sharing_server, owner_token, None, "read").await;
    let later = THIRTY_DAYS + Duration::seconds(1);

    people.assert_works_after(later).await;
    people.set_password_sign_in(false).await;
    people.assert_works_after(THIRTY_DAYS).await;
    people.assert_rests_after(later).await;
    let admins = people.read_after(later, &of_admin.token).await;
    assert_eq!(admins.status, StatusCode::OK, "an admin's password works");

    people.set_password_sign_in(true).await;
    people.assert_works_after(later).await;
    people.set_password_sign_in(false).await;
    people.assert_rests_after(later).await;
    people.sign_in_after(later).await;
    people.assert_works_after(later).await;
}

/// The person's only token as their list shows it.
async fn listed_token(server: &SharingServer, session_token: &str) -> Value {
    let answer = server
        .send(Method::GET, OWN_TOKENS_PATH, None, Some(session_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    let listed = answer.json();
    let tokens = listed.as_array().expect("a list");
    assert_eq!(tokens.len(), 1);
    tokens[0].clone()
}

// AC: AP-01.8
#[tokio::test]
async fn ap_01_8_the_last_use_is_stored_at_most_every_5_minutes() {
    let server = SharingServer::start("ending-last-use").await;
    let made = make_api_token(&server, &server.member_token, None, "read").await;
    let last_use =
        async || listed_token(&server, &server.member_token).await["last_used_at"].clone();
    assert_eq!(last_use().await, Value::Null, "never used");

    let mut uses = Vec::new();
    for seconds in [0, 299, 300] {
        server.clock.set(fixed_now() + Duration::seconds(seconds));
        assert_works(&server, &made.token, "in use").await;
        uses.push(last_use().await);
    }
    assert!(uses[0].is_string(), "the first use is stored");
    assert_eq!(uses[1], uses[0], "a second before 5 minutes are over");
    assert_ne!(uses[2], uses[0], "after 5 minutes");
}

// AC: AP-01.8
#[tokio::test]
async fn ap_01_8_no_answer_waits_until_the_last_use_is_stored() {
    let server = SharingServer::start("ending-behind").await;
    let made = make_api_token(&server, &server.member_token, None, "read").await;
    let holding = server
        .database
        .execute_uncommitted(
            "UPDATE api_tokens SET name = name WHERE id = ?",
            &[&made.id],
        )
        .await;
    let request = v1_request(Method::GET, LIST_PATH, Some(&made.token));
    let answer = answer_of(server.state(), request).await;
    assert_eq!(answer.status, StatusCode::OK);
    assert_eq!(server.api_token_uses.task_count(), 1, "the use waits");
    holding.commit().await;
    server.settle_api_token_uses().await;
    let listed = listed_token(&server, &server.member_token).await;
    assert!(listed["last_used_at"].is_string(), "and is stored then");
}

/// Runs the clean-up from this moment on for so many days, once at the start of each.
async fn run_clean_ups(server: &SharingServer, from: OffsetDateTime, days: u32) {
    server.clock.set(from);
    let timer = Arc::new(ClockAdvancingTimer::new(server.clock.clone(), days * 24));
    let clean_ups = tokio::spawn(run_daily_token_clean_ups(
        ApiTokenService::from_ref(&server.state()),
        IdempotencyService::from_ref(&server.state()),
        timer.clone(),
    ));
    timer.finished.notified().await;
    clean_ups.abort();
}

// AC: AP-01.8
#[tokio::test]
async fn ap_01_8_an_expired_token_is_deleted_after_30_days_by_the_daily_clean_up() {
    let server = SharingServer::start("ending-clean-up").await;
    make_api_token(&server, &server.member_token, None, "read").await;
    let token_count = async || {
        server
            .database
            .count("SELECT COUNT(*) FROM api_tokens", &[])
            .await
    };
    let deleted_from = fixed_now() + Duration::days(90) + THIRTY_DAYS;
    let too_early = deleted_from - Duration::seconds(1);
    run_clean_ups(&server, too_early, 1).await;
    assert_eq!(token_count().await, 1, "not old enough");
    run_clean_ups(&server, too_early, 2).await;
    assert_eq!(token_count().await, 0, "a day later");
}
