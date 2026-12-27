//! Invitations to a team (TM-01.2, TM-01.4 to TM-01.6) and the same rules for one to a diagram
//! (TM-06.2) over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set), with a fixed clock. What only a diagram's has is in
//! `diagram_invitations.rs`. No assertion message prints a token.

mod common;

use std::time::Duration as StdDuration;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::auth::sign_in_limit::FAILED_SIGN_INS_PER_EMAIL;
use dbtablesketch_server::features::invitations::invitation::INVITATION_LIFETIME;
use serde_json::{Value, json};
use time::Duration;

use common::invitation_steps::{
    ACCEPT_PATH, BOTH_KINDS, InvitedTo, NEW_EMAIL, READ_PATH, SIGN_UP_PATH, assert_error,
    assert_only_the_hash_is_stored, field_names, invitation_count, member_accepts, send_signed_out,
    sign_up_body, token_body, token_of,
};
use common::sharing_server::{LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, session_token};
use common::team_server::{MEMBER_USER_ID, TEAM_NAME, TeamServer};
use common::{fixed_now, valid_password};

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

async fn user_count(team_server: &TeamServer) -> i64 {
    team_server
        .server
        .database
        .count("SELECT COUNT(*) FROM users", &[])
        .await
}

async fn library_name(team_server: &TeamServer) -> String {
    team_server
        .server
        .database
        .text("SELECT name FROM diagrams WHERE id = ?", &[LIBRARY_ID])
        .await
}

// AC: TM-01.2, TM-06.2
#[tokio::test]
async fn tm_01_2_inviting_answers_the_same_for_every_email_and_shows_the_link_once() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("invite").await;
        let [lower_right, higher_right] = kind.rights();
        for (email, right, case) in [
            (NEW_EMAIL, higher_right, "an email without an account"),
            (MEMBER_EMAIL, lower_right, "an email with an account"),
            (OWNER_EMAIL, lower_right, "somebody in the team already"),
        ] {
            let case = format!("{kind:?}: {case}");
            let made = team_server
                .owner_sends(
                    Method::POST,
                    &kind.invitations_path(&team_server),
                    Some(&kind.invite_body(email, right)),
                )
                .await;
            assert_eq!(made.status, StatusCode::CREATED, "{case}");
            let body = made.json();
            let mut expected_names = [
                "email",
                "email_status",
                "expires_at",
                "id",
                "link",
                kind.right_field(),
            ];
            expected_names.sort_unstable();
            assert_eq!(field_names(&body), expected_names, "{case}");
            assert!(body["email"] == email, "{case} answers the invited email");
            assert_eq!(body[kind.right_field()], right, "{case}");
            assert_eq!(body["expires_at"], "2026-12-20T09:30:00Z", "{case}");
            let token = token_of(&made);
            assert_eq!(token.len(), 64, "{case}");
            assert_only_the_hash_is_stored(&team_server, email, &token).await;
        }

        let pending = kind.pending(&team_server).await;
        let entries = pending.as_array().expect("the invitations are a list");
        assert_eq!(entries.len(), 3, "{kind:?}");
        let mut expected_names = [
            "email",
            "email_status",
            "expires_at",
            "id",
            "inviter_name",
            kind.right_field(),
        ];
        expected_names.sort_unstable();
        for entry in entries {
            assert_eq!(field_names(entry), expected_names, "{kind:?}");
        }
    }
}

