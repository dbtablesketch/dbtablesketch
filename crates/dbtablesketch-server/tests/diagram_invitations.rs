//! What only an invitation to a diagram has (TM-06.1, TM-06.2, TM-06.5, TM-06.6): who is invited with
//! which level, and the grant that accepting gives. Over the real router and a real database (SQLite,
//! or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The rules it shares with one to a
//! team are in `invitations.rs`. No assertion message prints a token.

mod common;

use std::time::Duration;

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use common::invitation_steps::{
    InvitedTo, NEW_EMAIL, READ_PATH, assert_error, field_names, invitation_count, member_accepts,
    send_signed_out, token_body, token_of,
};
use common::sharing_server::{LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME, diagram_path};
use common::team_server::{MEMBER_USER_ID, TeamServer};

/// A diagram id nobody has.
const MISSING_DIAGRAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000ff";

/// The level of the member's direct grant on the library.
async fn granted_level(team_server: &TeamServer) -> Option<String> {
    let rows = team_server
        .server
        .database
        .text_rows(
            "SELECT level FROM diagram_user_grants WHERE diagram_id = ? AND user_id = ?",
            &[LIBRARY_ID, MEMBER_USER_ID],
        )
        .await;
    rows.first().map(|row| row[0].clone())
}

async fn owner_reads_access(team_server: &TeamServer) -> Value {
    let answer = team_server
        .owner_sends(Method::GET, &format!("{}/access", diagram_path()), None)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

// AC: TM-06.1
#[tokio::test]
async fn tm_06_1_a_guest_is_invited_to_a_personal_diagram_and_to_a_teams() {
    for is_in_team in [false, true] {
        let team_server = TeamServer::start("guest-invite").await;
        if is_in_team {
            team_server.move_library_into_team().await;
        }
        for level in ["view", "comment"] {
            let made = team_server
                .owner_sends(
                    Method::POST,
                    &InvitedTo::Diagram.invitations_path(&team_server),
                    Some(&InvitedTo::Diagram.invite_body(MEMBER_EMAIL, level)),
                )
                .await;
            assert_eq!(made.status, StatusCode::CREATED, "{level}");
            let body = made.json();
            assert_eq!(
                field_names(&body),
                ["email", "email_status", "expires_at", "id", "level", "link"]
            );
            assert_eq!(body["level"], level);
            assert_eq!(body["expires_at"], "2026-12-20T09:30:00Z");

            assert_eq!(team_server.member_level().await, None, "{level}");
            let accepted = member_accepts(&team_server, &token_of(&made)).await;
            assert_eq!(accepted.status, StatusCode::OK, "{level}");
            assert_eq!(team_server.member_level().await.as_deref(), Some(level));
            let access_list = owner_reads_access(&team_server).await;
            assert_eq!(access_list["people"][0]["is_guest"], true);
            assert_eq!(access_list["invitations"], json!([]));
            team_server
                .change("DELETE FROM diagram_user_grants", &[])
                .await;
        }
    }
}

// AC: TM-06.1
#[tokio::test]
async fn tm_06_1_a_level_no_guest_can_have_makes_no_invitation() {
    let team_server = TeamServer::start("guest-level").await;
    for (body, code) in [
        (
            InvitedTo::Diagram.invite_body(NEW_EMAIL, "edit"),
            "guest_level",
        ),
        (
            InvitedTo::Diagram.invite_body(NEW_EMAIL, "admin"),
            "guest_level",
        ),
        (
            InvitedTo::Diagram.invite_body(NEW_EMAIL, "member"),
            "invalid_level",
        ),
        (json!({ "email": NEW_EMAIL }).to_string(), "invalid_level"),
        (
            InvitedTo::Diagram.invite_body("no address", "view"),
            "invalid_fields",
        ),
        (json!({ "level": "view" }).to_string(), "invalid_fields"),
    ] {
        let refused = team_server
            .owner_sends(
                Method::POST,
                &InvitedTo::Diagram.invitations_path(&team_server),
                Some(&body),
            )
            .await;
        assert_error(&refused, StatusCode::UNPROCESSABLE_ENTITY, code, code);
        if code == "guest_level" {
            assert_eq!(
                refused.json()["error"]["message"],
                "Guests can view or comment. To edit together, use a team."
            );
        }
    }
    assert_eq!(invitation_count(&team_server).await, 0);
}

// AC: TM-06.1
#[tokio::test]
async fn tm_06_1_below_admin_nobody_invites_or_revokes() {
    let team_server = InvitedTo::Diagram.start("guest-invite-level").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    InvitedTo::Diagram
        .owner_invites(&team_server, NEW_EMAIL, "view")
        .await;
    let invitations_path = InvitedTo::Diagram.invitations_path(&team_server);
    let invitation_id = team_server
        .server
        .database
        .text("SELECT id FROM invitations", &[])
        .await;
    let revoke_path = format!("{invitations_path}/{invitation_id}");
    let body = InvitedTo::Diagram.invite_body(NEW_EMAIL, "comment");

    let missing_path = invitations_path.replace(LIBRARY_ID, MISSING_DIAGRAM_ID);
    let missing = team_server
        .member_sends(Method::POST, &missing_path, Some(&body))
        .await;
    let stranger = team_server
        .member_sends(Method::POST, &invitations_path, Some(&body))
        .await;
    assert_eq!(stranger.status, StatusCode::NOT_FOUND);
    assert!(stranger == missing, "a diagram without access is missing");

    for level in ["view", "comment", "edit"] {
        let granted = team_server
            .owner_grants(&format!("users/{MEMBER_USER_ID}"), level)
            .await;
        assert_eq!(granted.status, StatusCode::OK);
        let contents_before = team_server.server.database.contents().await;
        let invited = team_server
            .member_sends(Method::POST, &invitations_path, Some(&body))
            .await;
        assert_error(&invited, StatusCode::FORBIDDEN, "forbidden", level);
        let revoked = team_server
            .member_sends(Method::DELETE, &revoke_path, None)
            .await;
        assert_error(&revoked, StatusCode::FORBIDDEN, "forbidden", level);
        assert!(
            team_server.server.database.contents().await == contents_before,
            "{level} changed a table"
        );
    }
}

// AC: TM-06.2, TM-06.6
#[tokio::test]
async fn tm_06_2_accepting_only_ever_raises_the_grant_somebody_has() {
    let team_server = InvitedTo::Diagram.start("guest-raise").await;
    for (role, granted_before, invited, granted_after) in [
        (None, None, "view", "view"),
        (None, Some("view"), "comment", "comment"),
        (None, Some("comment"), "view", "comment"),
        (None, Some("view"), "view", "view"),
        (Some("member"), Some("view"), "comment", "comment"),
        (Some("member"), Some("edit"), "comment", "edit"),
        (Some("member"), Some("admin"), "view", "admin"),
    ] {
        let case = format!("{role:?} with {granted_before:?} accepts {invited}");
        team_server
            .change("DELETE FROM diagram_user_grants", &[])
            .await;
        if let Some(role) = role {
            team_server.set_role(MEMBER_USER_ID, role).await;
        }
        if let Some(level) = granted_before {
            team_server.grant_to_member(LIBRARY_ID, level).await;
        }
        let token = InvitedTo::Diagram
            .owner_invites(&team_server, MEMBER_EMAIL, invited)
            .await;
        let accepted = member_accepts(&team_server, &token).await;
        assert_eq!(accepted.status, StatusCode::OK, "{case}");
        assert_eq!(accepted.json()["level"], granted_after, "{case}");
        assert_eq!(
            granted_level(&team_server).await.as_deref(),
            Some(granted_after),
            "{case}"
        );
        assert_eq!(invitation_count(&team_server).await, 0, "{case}");
    }
}

// AC: TM-06.2
#[tokio::test]
async fn tm_06_2_the_owner_of_a_personal_diagram_gets_no_grant_on_it() {
    let team_server = TeamServer::start("guest-owner").await;
    let token = InvitedTo::Diagram
        .owner_invites(&team_server, OWNER_EMAIL, "view")
        .await;
    let accepted = team_server
        .owner_sends(
            Method::POST,
            common::invitation_steps::ACCEPT_PATH,
            Some(&token_body(&token)),
        )
        .await;
    assert_eq!(accepted.status, StatusCode::OK);
    assert_eq!(accepted.json()["level"], "admin");
    assert_eq!(
        InvitedTo::Diagram.accepted_count(&team_server).await,
        0,
        "a grant was stored"
    );
    assert_eq!(invitation_count(&team_server).await, 0);
}

// AC: TM-06.6
#[tokio::test]
async fn tm_06_6_somebody_in_the_team_by_then_gets_the_grant_and_is_no_guest() {
    let team_server = InvitedTo::Diagram.start("guest-in-team").await;
    let token = InvitedTo::Diagram
        .owner_invites(&team_server, MEMBER_EMAIL, "comment")
        .await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    let everyone_grantee = format!("groups/{}", team_server.everyone_group_id().await);
    let granted = team_server.owner_grants(&everyone_grantee, "edit").await;
    assert_eq!(granted.status, StatusCode::OK);

    let accepted = member_accepts(&team_server, &token).await;
    assert_eq!(accepted.status, StatusCode::OK);
    // The highest source decides, here the grant to Everyone.
    assert_eq!(accepted.json()["level"], "edit");
    assert_eq!(team_server.member_level().await.as_deref(), Some("edit"));
    let member = owner_reads_access(&team_server).await["people"][0].clone();
    assert_eq!(member["user_id"], MEMBER_USER_ID);
    assert_eq!(member["is_guest"], false);
    assert_eq!(member["granted_level"], "comment");

    let left = team_server
        .member_sends(Method::DELETE, &team_server.team_path("/members/me"), None)
        .await;
    assert_eq!(left.status, StatusCode::NO_CONTENT);
    assert_eq!(team_server.member_level().await, None);
}

// AC: TM-06.5
#[tokio::test]
async fn tm_06_5_the_list_has_the_pending_invitations_and_a_revoked_one_opens_nothing() {
    let team_server = InvitedTo::Diagram.start("guest-revoke").await;
    let revoked_token = InvitedTo::Diagram
        .owner_invites(&team_server, "zoe@example.com", "comment")
        .await;
    InvitedTo::Diagram
        .owner_invites(&team_server, NEW_EMAIL, "view")
        .await;
    let pending = InvitedTo::Diagram.pending(&team_server).await;
    let entries = pending.as_array().expect("the invitations are a list");
    assert_eq!(entries.len(), 2);
    for (entry, email, level) in [
        (&entries[0], NEW_EMAIL, "view"),
        (&entries[1], "zoe@example.com", "comment"),
    ] {
        assert!(
            entry["email"] == email && entry["level"] == level,
            "the invitations are in the order of the emails"
        );
        assert_eq!(entry["inviter_name"], OWNER_NAME);
        assert_eq!(entry["expires_at"], "2026-12-20T09:30:00Z");
    }

    let revoked_id = entries[1]["id"].as_str().expect("an invitation has an id");
    let revoke_path = format!(
        "{}/{revoked_id}",
        InvitedTo::Diagram.invitations_path(&team_server)
    );
    for case in ["a pending one", "one that is gone"] {
        let revoked = team_server
            .owner_sends(Method::DELETE, &revoke_path, None)
            .await;
        assert_eq!(revoked.status, StatusCode::NO_CONTENT, "{case}");
        assert_eq!(invitation_count(&team_server).await, 1, "{case}");
    }
    let opened = send_signed_out(&team_server, READ_PATH, &token_body(&revoked_token)).await;
    assert_error(
        &opened,
        StatusCode::NOT_FOUND,
        "invitation_not_found",
        "a revoked one",
    );
}

// AC: TM-06.5
#[tokio::test]
async fn tm_06_5_a_diagram_revokes_only_its_own_invitations() {
    let team_server = InvitedTo::Diagram.start("guest-revoke-own").await;
    InvitedTo::Team
        .owner_invites(&team_server, NEW_EMAIL, "member")
        .await;
    let invitation_id = team_server
        .server
        .database
        .text("SELECT id FROM invitations", &[])
        .await;
    let answer = team_server
        .owner_sends(
            Method::DELETE,
            &format!(
                "{}/{invitation_id}",
                InvitedTo::Diagram.invitations_path(&team_server)
            ),
            None,
        )
        .await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    assert_eq!(invitation_count(&team_server).await, 1);
}

// AC: TM-01.7
#[tokio::test]
async fn tm_01_7_accepting_at_the_moment_of_a_removal_leaves_nothing_behind() {
    let team_server = InvitedTo::Diagram.start("guest-race").await;
    let removal_path = team_server.team_path(&format!("/members/{MEMBER_USER_ID}"));
    for is_removal_first in [true, false, true, false] {
        team_server.set_role(MEMBER_USER_ID, "member").await;
        let token = InvitedTo::Diagram
            .owner_invites(&team_server, MEMBER_EMAIL, "view")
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
        let head_start = Duration::from_millis(100);
        let (removal_delay, accepting_delay) = if is_removal_first {
            (Duration::ZERO, head_start)
        } else {
            (head_start, Duration::ZERO)
        };
        let removal = async {
            tokio::time::sleep(removal_delay).await;
            team_server
                .owner_sends(Method::DELETE, &removal_path, None)
                .await
        };
        let accepting = async {
            tokio::time::sleep(accepting_delay).await;
            member_accepts(&team_server, &token).await
        };
        let let_go_later = async {
            tokio::time::sleep(Duration::from_millis(400)).await;
            holding.commit().await;
        };
        let (removed, accepted, ()) = tokio::join!(removal, accepting, let_go_later);
        assert_eq!(removed.status, StatusCode::NO_CONTENT);
        // Whichever came first, the grant went with the membership or was never given.
        assert!(
            [StatusCode::OK, StatusCode::NOT_FOUND].contains(&accepted.status),
            "{}",
            accepted.status
        );
        assert_eq!(
            granted_level(&team_server).await,
            None,
            "removal first: {is_removal_first}, accepting answered {}",
            accepted.status
        );
        assert_eq!(invitation_count(&team_server).await, 0);
    }
}
