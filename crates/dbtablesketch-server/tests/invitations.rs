//! Invitations to a team (TM-01.2, TM-01.4 to TM-01.6) over the real router and a real database
//! (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock. No
//! assertion message prints a token.

mod common;

use std::time::Duration as StdDuration;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_EMAIL;
use dbtablesketch_server::features::invitations::invitation::INVITATION_LIFETIME;
use serde_json::{Value, json};
use time::Duration;

use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_NAME, session_token};
use common::team_server::{MEMBER_USER_ID, TEAM_NAME, TeamServer};
use common::{fixed_now, valid_password};

/// An email no account has.
const NEW_EMAIL: &str = "new@example.com";

/// What a link of the test server starts with: it has no public URL, and the requests no host.
const LINK_START: &str = "http://localhost/invite#";

const READ_PATH: &str = "/api/invitations/read";
const ACCEPT_PATH: &str = "/api/invitations/accept";
const SIGN_UP_PATH: &str = "/api/invitations/sign-up";

fn invite_body(email: &str, role: &str) -> String {
    json!({ "email": email, "role": role }).to_string()
}

fn token_body(token: &str) -> String {
    json!({ "token": token }).to_string()
}

fn sign_up_body(token: &str) -> String {
    json!({ "token": token, "name": "Mary Shaw", "password": valid_password() }).to_string()
}

/// The token in the link of an answered invitation.
fn token_of(made: &Answer) -> String {
    made.json()["link"]
        .as_str()
        .expect("the answer has the link")
        .strip_prefix(LINK_START)
        .expect("the token is behind the link's #")
        .to_owned()
}

fn field_names(body: &Value) -> Vec<String> {
    let fields = body.as_object().expect("the body is an object");
    fields.keys().cloned().collect()
}

/// The owner's invitation for this email; answers its token.
async fn owner_invites(team_server: &TeamServer, email: &str, role: &str) -> String {
    let made = team_server
        .owner_sends(
            Method::POST,
            &team_server.team_path("/invitations"),
            Some(&invite_body(email, role)),
        )
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    token_of(&made)
}

async fn send_signed_out(team_server: &TeamServer, path: &str, body: &str) -> Answer {
    team_server
        .server
        .send(Method::POST, path, Some(body), None)
        .await
}

async fn member_accepts(team_server: &TeamServer, token: &str) -> Answer {
    team_server
        .member_sends(Method::POST, ACCEPT_PATH, Some(&token_body(token)))
        .await
}