// AC: TM-01.2, TM-06.2
#[tokio::test]
async fn tm_01_2_inviting_an_email_again_replaces_the_earlier_invitation() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("invite-again").await;
        let [lower_right, higher_right] = kind.rights();
        let first_token = kind
            .owner_invites(&team_server, NEW_EMAIL, higher_right)
            .await;
        let second_token = kind
            .owner_invites(&team_server, " New@Example.com ", lower_right)
            .await;
        assert_eq!(invitation_count(&team_server).await, 1, "{kind:?}");

        let first = send_signed_out(&team_server, READ_PATH, &token_body(&first_token)).await;
        assert_error(
            &first,
            StatusCode::NOT_FOUND,
            "invitation_not_found",
            "the replaced one",
        );
        let second = send_signed_out(&team_server, READ_PATH, &token_body(&second_token)).await;
        assert_eq!(second.status, StatusCode::OK, "{kind:?}");
        let expected_body = match kind {
            InvitedTo::Team => json!({
                "kind": "team",
                "team_name": TEAM_NAME,
                "inviter_name": OWNER_NAME,
                "role": "member",
                "email": "New@Example.com",
                "can_create_account": true,
            }),
            // Not the team's name, which a guest never reads (TM-06.3).
            InvitedTo::Diagram => json!({
                "kind": "diagram",
                "diagram_name": library_name(&team_server).await,
                "inviter_name": OWNER_NAME,
                "level": "view",
                "email": "New@Example.com",
                "can_create_account": true,
            }),
        };
        assert!(
            second.json() == expected_body,
            "{kind:?}: the page gets another body"
        );
    }
}

// AC: TM-01.2
#[tokio::test]
async fn tm_01_2_an_email_invited_to_a_team_and_to_a_diagram_has_two_invitations() {
    let team_server = InvitedTo::Diagram.start("invite-both").await;
    let mut tokens = Vec::new();
    for kind in BOTH_KINDS {
        let [lower_right, _] = kind.rights();
        tokens.push(
            kind.owner_invites(&team_server, NEW_EMAIL, lower_right)
                .await,
        );
    }
    for token in tokens {
        let opened = send_signed_out(&team_server, READ_PATH, &token_body(&token)).await;
        assert_eq!(opened.status, StatusCode::OK);
    }
}

// AC: TM-01.2
#[tokio::test]
async fn tm_01_2_a_role_or_an_email_that_cannot_be_invited_stores_nothing() {
    let team_server = TeamServer::start("invite-refused").await;
    for (body, code) in [
        (
            InvitedTo::Team.invite_body(NEW_EMAIL, "owner"),
            "invalid_role",
        ),
        (
            InvitedTo::Team.invite_body(NEW_EMAIL, "guest"),
            "invalid_role",
        ),
        (json!({ "email": NEW_EMAIL }).to_string(), "invalid_role"),
        (
            InvitedTo::Team.invite_body("no address", "member"),
            "invalid_fields",
        ),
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

// AC: TM-01.4, TM-06.2
#[tokio::test]
async fn tm_01_4_only_the_invited_email_can_accept() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("accept").await;
        let [lower_right, higher_right] = kind.rights();
        let token_for_another = kind
            .owner_invites(&team_server, NEW_EMAIL, lower_right)
            .await;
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
            "{kind:?}: another account changed a table"
        );

        let token = kind
            .owner_invites(&team_server, "Grace@Example.com", higher_right)
            .await;
        let accepted = member_accepts(&team_server, &token).await;
        assert_eq!(accepted.status, StatusCode::OK, "{kind:?}");
        let (expected_body, opened_path, right_field) = match kind {
            InvitedTo::Team => (
                json!({
                    "kind": "team",
                    "id": team_server.team_id,
                    "name": TEAM_NAME,
                    "role": "admin",
                }),
                team_server.team_path(""),
                "role",
            ),
            InvitedTo::Diagram => (
                json!({
                    "kind": "diagram",
                    "id": LIBRARY_ID,
                    "name": library_name(&team_server).await,
                    "level": "comment",
                }),
                common::sharing_server::diagram_path(),
                "access",
            ),
        };
        assert!(
            accepted.json() == expected_body,
            "{kind:?}: accepting answers another body"
        );
        let opened = team_server
            .member_sends(Method::GET, &opened_path, None)
            .await;
        assert_eq!(opened.status, StatusCode::OK, "{kind:?}");
        assert_eq!(opened.json()[right_field], higher_right, "{kind:?}");
        assert_eq!(invitation_count(&team_server).await, 1, "{kind:?}");
    }
}

