//! Suspending an account (SV-10.3) over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set): the sessions end at once, no way in is left, and
//! everything else of the person stays. No assertion message prints a password.

mod common;

use std::time::{Duration, Instant};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_EMAIL;
use serde_json::json;

use common::account_requests::AccountRequest;
use common::audit_log::{clear_audit_events, event_by, stored_events};
use common::sharing_server::{LIBRARY_ID, MEMBER_EMAIL, SharingServer, session_token};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::user_requests::{owner_user_id, send_suspension, session_status, sign_in};
use common::{test_password, valid_password};

/// How long a test waits for the background before it fails.
const PATIENCE: Duration = Duration::from_secs(30);

fn wrong_password() -> String {
    test_password("tin lantern ", 2)
}

/// Suspends the member, checked to answer 204.
async fn suspend_member(server: &SharingServer) {
    let answer = send_suspension(server, Method::PUT, MEMBER_USER_ID, &server.owner_token).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
}

async fn unsuspend_member(server: &SharingServer) {
    let answer = send_suspension(server, Method::DELETE, MEMBER_USER_ID, &server.owner_token).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
}

async fn member_session_count(server: &SharingServer) -> i64 {
    server
        .database
        .count(
            "SELECT COUNT(*) FROM sessions WHERE user_id = ?",
            &[MEMBER_USER_ID],
        )
        .await
}

