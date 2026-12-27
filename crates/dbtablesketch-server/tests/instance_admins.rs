//! Making admins and the rule of the last one (SV-10.4, AC-02.5) over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), also when two admins
//! act at the same moment.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};

use common::audit_log::{clear_audit_events, stored_events};
use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_EMAIL, SharingServer};
use common::team_server::MEMBER_USER_ID;
use common::user_requests::{
    USERS_PATH, delete_own_account, make_member_an_admin, owner_user_id, send_role, send_suspension,
};

async fn working_admin_count(server: &SharingServer) -> i64 {
    server
        .database
        .count(
            "SELECT COUNT(*) FROM users WHERE role = 'admin' AND suspended_at IS NULL",
            &[],
        )
        .await
}

/// What an admin does to an account that takes an admin away.
#[derive(Clone, Copy, Debug)]
enum TakingAway {
    Demote,
    Suspend,
}

impl TakingAway {
    async fn send(self, server: &SharingServer, user_id: &str, session_token: &str) -> Answer {
        match self {
            Self::Demote => send_role(server, user_id, "member", session_token).await,
            Self::Suspend => send_suspension(server, Method::PUT, user_id, session_token).await,
        }
    }
}

/// Runs two requests that both start before either can go on, since the accounts are held meanwhile.
async fn at_once(
    server: &SharingServer,
    first: impl Future<Output = Answer>,
    second: impl Future<Output = Answer>,
) -> [Answer; 2] {
    let holding = server
        .database
        .execute_uncommitted("UPDATE users SET name = name", &[])
        .await;
    let let_go_later = async {
        tokio::time::sleep(Duration::from_millis(300)).await;
        holding.commit().await;
    };
    let (first, second, ()) = tokio::join!(first, second, let_go_later);
    [first, second]
}

/// Checks that one of the two was done and the other refused with this answer, and that one admin is
/// left.
async fn assert_one_was_done(
    server: &SharingServer,
    answers: [Answer; 2],
    refusal: (StatusCode, &str),
    case: &str,
) {
    let (done, refused): (Vec<_>, Vec<_>) = answers
        .iter()
        .partition(|answer| answer.status == StatusCode::NO_CONTENT);
    assert_eq!((done.len(), refused.len()), (1, 1), "{case}");
    assert_eq!(refused[0].status, refusal.0, "{case}");
    assert_eq!(refused[0].error_code(), refusal.1, "{case}");
    assert_eq!(working_admin_count(server).await, 1, "{case}");
}

// AC: SV-10.4
#[tokio::test]
async fn sv_10_4_an_admin_makes_another_one_and_takes_it_back() {
    let server = SharingServer::start("admins-change").await;
    make_member_an_admin(&server).await;
    let listed = server
        .send(Method::GET, USERS_PATH, None, Some(&server.member_token))
        .await;
    assert_eq!(listed.status, StatusCode::OK, "the session has the role");
    let demoted = send_role(&server, MEMBER_USER_ID, "member", &server.owner_token).await;
    assert_eq!(demoted.status, StatusCode::NO_CONTENT);
    let refused = server
        .send(Method::GET, USERS_PATH, None, Some(&server.member_token))
        .await;
    assert_eq!(refused.status, StatusCode::FORBIDDEN);

    let contents_before = server.database.contents().await;
    for (user_id, role, status, code) in [
        (
            MEMBER_USER_ID,
            "owner",
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_role",
        ),
        ("nobody", "admin", StatusCode::NOT_FOUND, "not_found"),
    ] {
        let answer = send_role(&server, user_id, role, &server.owner_token).await;
        assert_eq!(answer.status, status, "{user_id} {role}");
        assert_eq!(answer.error_code(), code, "{user_id} {role}");
    }
    assert!(server.database.contents().await == contents_before);
}

// AC: SV-10.4
#[tokio::test]
async fn sv_10_4_the_last_admin_who_is_not_suspended_stays() {
    let server = SharingServer::start("last-admin").await;
    let owner_user_id = owner_user_id(&server).await;
    make_member_an_admin(&server).await;
    let suspended = TakingAway::Suspend
        .send(&server, MEMBER_USER_ID, &server.owner_token)
        .await;
    assert_eq!(suspended.status, StatusCode::NO_CONTENT);
    clear_audit_events(&server.database).await;

    // A suspended admin is no second one.
    for action in [TakingAway::Demote, TakingAway::Suspend] {
        let answer = action
            .send(&server, &owner_user_id, &server.owner_token)
            .await;
        assert_eq!(answer.status, StatusCode::CONFLICT, "{action:?}");
        assert_eq!(answer.error_code(), "last_admin", "{action:?}");
    }
    let deleted = delete_own_account(&server, OWNER_EMAIL, &server.owner_token).await;
    assert_eq!(deleted.error_code(), "last_admin");
    assert_eq!(working_admin_count(&server).await, 1);
    assert_eq!(stored_events(&server.database).await, []);

    let unsuspended =
        send_suspension(&server, Method::DELETE, MEMBER_USER_ID, &server.owner_token).await;
    assert_eq!(unsuspended.status, StatusCode::NO_CONTENT);
    let demoted = TakingAway::Demote
        .send(&server, &owner_user_id, &server.owner_token)
        .await;
    assert_eq!(demoted.status, StatusCode::NO_CONTENT, "with a second one");
}

// AC: SV-10.4
#[tokio::test]
async fn sv_10_4_of_two_admins_who_take_each_other_away_at_once_one_stays() {
    for (action, refusal) in [
        // Whoever comes second is no admin any more, or suspended.
        (TakingAway::Demote, (StatusCode::FORBIDDEN, "forbidden")),
        (
            TakingAway::Suspend,
            (StatusCode::UNAUTHORIZED, "unauthenticated"),
        ),
    ] {
        let server = SharingServer::start("admins-each-other").await;
        let owner_user_id = owner_user_id(&server).await;
        make_member_an_admin(&server).await;
        let answers = at_once(
            &server,
            action.send(&server, MEMBER_USER_ID, &server.owner_token),
            action.send(&server, &owner_user_id, &server.member_token),
        )
        .await;
        assert_one_was_done(&server, answers, refusal, &format!("{action:?}")).await;
    }
}

// AC: SV-10.4, AC-02.5
#[tokio::test]
async fn sv_10_4_of_two_admins_who_give_it_up_at_once_one_stays() {
    let last_admin = (StatusCode::CONFLICT, "last_admin");
    for action in [TakingAway::Demote, TakingAway::Suspend] {
        let server = SharingServer::start("admins-themselves").await;
        let owner_user_id = owner_user_id(&server).await;
        make_member_an_admin(&server).await;
        let answers = at_once(
            &server,
            action.send(&server, &owner_user_id, &server.owner_token),
            action.send(&server, MEMBER_USER_ID, &server.member_token),
        )
        .await;
        assert_one_was_done(&server, answers, last_admin, &format!("{action:?}")).await;
    }
    let server = SharingServer::start("admins-delete").await;
    make_member_an_admin(&server).await;
    let answers = at_once(
        &server,
        delete_own_account(&server, OWNER_EMAIL, &server.owner_token),
        delete_own_account(&server, MEMBER_EMAIL, &server.member_token),
    )
    .await;
    assert_one_was_done(&server, answers, last_admin, "deleting").await;
}