// AC: TM-01.4, TM-06.2
#[tokio::test]
async fn tm_01_4_a_pending_invitation_shows_in_no_answer_without_its_link() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("no-trace").await;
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
        let [lower_right, _] = kind.rights();
        kind.owner_invites(&team_server, MEMBER_EMAIL, lower_right)
            .await;
        assert!(
            read_answers().await == answers_before,
            "{kind:?}: an answer changed with the invitation"
        );
    }
}

// AC: TM-01.4
#[tokio::test]
async fn tm_01_4_somebody_in_the_team_already_keeps_their_role() {
    let team_server = TeamServer::start("accept-as-member").await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let token = InvitedTo::Team
        .owner_invites(&team_server, MEMBER_EMAIL, "member")
        .await;
    let accepted = member_accepts(&team_server, &token).await;
    assert_eq!(accepted.status, StatusCode::OK);
    assert_eq!(accepted.json()["role"], "admin");
    assert_eq!(team_server.stored_roles().await.len(), 2);
    assert_eq!(invitation_count(&team_server).await, 0);
}

// AC: TM-01.5, TM-06.2
#[tokio::test]
async fn tm_01_5_an_invited_person_makes_an_account_while_sign_up_is_closed() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("invited-sign-up").await;
        let [lower_right, _] = kind.rights();
        let token = kind
            .owner_invites(&team_server, NEW_EMAIL, lower_right)
            .await;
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
        assert_eq!(kind.accepted_count(&team_server).await, 0);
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
        assert_eq!(kind.accepted_count(&team_server).await, 1);
    }
}

// AC: TM-01.5, TM-06.2
#[tokio::test]
async fn tm_01_5_the_setting_closes_sign_up_by_invitation_unless_sign_up_is_open() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("invited-sign-up-off").await;
        let [lower_right, _] = kind.rights();
        let token = kind
            .owner_invites(&team_server, NEW_EMAIL, lower_right)
            .await;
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
}

// AC: TM-01.5, TM-06.2
#[tokio::test]
async fn tm_01_5_an_invited_email_with_an_account_is_taken_and_counts() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("invited-sign-up-taken").await;
        let [lower_right, _] = kind.rights();
        let token = kind
            .owner_invites(&team_server, "GRACE@example.com", lower_right)
            .await;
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
}

/// Sends the token everywhere a link can be used and checks that each answer is `expected_body`
/// with a 404 and that nothing changed.
async fn assert_opens_nothing(
    team_server: &TeamServer,
    token: &str,
    expected_body: &[u8],
    case: &str,
) {
    let member_token = &team_server.server.member_token;
    assert_opens_nothing_for(team_server, member_token, token, expected_body, case).await;
}

/// The same with the person of this session as the one who accepts.
async fn assert_opens_nothing_for(
    team_server: &TeamServer,
    session_token: &str,
    token: &str,
    expected_body: &[u8],
    case: &str,
) {
    let contents_before = team_server.server.database.contents().await;
    let read = send_signed_out(team_server, READ_PATH, &token_body(token)).await;
    let accepted = team_server
        .server
        .send(
            Method::POST,
            ACCEPT_PATH,
            Some(&token_body(token)),
            Some(session_token),
        )
        .await;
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

// AC: TM-01.6, TM-06.2
#[tokio::test]
async fn tm_01_6_every_invitation_that_does_not_work_answers_one_body() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("dead-invitations").await;
        let [lower_right, _] = kind.rights();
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

        let used_token = kind
            .owner_invites(&team_server, NEW_EMAIL, lower_right)
            .await;
        let signed_up =
            send_signed_out(&team_server, SIGN_UP_PATH, &sign_up_body(&used_token)).await;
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

        let replaced_token = kind
            .owner_invites(&team_server, MEMBER_EMAIL, lower_right)
            .await;
        let revoked_token = kind
            .owner_invites(&team_server, MEMBER_EMAIL, lower_right)
            .await;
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
                &format!("{}/{invitation_id}", kind.invitations_path(&team_server)),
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
        let expiring_token = kind
            .owner_invites(&team_server, MEMBER_EMAIL, lower_right)
            .await;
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
        assert_eq!(
            kind.pending(&team_server).await,
            json!([]),
            "an expired one is not pending"
        );
    }
}

