//! Invitations to the instance (SV-10.2) over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock. No assertion message
//! prints a token.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_EMAIL;
use dbtablesketch_server::features::invitations::invitation::INVITATION_LIFETIME;
use serde_json::{Value, json};

use common::audit_log::event_of_kind;
use common::fixed_now;
use common::invitation_steps::{
    ACCEPT_PATH, InvitedTo, NEW_EMAIL, READ_PATH, SIGN_UP_PATH, assert_error,
    assert_only_the_hash_is_stored, field_names, invitation_count, member_accepts, send_signed_out,
    sign_up_body, token_body, token_of,
};
use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_NAME, session_token};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::user_requests::{make_member_an_admin, send_role, send_suspension};

const INVITATIONS_PATH: &str = "/api/instance/invitations";

fn invite_body(email: &str) -> String {
    json!({ "email": email }).to_string()
}

/// The owner's invitation for this email; answers its token.
async fn admin_invites(server: &TeamServer, email: &str) -> String {
    let made = server
        .owner_sends(Method::POST, INVITATIONS_PATH, Some(&invite_body(email)))
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    token_of(&made)
}

async fn pending(server: &TeamServer) -> Value {
    let listed = server
        .owner_sends(Method::GET, INVITATIONS_PATH, None)
        .await;
    assert_eq!(listed.status, StatusCode::OK);
    listed.json()
}

