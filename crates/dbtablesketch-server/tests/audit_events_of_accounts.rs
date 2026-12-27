//! The events accounts write to the audit log (SV-12.2, SV-12.4), over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The operator's
//! command as a program is tested in `reset_password.rs`. No assertion message prints a password.

mod common;

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::time::{Duration, Instant};

use axum::extract::{ConnectInfo, FromRef};
use axum::http::{HeaderValue, Method, StatusCode};
use dbtablesketch_server::features::accounts::reset_password::PasswordResetService;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_EMAIL;
use serde_json::{Value, json};

use common::account_requests::{
    ACCOUNT_REQUESTS, AccountRequest, OTHER_MEMBER_EMAIL, new_password,
};
use common::audit_log::{
    StoredEvent, clear_audit_events, event_by, hide_audit_events, member_event, stored_events,
};
use common::sharing_server::{
    Answer, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, SharingServer, answer_of, request_for,
};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::{TestDatabaseKind, test_password, valid_password};

/// The address the requests come from, the proxy's when there is one.
const CONNECTION_ADDRESS: IpAddr = IpAddr::V4(Ipv4Addr::new(192, 0, 2, 10));

/// What the header says: an address the client claims, then the one the proxy added.
const FORWARDED_ADDRESSES: &str = "198.51.100.9, 203.0.113.7";

/// How long a test waits for the background before it fails.
const PATIENCE: Duration = Duration::from_secs(30);