/// Gives the member, who is in the team, the right to invite or takes it away.
async fn set_member_may_invite(kind: InvitedTo, team_server: &TeamServer, may_invite: bool) {
    let changed = match kind {
        InvitedTo::Team => {
            let role = if may_invite { "admin" } else { "member" };
            team_server
                .owner_sends(
                    Method::PATCH,
                    &team_server.team_path(&format!("/members/{MEMBER_USER_ID}")),
                    Some(&json!({ "role": role }).to_string()),
                )
                .await
        }
        InvitedTo::Diagram => {
            let level = if may_invite { "admin" } else { "edit" };
            team_server
                .owner_grants(&format!("users/{MEMBER_USER_ID}"), level)
                .await
        }
    };
    assert_eq!(changed.status, StatusCode::OK, "{kind:?}");
}

// AC: TM-01.6, TM-06.2
#[tokio::test]
async fn tm_01_6_an_invitation_works_only_while_its_maker_could_make_it() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("inviter-rights").await;
        let unknown = send_signed_out(&team_server, READ_PATH, &token_body("unknown")).await;
        team_server.set_role(MEMBER_USER_ID, "member").await;
        set_member_may_invite(kind, &team_server, true).await;
        let [_, higher_right] = kind.rights();
        let made = team_server
            .member_sends(
                Method::POST,
                &kind.invitations_path(&team_server),
                Some(&kind.invite_body(NEW_EMAIL, higher_right)),
            )
            .await;
        assert_eq!(made.status, StatusCode::CREATED, "{kind:?}");
        let token = token_of(&made);

        set_member_may_invite(kind, &team_server, false).await;
        assert_opens_nothing(
            &team_server,
            &token,
            &unknown.body,
            "made by somebody who may not invite any more",
        )
        .await;
        assert_eq!(kind.pending(&team_server).await, json!([]), "{kind:?}");

        set_member_may_invite(kind, &team_server, true).await;
        let opened = send_signed_out(&team_server, READ_PATH, &token_body(&token)).await;
        assert_eq!(opened.status, StatusCode::OK, "{kind:?}: made by an admin");
        let suspension_path = format!("/api/instance/users/{MEMBER_USER_ID}/suspension");
        let suspended = team_server
            .owner_sends(Method::PUT, &suspension_path, None)
            .await;
        assert_eq!(suspended.status, StatusCode::NO_CONTENT, "{kind:?}");
        // The member's session ended with the suspension, so the owner tries to accept.
        assert_opens_nothing_for(
            &team_server,
            &team_server.server.owner_token,
            &token,
            &unknown.body,
            "made by a suspended account",
        )
        .await;
        assert_eq!(kind.pending(&team_server).await, json!([]), "{kind:?}");

        let unsuspended = team_server
            .owner_sends(Method::DELETE, &suspension_path, None)
            .await;
        assert_eq!(unsuspended.status, StatusCode::NO_CONTENT, "{kind:?}");
        let opened = send_signed_out(&team_server, READ_PATH, &token_body(&token)).await;
        assert_eq!(opened.status, StatusCode::OK, "{kind:?}: not suspended");
    }
}

// AC: TM-01.6, TM-06.2
#[tokio::test]
async fn tm_01_6_of_two_requests_at_once_one_joins() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("accept-at-once").await;
        let [lower_right, _] = kind.rights();
        let token = kind
            .owner_invites(&team_server, MEMBER_EMAIL, lower_right)
            .await;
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
        assert_eq!(kind.accepted_count(&team_server).await, 1);
        assert_eq!(invitation_count(&team_server).await, 0);
    }
}

// AC: TM-01.7
#[tokio::test]
async fn tm_01_7_a_link_a_removed_member_kept_is_no_way_back_in() {
    for kind in BOTH_KINDS {
        let team_server = kind.start("kept-link").await;
        let [lower_right, _] = kind.rights();
        team_server.set_role(MEMBER_USER_ID, "member").await;
        let kept_token = kind
            .owner_invites(&team_server, MEMBER_EMAIL, lower_right)
            .await;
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