/// Closes every way to an account but an invitation to the instance.
async fn close_sign_up(server: &TeamServer) {
    let changes = json!({ "sign_up_open": false, "invitations_create_accounts": false });
    let saved = server
        .owner_sends(
            Method::PUT,
            "/api/instance/settings",
            Some(&changes.to_string()),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
}

async fn sign_up(server: &TeamServer, token: &str) -> Answer {
    send_signed_out(server, SIGN_UP_PATH, &sign_up_body(token)).await
}

async fn new_account_count(server: &TeamServer) -> i64 {
    server
        .server
        .database
        .count("SELECT COUNT(*) FROM users WHERE email = ?", &[NEW_EMAIL])
        .await
}

/// Checks that the token opens nothing, for the person who has the link and for somebody signed in.
async fn assert_opens_nothing(server: &TeamServer, token: &str, case: &str) {
    let contents_before = server.server.database.contents().await;
    let read = send_signed_out(server, READ_PATH, &token_body(token)).await;
    let signed_up = sign_up(server, token).await;
    let accepted = server
        .owner_sends(Method::POST, ACCEPT_PATH, Some(&token_body(token)))
        .await;
    for answer in [&read, &signed_up, &accepted] {
        assert_error(answer, StatusCode::NOT_FOUND, "invitation_not_found", case);
        assert!(answer.body == read.body, "{case}: another body");
    }
    assert!(
        server.server.database.contents().await == contents_before,
        "{case} changed a table"
    );
}

// AC: SV-10.2
#[tokio::test]
async fn sv_10_2_inviting_to_the_instance_answers_as_to_a_team_and_shows_the_link_once() {
    let server = TeamServer::start("instance-invite").await;
    for (email, case) in [
        (NEW_EMAIL, "an email without an account"),
        (MEMBER_EMAIL, "an email with an account"),
    ] {
        let made = server
            .owner_sends(Method::POST, INVITATIONS_PATH, Some(&invite_body(email)))
            .await;
        assert_eq!(made.status, StatusCode::CREATED, "{case}");
        let body = made.json();
        assert_eq!(
            field_names(&body),
            ["email", "email_status", "expires_at", "id", "link", "role"],
            "{case}"
        );
        assert!(body["email"] == email, "{case}: another email");
        assert_eq!(body["role"], "member", "{case}");
        assert_eq!(body["expires_at"], "2026-12-20T09:30:00Z", "{case}");
        assert_only_the_hash_is_stored(&server, email, &token_of(&made)).await;
    }

    let first_token = admin_invites(&server, " New@Example.com ").await;
    // An invitation to the team for the same email is another one and stays out of this list.
    InvitedTo::Team
        .owner_invites(&server, NEW_EMAIL, "member")
        .await;
    let second_token = admin_invites(&server, NEW_EMAIL).await;
    assert_opens_nothing(&server, &first_token, "a replaced one").await;
    let listed = pending(&server).await;
    let entries = listed.as_array().expect("the invitations are a list");
    assert_eq!(entries.len(), 2);
    assert!(entries[0]["email"] == MEMBER_EMAIL && entries[1]["email"] == NEW_EMAIL);
    assert_eq!(
        field_names(&entries[1]),
        [
            "email",
            "email_status",
            "expires_at",
            "id",
            "inviter_name",
            "role"
        ]
    );

    let opened = send_signed_out(&server, READ_PATH, &token_body(&second_token)).await;
    assert_eq!(opened.status, StatusCode::OK);
    let expected_body = json!({
        "kind": "instance",
        "inviter_name": OWNER_NAME,
        "email": NEW_EMAIL,
        "can_create_account": true,
    });
    assert!(opened.json() == expected_body, "the page gets another body");
}

// AC: SV-10.2, SV-10.1
#[tokio::test]
async fn sv_10_2_a_refused_invitation_to_the_instance_changes_nothing() {
    let server = TeamServer::start("instance-invite-refused").await;
    admin_invites(&server, NEW_EMAIL).await;
    let invitation_id = pending(&server).await[0]["id"]
        .as_str()
        .expect("an invitation has an id")
        .to_owned();
    let invitation_path = format!("{INVITATIONS_PATH}/{invitation_id}");
    let contents_before = server.server.database.contents().await;
    let member_token = Some(server.server.member_token.as_str());
    let body = invite_body(NEW_EMAIL);
    for (method, path, body) in [
        (Method::GET, INVITATIONS_PATH, None),
        (Method::POST, INVITATIONS_PATH, Some(body.as_str())),
        (Method::DELETE, invitation_path.as_str(), None),
    ] {
        for (session_token, status) in [
            (member_token, StatusCode::FORBIDDEN),
            (None, StatusCode::UNAUTHORIZED),
        ] {
            let answer = server
                .server
                .send(method.clone(), path, body, session_token)
                .await;
            assert_eq!(answer.status, status, "{method}");
        }
    }
    for (body, status, code) in [
        (
            invite_body("no address"),
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_fields",
        ),
        (
            "{}".to_owned(),
            StatusCode::UNPROCESSABLE_ENTITY,
            "invalid_fields",
        ),
        ("{".to_owned(), StatusCode::BAD_REQUEST, "invalid_json"),
    ] {
        let refused = server
            .owner_sends(Method::POST, INVITATIONS_PATH, Some(&body))
            .await;
        assert_error(&refused, status, code, code);
    }
    assert!(server.server.database.contents().await == contents_before);
}

// AC: SV-10.2
#[tokio::test]
async fn sv_10_2_the_account_is_made_whatever_the_settings_say_and_uses_the_invitation_up() {
    for is_closed in [false, true] {
        let server = TeamServer::start(&format!("instance-sign-up-{is_closed}")).await;
        let team_token = InvitedTo::Team
            .owner_invites(&server, NEW_EMAIL, "member")
            .await;
        let token = admin_invites(&server, NEW_EMAIL).await;
        if is_closed {
            close_sign_up(&server).await;
            // Nobody else learns more than that sign-up is closed.
            for (body, case) in [
                (sign_up_body(&team_token), "an invitation to a team"),
                (sign_up_body("unknown"), "an unknown token"),
                ("{".to_owned(), "a broken body"),
            ] {
                let refused = send_signed_out(&server, SIGN_UP_PATH, &body).await;
                assert_error(&refused, StatusCode::FORBIDDEN, "sign_up_closed", case);
            }
        }
        let opened = send_signed_out(&server, READ_PATH, &token_body(&token)).await;
        assert_eq!(opened.json()["can_create_account"], true);

        // A refused name leaves the invitation for the next try.
        let invalid = json!({ "token": token, "name": "", "password": "short" }).to_string();
        let refused = send_signed_out(&server, SIGN_UP_PATH, &invalid).await;
        assert_eq!(refused.error_code(), "invalid_fields");

        let signed_up = sign_up(&server, &token).await;
        assert_eq!(signed_up.status, StatusCode::CREATED, "closed: {is_closed}");
        let user = signed_up.json()["user"].clone();
        assert!(user["email"] == NEW_EMAIL, "not the invited email");
        assert_eq!(user["role"], "member");
        let teams = server
            .server
            .send(
                Method::GET,
                "/api/teams",
                None,
                Some(&session_token(&signed_up)),
            )
            .await;
        assert_eq!(teams.json(), json!([]), "it gives nothing but the account");
        assert_eq!(pending(&server).await, json!([]));
        let used = send_signed_out(&server, READ_PATH, &token_body(&token)).await;
        assert_error(
            &used,
            StatusCode::NOT_FOUND,
            "invitation_not_found",
            "a used one",
        );
        assert_eq!(invitation_count(&server).await, 1, "the team's stays");
    }
}

// AC: SV-10.2
#[tokio::test]
async fn sv_10_2_two_requests_at_once_make_one_account() {
    let server = TeamServer::start("instance-sign-up-at-once").await;
    let token = admin_invites(&server, NEW_EMAIL).await;
    // While the invitation is held, both requests start before either can go on.
    let holding = server
        .server
        .database
        .execute_uncommitted("UPDATE invitations SET email = email", &[])
        .await;
    let let_go_later = async {
        tokio::time::sleep(Duration::from_millis(300)).await;
        holding.commit().await;
    };
    let (first, second, ()) = tokio::join!(
        sign_up(&server, &token),
        sign_up(&server, &token),
        let_go_later
    );
    let (made, refused): (Vec<_>, Vec<_>) = [first, second]
        .into_iter()
        .partition(|answer| answer.status == StatusCode::CREATED);
    assert_eq!((made.len(), refused.len()), (1, 1));
    assert_error(
        &refused[0],
        StatusCode::NOT_FOUND,
        "invitation_not_found",
        "the second one",
    );
    assert_eq!(new_account_count(&server).await, 1);
}

// AC: SV-10.2
#[tokio::test]
async fn sv_10_2_somebody_with_an_account_cannot_use_it_and_leaves_it() {
    let server = TeamServer::start("instance-with-account").await;
    let token = admin_invites(&server, MEMBER_EMAIL).await;
    let contents_before = server.server.database.contents().await;
    let accepted = member_accepts(&server, &token).await;
    assert_error(
        &accepted,
        StatusCode::NOT_FOUND,
        "invitation_not_found",
        "accepting",
    );
    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        let taken = sign_up(&server, &token).await;
        assert_error(&taken, StatusCode::CONFLICT, "email_taken", "a taken email");
    }
    let locked = sign_up(&server, &token).await;
    assert_error(
        &locked,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "after too many",
    );
    assert!(server.server.database.contents().await == contents_before);
    let opened = send_signed_out(&server, READ_PATH, &token_body(&token)).await;
    assert_eq!(opened.status, StatusCode::OK, "the invitation is left");
}