/// Waits until every event of a failed sign-in is stored.
async fn settle(server: &SharingServer) {
    let started_at = Instant::now();
    while server.failed_sign_in_events.task_count() > 0 {
        assert!(started_at.elapsed() < PATIENCE, "an event is never stored");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

async fn sign_in(server: &SharingServer, email: &str, password: &str) -> Answer {
    let body = json!({ "email": email, "password": password }).to_string();
    server
        .send(Method::POST, "/api/auth/sign-in", Some(&body), None)
        .await
}

fn wrong_password() -> String {
    test_password("tin lantern ", 2)
}

/// The event of a sign-in to the member's account with a wrong password, which names nobody as the
/// one who did it.
fn failed_sign_in_event() -> StoredEvent {
    let details = json!({ "way": "password" });
    event_by(
        "operator",
        AuditKind::SignInFailed,
        "",
        MEMBER_USER_ID,
        details,
    )
}

// AC: SV-12.2
#[tokio::test]
async fn sv_12_2_each_change_of_an_account_writes_one_event_with_the_client_address() {
    for (trust_proxy, client_address) in [(false, "192.0.2.10"), (true, "203.0.113.7")] {
        for request in ACCOUNT_REQUESTS {
            let case = format!("{request:?}, trusted proxy: {trust_proxy}");
            let server = request.start("audit-account").await;
            let prepared = request.prepare(&server).await;
            let mut http_request = request_for(
                prepared.method,
                prepared.path,
                prepared.body.as_deref(),
                prepared.session_token.as_deref(),
            );
            http_request.headers_mut().insert(
                "x-forwarded-for",
                HeaderValue::from_static(FORWARDED_ADDRESSES),
            );
            http_request
                .extensions_mut()
                .insert(ConnectInfo(SocketAddr::new(CONNECTION_ADDRESS, 51_000)));
            let state = server.state().with_trust_proxy(trust_proxy);
            let answer = answer_of(state, http_request).await;
            assert_eq!(answer.status, request.allowed_status(), "{case}");

            let user_id = request.user_id(&answer);
            let (kind, details) = request.expected_change();
            let expected_event = StoredEvent {
                client_address: client_address.to_owned(),
                ..event_by(&user_id, kind, "", &user_id, details)
            };
            assert_eq!(
                stored_events(&server.database).await,
                [expected_event],
                "{case}"
            );
        }
    }
}

// AC: SV-12.4
#[tokio::test]
async fn sv_12_4_a_change_of_an_account_without_its_event_is_undone() {
    for request in ACCOUNT_REQUESTS {
        let server = request.start("audit-account-fails").await;
        let prepared = request.prepare(&server).await;
        hide_audit_events(&server.database).await;
        let contents_before = server.database.contents().await;
        let answer = server
            .send(
                prepared.method,
                prepared.path,
                prepared.body.as_deref(),
                prepared.session_token.as_deref(),
            )
            .await;
        assert_eq!(
            answer.status,
            StatusCode::INTERNAL_SERVER_ERROR,
            "{request:?}"
        );
        assert!(
            server.database.contents().await == contents_before,
            "{request:?} changed a table"
        );
    }
}

// AC: SV-12.4
#[tokio::test]
async fn sv_12_4_the_operator_s_reset_without_its_event_is_undone() {
    let server = SharingServer::start("audit-operator-fails").await;
    let service = PasswordResetService::from_ref(&server.state());
    let Ok(member) = service.user_with_email(MEMBER_EMAIL).await else {
        panic!("the member is found");
    };
    hide_audit_events(&server.database).await;
    let contents_before = server.database.contents().await;
    let outcome = service.reset_password(&member, new_password()).await;
    assert!(outcome.is_err());
    assert!(server.database.contents().await == contents_before);
}

// AC: SV-12.2, SV-12.3
#[tokio::test]
async fn sv_12_2_a_failed_sign_in_is_logged_for_an_existing_account_alone() {
    let server = SharingServer::start("audit-failed-sign-in").await;
    let refused = sign_in(&server, "GRACE@example.com", &wrong_password()).await;
    assert_eq!(refused.status, StatusCode::UNAUTHORIZED);
    settle(&server).await;
    assert_eq!(
        stored_events(&server.database).await,
        [failed_sign_in_event()]
    );

    clear_audit_events(&server.database).await;
    let unknown = sign_in(&server, "nobody@example.com", &wrong_password()).await;
    assert_eq!(unknown.status, StatusCode::UNAUTHORIZED);
    settle(&server).await;
    assert_eq!(stored_events(&server.database).await, []);
}

// AC: SV-12.2
#[tokio::test]
async fn sv_12_2_a_sign_in_the_limit_refuses_writes_no_event() {
    let server = SharingServer::start("audit-limited").await;
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        sign_in(&server, MEMBER_EMAIL, &wrong_password()).await;
    }
    for password in [wrong_password(), valid_password()] {
        let locked = sign_in(&server, MEMBER_EMAIL, &password).await;
        assert_eq!(locked.status, StatusCode::TOO_MANY_REQUESTS);
    }
    settle(&server).await;
    let events = stored_events(&server.database).await;
    assert_eq!(events.len(), FAILED_SIGN_INS_PER_EMAIL);
    assert!(events.iter().all(|event| *event == failed_sign_in_event()));
}

// AC: SV-12.2, SV-04.3
#[tokio::test]
async fn sv_12_2_a_failed_sign_in_is_answered_while_its_event_waits_for_the_database() {
    let server = SharingServer::start("audit-waiting").await;
    // On SQLite any write holds the one writer, on PostgreSQL only a lock on the log holds the event.
    let holding_sql = match server.database.kind() {
        TestDatabaseKind::Sqlite => "UPDATE users SET name = name",
        TestDatabaseKind::Postgres => "LOCK TABLE audit_events IN ACCESS EXCLUSIVE MODE",
    };
    let open_transaction = server.database.execute_uncommitted(holding_sql, &[]).await;
    let mut answers = Vec::new();
    for email in [MEMBER_EMAIL, "nobody@example.com"] {
        let password = wrong_password();
        let answering = sign_in(&server, email, &password);
        let answer = tokio::time::timeout(PATIENCE, answering)
            .await
            .expect("the answer waits for no event");
        assert_eq!(answer.status, StatusCode::UNAUTHORIZED);
        answers.push(answer);
    }
    assert_eq!(answers[0], answers[1], "both answers are the same");
    assert_eq!(server.failed_sign_in_events.task_count(), 1);
    open_transaction.commit().await;
    settle(&server).await;
    assert_eq!(
        stored_events(&server.database).await,
        [failed_sign_in_event()]
    );
}

// AC: SV-12.2
#[tokio::test]
async fn sv_12_2_a_stopping_server_stores_the_events_that_wait() {
    let server = SharingServer::start("audit-stopping").await;
    sign_in(&server, MEMBER_EMAIL, &wrong_password()).await;
    server.failed_sign_in_events.stop(PATIENCE).await;
    assert_eq!(
        stored_events(&server.database).await,
        [failed_sign_in_event()]
    );
    // From then on none is taken, and the answer is the same.
    let refused = sign_in(&server, MEMBER_EMAIL, &wrong_password()).await;
    assert_eq!(refused.status, StatusCode::UNAUTHORIZED);
    assert_eq!(stored_events(&server.database).await.len(), 1);
}

/// The member's request to the account.
async fn member_sends(server: &SharingServer, method: Method, path: &str, body: Value) -> Answer {
    let member_token = Some(server.member_token.as_str());
    server
        .send(method, path, Some(&body.to_string()), member_token)
        .await
}

// AC: SV-12.2
#[tokio::test]
async fn sv_12_2_what_changes_no_password_or_email_writes_no_event() {
    let server = SharingServer::start("audit-unchanged").await;
    for (method, path, body, status) in [
        // Another name, and the address in another case, which is the same one.
        (
            Method::PATCH,
            "/api/account",
            json!({ "name": "Grace M. Hopper", "email": "Grace@Example.com" }),
            StatusCode::OK,
        ),
        (
            Method::PATCH,
            "/api/account",
            json!({ "email": OTHER_MEMBER_EMAIL, "current_password": wrong_password() }),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        (
            Method::PATCH,
            "/api/account",
            json!({ "email": OWNER_EMAIL, "current_password": valid_password() }),
            StatusCode::CONFLICT,
        ),
        (
            Method::POST,
            "/api/account/password",
            json!({ "current_password": wrong_password(), "new_password": new_password() }),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        (
            Method::DELETE,
            "/api/account",
            json!({ "password": wrong_password(), "confirmation": MEMBER_EMAIL }),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        // Signing out of one browser.
        (
            Method::POST,
            "/api/auth/sign-out",
            json!({}),
            StatusCode::NO_CONTENT,
        ),
    ] {
        let answer = member_sends(&server, method.clone(), path, body).await;
        assert_eq!(answer.status, status, "{method} {path}");
        settle(&server).await;
        assert_eq!(stored_events(&server.database).await, [], "{method} {path}");
    }
}

// AC: SV-12.1, SV-12.4
#[tokio::test]
async fn sv_12_1_a_guest_who_deletes_their_account_leaves_an_event_in_the_team_s_log() {
    let team_server = TeamServer::start("audit-guest-deleted").await;
    team_server.move_library_into_team().await;
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    let server = &team_server.server;
    let answer = AccountRequest::DeleteAccount.send(server).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    let left_details = json!({
        "user_id": MEMBER_USER_ID,
        "level": { "old": "comment", "new": null },
    });
    assert_eq!(
        stored_events(&server.database).await,
        [
            member_event(AuditKind::AccountDeleted, "", MEMBER_USER_ID, json!({})),
            member_event(
                AuditKind::DiagramGuestLeft,
                &team_server.team_id,
                LIBRARY_ID,
                left_details
            ),
        ]
    );
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_a_level_on_a_personal_diagram_or_beside_a_membership_ends_without_an_event() {
    let team_server = TeamServer::start("audit-no-guest").await;
    let server = &team_server.server;
    // The library is the owner's own.
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    let answer = AccountRequest::DeleteAccount.send(server).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    let kinds_of = |events: Vec<StoredEvent>| -> Vec<String> {
        events.into_iter().map(|event| event.kind).collect()
    };
    let kinds = kinds_of(stored_events(&server.database).await);
    assert_eq!(kinds, [AuditKind::AccountDeleted.as_str()]);

    // In the team the member leaves it, not the diagram.
    let team_server = TeamServer::start("audit-member-with-level").await;
    let server = &team_server.server;
    team_server.move_library_into_team().await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.grant_to_member(LIBRARY_ID, "comment").await;
    let answer = AccountRequest::DeleteAccount.send(server).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    let kinds = kinds_of(stored_events(&server.database).await);
    assert_eq!(
        kinds,
        [
            AuditKind::AccountDeleted.as_str(),
            AuditKind::MemberLeft.as_str()
        ]
    );
}