/// Waits until every event of a failed sign-in is stored.
async fn settle(server: &SharingServer) {
    let started_at = Instant::now();
    while server.failed_sign_in_events.task_count() > 0 {
        assert!(started_at.elapsed() < PATIENCE, "an event is never stored");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

// AC: SV-10.3
#[tokio::test]
async fn sv_10_3_suspending_ends_every_session_and_signing_in_until_it_is_undone() {
    let server = SharingServer::start("suspend").await;
    let second_browser = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    let session_tokens = [server.member_token.clone(), session_token(&second_browser)];
    suspend_member(&server).await;
    for session_token in &session_tokens {
        assert_eq!(
            session_status(&server, session_token).await,
            StatusCode::UNAUTHORIZED
        );
    }
    assert_eq!(member_session_count(&server).await, 0);
    assert_eq!(
        session_status(&server, &server.owner_token).await,
        StatusCode::OK,
        "the admin's session"
    );

    let refused = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(refused.status, StatusCode::FORBIDDEN);
    assert_eq!(refused.error_code(), "account_suspended");
    assert!(refused.header("set-cookie").is_none(), "no cookie");
    assert_eq!(member_session_count(&server).await, 0);

    unsuspend_member(&server).await;
    assert_eq!(
        session_status(&server, &session_tokens[0]).await,
        StatusCode::UNAUTHORIZED,
        "an ended session stays ended"
    );
    let signed_in = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(signed_in.status, StatusCode::OK);
}

// AC: SV-10.3, SV-04.3
#[tokio::test]
async fn sv_10_3_a_wrong_password_never_tells_that_the_account_is_suspended() {
    let server = SharingServer::start("suspended-wrong").await;
    let unknown = sign_in(&server, "nobody@example.com", &wrong_password()).await;
    assert_eq!(unknown.status, StatusCode::UNAUTHORIZED);
    suspend_member(&server).await;
    let verify_count_before = server.password_hasher.verify_count();
    let wrong = sign_in(&server, MEMBER_EMAIL, &wrong_password()).await;
    assert_eq!(wrong.status, StatusCode::UNAUTHORIZED);
    assert!(wrong.body == unknown.body, "another body");
    assert_eq!(
        server.password_hasher.verify_count(),
        verify_count_before + 1,
        "the one check every sign-in takes"
    );

    // The limiter counts as for any account: the right password clears the count, wrong ones lock.
    let right = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(right.error_code(), "account_suspended");
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        let wrong = sign_in(&server, MEMBER_EMAIL, &wrong_password()).await;
        assert_eq!(wrong.error_code(), "invalid_credentials");
    }
    let locked = sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    assert_eq!(locked.error_code(), "too_many_sign_ins");
}

// AC: SV-10.3, SV-12.2
#[tokio::test]
async fn sv_10_3_the_log_says_that_the_right_password_was_refused() {
    let server = SharingServer::start("suspended-log").await;
    suspend_member(&server).await;
    clear_audit_events(&server.database).await;
    sign_in(&server, MEMBER_EMAIL, &valid_password()).await;
    settle(&server).await;
    let details = json!({ "way": "password", "failure": "account_suspended" });
    assert_eq!(
        stored_events(&server.database).await,
        [event_by(
            "operator",
            AuditKind::SignInFailed,
            "",
            MEMBER_USER_ID,
            details
        )]
    );
}

// AC: SV-10.3
#[tokio::test]
async fn sv_10_3_a_sign_in_at_the_same_moment_leaves_no_session() {
    let server = SharingServer::start("suspend-at-once").await;
    // While the member's row is held, both requests start before either can go on.
    let holding = server
        .database
        .execute_uncommitted(
            "UPDATE users SET name = name WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    let let_go_later = async {
        tokio::time::sleep(Duration::from_millis(300)).await;
        holding.commit().await;
    };
    let password = valid_password();
    let (signed_in, (), ()) = tokio::join!(
        sign_in(&server, MEMBER_EMAIL, &password),
        suspend_member(&server),
        let_go_later
    );
    // Either the session started first and was ended, or it never started.
    assert!([StatusCode::OK, StatusCode::FORBIDDEN].contains(&signed_in.status));
    assert_eq!(member_session_count(&server).await, 0);
}

// AC: SV-10.3
#[tokio::test]
async fn sv_10_3_a_reset_link_sets_no_password_of_a_suspended_account() {
    let request = AccountRequest::ResetPasswordByMail;
    let server = request.start("suspended-reset").await;
    suspend_member(&server).await;
    let contents_before = server.database.contents().await;
    let refused = request.send(&server).await;
    assert_eq!(refused.status, StatusCode::NOT_FOUND);
    assert_eq!(refused.error_code(), "reset_link_not_found");
    assert!(server.database.contents().await == contents_before);
}

// AC: SV-10.3
#[tokio::test]
async fn sv_10_3_teams_grants_and_diagrams_stay() {
    let team_server = TeamServer::start("suspended-rights").await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    team_server.move_library_into_team().await;
    team_server.grant_to_member(LIBRARY_ID, "edit").await;
    let without_accounts = || async {
        let mut contents = team_server.server.database.contents().await;
        for table_name in ["users", "sessions", "audit_events"] {
            assert!(contents.remove(table_name).is_some(), "{table_name}");
        }
        contents
    };
    let contents_before = without_accounts().await;
    suspend_member(&team_server.server).await;
    assert!(without_accounts().await == contents_before, "suspended");
    unsuspend_member(&team_server.server).await;
    assert!(without_accounts().await == contents_before, "unsuspended");
}

// AC: SV-10.3, SV-12.1
#[tokio::test]
async fn sv_10_3_doing_it_again_or_to_nobody_changes_nothing() {
    let server = SharingServer::start("suspend-again").await;
    let owner_user_id = owner_user_id(&server).await;
    let mut expected_events = Vec::new();
    for (method, kind) in [
        (Method::PUT, AuditKind::AccountSuspended),
        (Method::DELETE, AuditKind::AccountUnsuspended),
    ] {
        let first =
            send_suspension(&server, method.clone(), MEMBER_USER_ID, &server.owner_token).await;
        assert_eq!(first.status, StatusCode::NO_CONTENT);
        expected_events.push(event_by(
            &owner_user_id,
            kind,
            "",
            MEMBER_USER_ID,
            json!({}),
        ));
        let contents_before = server.database.contents().await;
        let again =
            send_suspension(&server, method.clone(), MEMBER_USER_ID, &server.owner_token).await;
        assert_eq!(again.status, StatusCode::NO_CONTENT);
        let unknown = send_suspension(&server, method, "nobody", &server.owner_token).await;
        assert_eq!(unknown.status, StatusCode::NOT_FOUND);
        assert_eq!(unknown.error_code(), "not_found");
        assert!(server.database.contents().await == contents_before);
    }
    assert_eq!(stored_events(&server.database).await, expected_events);
}