// AC: SV-10.2, TM-01.6
#[tokio::test]
async fn sv_10_2_it_works_only_while_its_maker_is_an_admin_who_is_not_suspended() {
    let server = TeamServer::start("instance-inviter").await;
    let sharing_server = &server.server;
    let owner_token = &sharing_server.owner_token;
    make_member_an_admin(sharing_server).await;
    let made = server
        .member_sends(
            Method::POST,
            INVITATIONS_PATH,
            Some(&invite_body(NEW_EMAIL)),
        )
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    let token = token_of(&made);

    for (method, role, case) in [
        (None, "member", "made by somebody who is no admin any more"),
        (Some(Method::PUT), "admin", "made by a suspended admin"),
    ] {
        send_role(sharing_server, MEMBER_USER_ID, role, owner_token).await;
        if let Some(method) = method {
            send_suspension(sharing_server, method, MEMBER_USER_ID, owner_token).await;
        }
        assert_opens_nothing(&server, &token, case).await;
        assert_eq!(pending(&server).await, json!([]), "{case}");
    }
    send_suspension(sharing_server, Method::DELETE, MEMBER_USER_ID, owner_token).await;
    let opened = send_signed_out(&server, READ_PATH, &token_body(&token)).await;
    assert_eq!(opened.status, StatusCode::OK, "made by an admin again");

    sharing_server.clock.set(fixed_now() + INVITATION_LIFETIME);
    // The first request after days renews the owner's session, which is no work of the invitation.
    assert_eq!(pending(&server).await, json!([]), "an expired one");
    assert_opens_nothing(&server, &token, "an expired one").await;
}

// AC: SV-10.2, SV-12.7
#[tokio::test]
async fn sv_10_2_a_revoked_one_works_no_more_and_the_log_forgets_its_email() {
    let server = TeamServer::start("instance-revoke").await;
    let team_token = InvitedTo::Team
        .owner_invites(&server, MEMBER_EMAIL, "member")
        .await;
    let team_invitation_id = server
        .server
        .database
        .text("SELECT id FROM invitations", &[])
        .await;
    let token = admin_invites(&server, NEW_EMAIL).await;
    let logged_email = async || {
        let log = server
            .owner_sends(Method::GET, "/api/instance/audit", None)
            .await;
        event_of_kind(&log.json(), AuditKind::AccountInvitationCreated)["subject"]["name"].clone()
    };
    assert!(logged_email().await == NEW_EMAIL, "a pending one is named");

    let invitation_id = pending(&server).await[0]["id"]
        .as_str()
        .expect("an invitation has an id")
        .to_owned();
    // The id of a team's invitation is none here.
    for id in [team_invitation_id, invitation_id] {
        let path = format!("{INVITATIONS_PATH}/{id}");
        let revoked = server.owner_sends(Method::DELETE, &path, None).await;
        assert_eq!(revoked.status, StatusCode::NO_CONTENT);
    }
    assert_opens_nothing(&server, &token, "a revoked one").await;
    assert_eq!(pending(&server).await, json!([]));
    assert!(logged_email().await.is_null(), "a revoked one is not named");
    let opened = send_signed_out(&server, READ_PATH, &token_body(&team_token)).await;
    assert_eq!(opened.status, StatusCode::OK, "the team's stays");
}