async fn save_settings(team_server: &TeamServer, changes: Value) {
    let saved = team_server
        .owner_sends(
            Method::PUT,
            "/api/instance/settings",
            Some(&changes.to_string()),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
}

async fn invitation_count(team_server: &TeamServer) -> i64 {
    team_server
        .server
        .database
        .count("SELECT COUNT(*) FROM invitations", &[])
        .await
}

async fn user_count(team_server: &TeamServer) -> i64 {
    team_server
        .server
        .database
        .count("SELECT COUNT(*) FROM users", &[])
        .await
}

fn assert_error(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}

// AC: TM-01.2
#[tokio::test]
async fn tm_01_2_inviting_answers_the_same_for_every_email_and_shows_the_link_once() {
    let team_server = TeamServer::start("invite").await;
    let invitations_path = team_server.team_path("/invitations");
    for (email, role, case) in [
        (NEW_EMAIL, "admin", "an email without an account"),
        (MEMBER_EMAIL, "member", "an email with an account"),
        (
            common::sharing_server::OWNER_EMAIL,
            "member",
            "somebody in the team already",
        ),
    ] {
        let made = team_server
            .owner_sends(
                Method::POST,
                &invitations_path,
                Some(&invite_body(email, role)),
            )
            .await;
        assert_eq!(made.status, StatusCode::CREATED, "{case}");
        let body = made.json();
        assert_eq!(
            field_names(&body),
            ["email", "expires_at", "id", "link", "role"],
            "{case}"
        );
        assert!(body["email"] == email, "{case} answers the invited email");
        assert_eq!(body["role"], role, "{case}");
        assert_eq!(body["expires_at"], "2026-12-20T09:30:00Z", "{case}");

        let token = token_of(&made);
        assert_eq!(token.len(), 64, "{case}");
        let stored_hash = team_server
            .server
            .database
            .text(
                "SELECT token_hash FROM invitations WHERE email = ?",
                &[email],
            )
            .await;
        assert!(
            stored_hash == session_token_hash(&token),
            "{case} stores the hash"
        );
        let contents = team_server.server.database.contents().await;
        let is_token_stored = contents
            .values()
            .flatten()
            .any(|row| row.contains(token.as_str()));
        assert!(!is_token_stored, "{case}: the token itself is in no table");
    }

    let listed = team_server
        .owner_sends(Method::GET, &invitations_path, None)
        .await;
    assert_eq!(listed.status, StatusCode::OK);
    let listed = listed.json();
    let entries = listed.as_array().expect("the answer is a list");
    assert_eq!(entries.len(), 3);
    for entry in entries {
        assert_eq!(
            field_names(entry),
            ["email", "expires_at", "id", "inviter_name", "role"]
        );
    }
}

// AC: TM-01.2
#[tokio::test]
async fn tm_01_2_inviting_an_email_again_replaces_the_earlier_invitation() {
    let team_server = TeamServer::start("invite-again").await;
    let first_token = owner_invites(&team_server, NEW_EMAIL, "admin").await;
    let second_token = owner_invites(&team_server, " New@Example.com ", "member").await;
    assert_eq!(invitation_count(&team_server).await, 1);

    let first = send_signed_out(&team_server, READ_PATH, &token_body(&first_token)).await;
    assert_error(
        &first,
        StatusCode::NOT_FOUND,
        "invitation_not_found",
        "the replaced one",
    );
    let second = send_signed_out(&team_server, READ_PATH, &token_body(&second_token)).await;
    assert_eq!(second.status, StatusCode::OK);
    assert!(
        second.json()
            == json!({
                "team_name": TEAM_NAME,
                "inviter_name": OWNER_NAME,
                "role": "member",
                "email": "New@Example.com",
                "can_create_account": true,
            }),
        "the page gets the team, the inviter, the role and the email"
    );
}

// AC: TM-01.2
#[tokio::test]
async fn tm_01_2_a_role_or_an_email_that_cannot_be_invited_stores_nothing() {
    let team_server = TeamServer::start("invite-refused").await;
    for (body, code) in [
        (invite_body(NEW_EMAIL, "owner"), "invalid_role"),
        (invite_body(NEW_EMAIL, "guest"), "invalid_role"),
        (json!({ "email": NEW_EMAIL }).to_string(), "invalid_role"),
        (invite_body("no address", "member"), "invalid_fields"),
        (json!({ "role": "member" }).to_string(), "invalid_fields"),
    ] {
        let refused = team_server
            .owner_sends(
                Method::POST,
                &team_server.team_path("/invitations"),
                Some(&body),
            )
            .await;
        assert_error(&refused, StatusCode::UNPROCESSABLE_ENTITY, code, code);
    }
    assert_eq!(invitation_count(&team_server).await, 0);
}

// AC: TM-01.4
#[tokio::test]
async fn tm_01_4_only_the_invited_email_can_accept() {
    let team_server = TeamServer::start("accept").await;
    let token_for_another = owner_invites(&team_server, NEW_EMAIL, "member").await;
    let contents_before = team_server.server.database.contents().await;
    let refused = member_accepts(&team_server, &token_for_another).await;
    assert_error(
        &refused,
        StatusCode::FORBIDDEN,
        "invitation_email_mismatch",
        "another account",
    );
    assert!(
        team_server.server.database.contents().await == contents_before,
        "another account changed a table"
    );

    let token = owner_invites(&team_server, "Grace@Example.com", "admin").await;
    let accepted = member_accepts(&team_server, &token).await;
    assert_eq!(accepted.status, StatusCode::OK);
    assert!(
        accepted.json() == json!({ "id": team_server.team_id, "name": TEAM_NAME, "role": "admin" }),
        "accepting answers the team"
    );
    let own_team = team_server
        .member_sends(Method::GET, &team_server.team_path(""), None)
        .await;
    assert_eq!(own_team.status, StatusCode::OK);
    assert_eq!(own_team.json()["role"], "admin");
    assert_eq!(invitation_count(&team_server).await, 1);
}

// AC: TM-01.4
#[tokio::test]
async fn tm_01_4_a_pending_invitation_shows_in_no_answer_without_its_link() {
    let team_server = TeamServer::start("no-trace").await;
    let read_answers = async || {
        let mut bodies = Vec::new();
        for path in ["/api/teams", "/api/auth/session", "/api/diagrams"] {
            let answer = team_server.member_sends(Method::GET, path, None).await;
            assert_eq!(answer.status, StatusCode::OK, "{path}");
            bodies.push(answer.body);
        }
        bodies
    };
    let answers_before = read_answers().await;
    owner_invites(&team_server, MEMBER_EMAIL, "member").await;
    assert!(
        read_answers().await == answers_before,
        "an answer changed with the invitation"
    );
}

// AC: TM-01.4
#[tokio::test]
async fn tm_01_4_somebody_in_the_team_already_keeps_their_role() {
    let team_server = TeamServer::start("accept-as-member").await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let token = owner_invites(&team_server, MEMBER_EMAIL, "member").await;
    let accepted = member_accepts(&team_server, &token).await;
    assert_eq!(accepted.status, StatusCode::OK);
    assert_eq!(accepted.json()["role"], "admin");
    assert_eq!(team_server.stored_roles().await.len(), 2);
    assert_eq!(invitation_count(&team_server).await, 0);
}

// AC: TM-01.5
#[tokio::test]
async fn tm_01_5_an_invited_person_makes_an_account_while_sign_up_is_closed() {
    let team_server = TeamServer::start("invited-sign-up").await;
    let token = owner_invites(&team_server, NEW_EMAIL, "member").await;
    let body = json!({
        "token": token,
        "name": " Mary Shaw ",
        "email": "another@example.com",
        "password": valid_password(),
    });
    let signed_up = send_signed_out(&team_server, SIGN_UP_PATH, &body.to_string()).await;
    assert_eq!(signed_up.status, StatusCode::CREATED);
    let user = signed_up.json()["user"].clone();
    assert!(
        user["email"] == NEW_EMAIL,
        "the account has the invited email"
    );
    assert_eq!(user["name"], "Mary Shaw");
    assert_eq!(user["role"], "member");

    // Making the account did not use the invitation up: joining is a step of its own.
    assert_eq!(team_server.stored_roles().await.len(), 1);
    let accepted = team_server
        .server
        .send(
            Method::POST,
            ACCEPT_PATH,
            Some(&token_body(&token)),
            Some(&session_token(&signed_up)),
        )
        .await;
    assert_eq!(accepted.status, StatusCode::OK);
    assert_eq!(team_server.stored_roles().await.len(), 2);
}

// AC: TM-01.5
#[tokio::test]
async fn tm_01_5_the_setting_closes_sign_up_by_invitation_unless_sign_up_is_open() {
    let team_server = TeamServer::start("invited-sign-up-off").await;
    let token = owner_invites(&team_server, NEW_EMAIL, "member").await;
    save_settings(
        &team_server,
        json!({ "invitations_create_accounts": false }),
    )
    .await;
    let users_before = user_count(&team_server).await;
    for (body, case) in [
        (sign_up_body(&token), "a valid body"),
        (sign_up_body("unknown"), "an unknown token"),
        ("{".to_owned(), "a broken body"),
    ] {
        let refused = send_signed_out(&team_server, SIGN_UP_PATH, &body).await;
        assert_error(&refused, StatusCode::FORBIDDEN, "sign_up_closed", case);
    }
    assert_eq!(user_count(&team_server).await, users_before);
    let opened = send_signed_out(&team_server, READ_PATH, &token_body(&token)).await;
    assert_eq!(opened.json()["can_create_account"], false);

    save_settings(&team_server, json!({ "sign_up_open": true })).await;
    let opened = send_signed_out(&team_server, READ_PATH, &token_body(&token)).await;
    assert_eq!(opened.json()["can_create_account"], true);
    let signed_up = send_signed_out(&team_server, SIGN_UP_PATH, &sign_up_body(&token)).await;
    assert_eq!(signed_up.status, StatusCode::CREATED);
}

// AC: TM-01.5
#[tokio::test]
async fn tm_01_5_an_invited_email_with_an_account_is_taken_and_counts() {
    let team_server = TeamServer::start("invited-sign-up-taken").await;
    let token = owner_invites(&team_server, "GRACE@example.com", "member").await;
    let users_before = user_count(&team_server).await;

    let invalid = json!({ "token": token, "name": "", "password": "short" }).to_string();
    let refused = send_signed_out(&team_server, SIGN_UP_PATH, &invalid).await;
    assert_error(
        &refused,
        StatusCode::UNPROCESSABLE_ENTITY,
        "invalid_fields",
        "a bad name and password",
    );
    assert_eq!(
        field_names(&refused.json()["error"]["fields"]),
        ["name", "password"]
    );

    for _ in 0..FAILED_SIGN_INS_PER_EMAIL {
        let taken = send_signed_out(&team_server, SIGN_UP_PATH, &sign_up_body(&token)).await;
        assert_error(&taken, StatusCode::CONFLICT, "email_taken", "a taken email");
    }
    let locked = send_signed_out(&team_server, SIGN_UP_PATH, &sign_up_body(&token)).await;
    assert_error(
        &locked,
        StatusCode::TOO_MANY_REQUESTS,
        "too_many_sign_ins",
        "after too many",
    );
    assert_eq!(user_count(&team_server).await, users_before);
}

/// Sends the token everywhere a link can be used and checks that each answer is `expected_body`
/// with a 404 and that nothing changed.
async fn assert_opens_nothing(
    team_server: &TeamServer,
    token: &str,
    expected_body: &[u8],
    case: &str,
) {
    let contents_before = team_server.server.database.contents().await;
    let read = send_signed_out(team_server, READ_PATH, &token_body(token)).await;
    let accepted = member_accepts(team_server, token).await;
    let signed_up = send_signed_out(team_server, SIGN_UP_PATH, &sign_up_body(token)).await;
    for (answer, request) in [(read, "read"), (accepted, "accept"), (signed_up, "sign up")] {
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{request}: {case}");
        assert!(
            answer.body == expected_body,
            "{request}: {case} answers another body"
        );
    }
    assert!(
        team_server.server.database.contents().await == contents_before,
        "{case} changed a table"
    );
}

// AC: TM-01.6
#[tokio::test]
async fn tm_01_6_every_invitation_that_does_not_work_answers_one_body() {
    let team_server = TeamServer::start("dead-invitations").await;
    let unknown = send_signed_out(&team_server, READ_PATH, &token_body(&"0".repeat(64))).await;
    assert_error(
        &unknown,
        StatusCode::NOT_FOUND,
        "invitation_not_found",
        "an unknown token",
    );
    let expected_body = unknown.body;
    for (token, case) in [("", "no token"), ("abc", "a text that is no token")] {
        assert_opens_nothing(&team_server, token, &expected_body, case).await;
    }

    let used_token = owner_invites(&team_server, NEW_EMAIL, "member").await;
    let signed_up = send_signed_out(&team_server, SIGN_UP_PATH, &sign_up_body(&used_token)).await;
    let accepted = team_server
        .server
        .send(
            Method::POST,
            ACCEPT_PATH,
            Some(&token_body(&used_token)),
            Some(&session_token(&signed_up)),
        )
        .await;
    assert_eq!(accepted.status, StatusCode::OK);
    assert_opens_nothing(&team_server, &used_token, &expected_body, "a used one").await;

    let replaced_token = owner_invites(&team_server, MEMBER_EMAIL, "member").await;
    let revoked_token = owner_invites(&team_server, MEMBER_EMAIL, "member").await;
    assert_opens_nothing(
        &team_server,
        &replaced_token,
        &expected_body,
        "a replaced one",
    )
    .await;
    let invitation_id = team_server
        .server
        .database
        .text("SELECT id FROM invitations", &[])
        .await;
    let revoked = team_server
        .owner_sends(
            Method::DELETE,
            &team_server.team_path(&format!("/invitations/{invitation_id}")),
            None,
        )
        .await;
    assert_eq!(revoked.status, StatusCode::NO_CONTENT);
    assert_opens_nothing(
        &team_server,
        &revoked_token,
        &expected_body,
        "a revoked one",
    )
    .await;

    // The last one works until the very moment it expires.
    let expiring_token = owner_invites(&team_server, MEMBER_EMAIL, "member").await;
    let expires_at = fixed_now() + INVITATION_LIFETIME;
    team_server
        .server
        .clock
        .set(expires_at - Duration::seconds(1));
    let opened = send_signed_out(&team_server, READ_PATH, &token_body(&expiring_token)).await;
    assert_eq!(opened.status, StatusCode::OK);
    team_server.server.clock.set(expires_at);
    // The first request after days renews the member's session, which is no work of the invitation.
    let renewed = team_server
        .member_sends(Method::GET, "/api/auth/session", None)
        .await;
    assert_eq!(renewed.status, StatusCode::OK);
    assert_opens_nothing(
        &team_server,
        &expiring_token,
        &expected_body,
        "an expired one",
    )
    .await;
    let listed = team_server
        .owner_sends(Method::GET, &team_server.team_path("/invitations"), None)
        .await;
    assert_eq!(listed.json(), json!([]), "an expired one is not pending");
}

// AC: TM-01.6
#[tokio::test]
async fn tm_01_6_an_invitation_works_only_while_its_maker_could_make_it() {
    let team_server = TeamServer::start("inviter-rights").await;
    let unknown = send_signed_out(&team_server, READ_PATH, &token_body("unknown")).await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let made = team_server
        .member_sends(
            Method::POST,
            &team_server.team_path("/invitations"),
            Some(&invite_body(NEW_EMAIL, "admin")),
        )
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    let token = token_of(&made);

    let demotion_path = team_server.team_path(&format!("/members/{MEMBER_USER_ID}"));
    let demoted = team_server
        .owner_sends(
            Method::PATCH,
            &demotion_path,
            Some(&json!({ "role": "member" }).to_string()),
        )
        .await;
    assert_eq!(demoted.status, StatusCode::OK);
    assert_opens_nothing(
        &team_server,
        &token,
        &unknown.body,
        "made by an admin who is a member again",
    )
    .await;

    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let opened = send_signed_out(&team_server, READ_PATH, &token_body(&token)).await;
    assert_eq!(opened.status, StatusCode::OK, "made by an admin");
    team_server
        .change(
            "UPDATE users SET suspended_at = '2026-12-13T09:30:00Z' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    assert_opens_nothing(
        &team_server,
        &token,
        &unknown.body,
        "made by a suspended account",
    )
    .await;
}

// AC: TM-01.6
#[tokio::test]
async fn tm_01_6_of_two_requests_at_once_one_joins() {
    let team_server = TeamServer::start("accept-at-once").await;
    let token = owner_invites(&team_server, MEMBER_EMAIL, "member").await;
    // While the team is held, both requests start before either can go on.
    let holding = team_server
        .server
        .database
        .execute_uncommitted(
            "UPDATE teams SET name = name WHERE id = ?",
            &[&team_server.team_id],
        )
        .await;
    let let_go_later = async {
        tokio::time::sleep(StdDuration::from_millis(300)).await;
        holding.commit().await;
    };
    let (first, second, ()) = tokio::join!(
        member_accepts(&team_server, &token),
        member_accepts(&team_server, &token),
        let_go_later
    );
    let mut statuses = [first.status.as_u16(), second.status.as_u16()];
    statuses.sort_unstable();
    assert_eq!(statuses, [200, 404]);
    let refused = if first.status == StatusCode::NOT_FOUND {
        first
    } else {
        second
    };
    assert_eq!(refused.error_code(), "invitation_not_found");
    assert_eq!(team_server.stored_roles().await.len(), 2);
    assert_eq!(invitation_count(&team_server).await, 0);
}

// AC: TM-01.7
#[tokio::test]
async fn tm_01_7_a_link_a_removed_member_kept_is_no_way_back_in() {
    let team_server = TeamServer::start("kept-link").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let kept_token = owner_invites(&team_server, MEMBER_EMAIL, "member").await;
    let removed = team_server
        .owner_sends(
            Method::DELETE,
            &team_server.team_path(&format!("/members/{MEMBER_USER_ID}")),
            None,
        )
        .await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    let refused = member_accepts(&team_server, &kept_token).await;
    assert_error(
        &refused,
        StatusCode::NOT_FOUND,
        "invitation_not_found",
        "a kept link",
    );
}

// AC: TM-01.6
#[tokio::test]
async fn tm_01_6_a_team_revokes_only_its_own_invitations() {
    let team_server = TeamServer::start("revoke-own").await;
    team_server
        .change(
            "INSERT INTO teams (id, name) VALUES ('other', 'Other')",
            &[],
        )
        .await;
    team_server
        .change(
            "INSERT INTO invitations (id, token_hash, email, invited_by, expires_at, team_id, role) \
             VALUES ('to-other-team', 'hash', 'new@example.com', ?, '2026-12-20T09:30:00Z', \
             'other', 'member')",
            &[&team_server.owner_user_id],
        )
        .await;
    let answer = team_server
        .owner_sends(
            Method::DELETE,
            &team_server.team_path("/invitations/to-other-team"),
            None,
        )
        .await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    assert_eq!(invitation_count(&team_server).await, 1);
}
