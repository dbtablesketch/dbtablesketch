//! Access and sessions that change while somebody is connected (RT-04.2 to RT-04.4): the connection
//! hears of it at once, whatever changed it, and after it lost its level it hears nothing more. No test
//! here moves the clock, so nothing waits for the check every 30 seconds. SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::access_changes::AccessChange;
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::access::route_rules::ROUTE_RULES;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::instance::route_rules::INSTANCE_ROUTE_RULES;
use dbtablesketch_server::features::teams::route_rules::TEAM_ROUTE_RULES;
use serde_json::{Value, json};

use common::account_requests::{ACCOUNT_REQUESTS, new_password};
use common::diagram_requests::RouteServer;
use common::invitation_steps::{BOTH_KINDS, member_accepts};
use common::live_client::{LiveClient, LiveServer, batch_message, rename_diagram};
use common::sharing_server::{
    Answer, LIBRARY_ID, MEMBER_EMAIL, SharingServer, diagram_path, session_token, visibility_path,
};
use common::single_sign_on_server::SingleSignOnServer;
use common::team_requests::{member_sends, start_with_colleagues};
use common::team_server::{MEMBER_USER_ID, grant_path, level_body, role_body};
use common::user_requests::suspension_path;
use common::{instance_requests, valid_password};

/// Whether what the event tells of can change what somebody with an open connection may do, or what the
/// others there are told of them. A new kind has to be sorted in here.
fn can_change_access(kind: AuditKind) -> bool {
    match kind {
        AuditKind::TeamDeleted
        | AuditKind::MemberJoined
        | AuditKind::MemberRoleChanged
        | AuditKind::MemberRemoved
        | AuditKind::MemberLeft
        | AuditKind::GroupDeleted
        | AuditKind::GroupMemberAdded
        | AuditKind::GroupMemberRemoved
        | AuditKind::DiagramAccessGiven
        | AuditKind::DiagramAccessChanged
        | AuditKind::DiagramAccessRemoved
        | AuditKind::DiagramGuestJoined
        | AuditKind::DiagramGuestLeft
        | AuditKind::DiagramVisibilityChanged
        | AuditKind::DiagramShareLinkReplaced
        | AuditKind::DiagramMoved
        | AuditKind::DiagramDeleted
        | AuditKind::AccountDeleted
        | AuditKind::AccountSuspended
        | AuditKind::SignedOutEverywhere
        | AuditKind::PasswordChanged
        | AuditKind::PasswordReset
        // It ends the other sessions from the provider, and the memberships from there.
        | AuditKind::ProviderDisconnected
        // The others see the photo beside the name (AC-07.6).
        | AuditKind::AccountPhotoRemoved => true,
        AuditKind::TeamRenamed
        | AuditKind::GroupCreated
        // A group's default level is for diagrams that come later (TM-05.4).
        | AuditKind::GroupChanged
        | AuditKind::InvitationCreated
        | AuditKind::InvitationRevoked
        | AuditKind::DiagramInvitationCreated
        | AuditKind::DiagramInvitationRevoked
        | AuditKind::DiagramVersionDeleted
        | AuditKind::SettingChanged
        | AuditKind::AccountCreated
        | AuditKind::AccountUnsuspended
        // An instance admin has no level on anybody's diagrams (TM-03.7).
        | AuditKind::AccountRoleChanged
        | AuditKind::AccountInvitationCreated
        | AuditKind::AccountInvitationRevoked
        | AuditKind::SignedIn
        | AuditKind::SignInFailed
        | AuditKind::EmailChanged
        | AuditKind::ProviderConnected
        // A value fills the team at the next sign-in, which tells of it.
        | AuditKind::ClaimValueAdded
        | AuditKind::ClaimValueRemoved
        // An API token opens no live connection.
        | AuditKind::ApiTokenCreated
        | AuditKind::ApiTokenRevoked
        | AuditKind::AccountApiTokenCreated
        | AuditKind::AccountApiTokenRevoked
        // Neither does an AI key of one's own.
        | AuditKind::AccountAiKeySet
        | AuditKind::AccountAiKeyChanged
        | AuditKind::AccountAiKeyDeleted
        | AuditKind::TeamLogExported
        | AuditKind::InstanceLogExported => false,
    }
}

/// Checks that a request that was done told of a change exactly when one of its events is such a one.
fn assert_told(server: &SharingServer, answer: &Answer, kinds: &[AuditKind], case: &str) {
    assert!(answer.status.is_success(), "{case}: {}", answer.status);
    let told = server.access_changes.take();
    let has_to_tell = kinds.iter().copied().any(can_change_access);
    assert_eq!(!told.is_empty(), has_to_tell, "{case} told {told:?}");
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_every_request_about_a_diagram_that_can_change_access_tells_the_connections() {
    for rule in ROUTE_RULES {
        if rule.audit_kinds.is_empty() {
            continue;
        }
        let route_server = RouteServer::start_public("live-access").await;
        route_server.grant_for(rule, AccessLevel::Admin).await;
        route_server.server.access_changes.take();
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        let case = format!("{} {}", rule.method, rule.path);
        assert_told(&route_server.server, &answer, rule.audit_kinds, &case);
    }
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_every_request_about_a_team_that_can_change_access_tells_the_connections() {
    for rule in TEAM_ROUTE_RULES {
        if rule.audit_kinds.is_empty() {
            continue;
        }
        let team_server = start_with_colleagues("live-access").await;
        team_server.set_role(MEMBER_USER_ID, "owner").await;
        team_server.server.access_changes.take();
        let answer = member_sends(&team_server, rule, &team_server.team_id).await;
        let case = format!("{} {}", rule.method, rule.path);
        assert_told(&team_server.server, &answer, rule.audit_kinds, &case);
    }
}

// AC: RT-04.4
#[tokio::test]
async fn rt_04_4_every_request_about_an_account_that_can_end_a_session_tells_the_connections() {
    for rule in INSTANCE_ROUTE_RULES {
        if rule.audit_kinds.is_empty() {
            continue;
        }
        let (server, _mail_server) = instance_requests::start_for(rule, "live-access").await;
        server.people.access_changes.take();
        let admin_token = Some(server.people.owner_token.as_str());
        let answer = instance_requests::send(&server, rule, admin_token).await;
        let case = format!("{} {}", rule.method, rule.path);
        assert_told(&server.people, &answer, rule.audit_kinds, &case);
    }
    for request in ACCOUNT_REQUESTS {
        let server = request.start("live-access").await;
        server.access_changes.take();
        let answer = request.send(&server).await;
        let (kind, _) = request.expected_change();
        assert_told(&server, &answer, &[kind], &format!("{request:?}"));
    }

    // Signing out of one browser writes no event.
    let server = SharingServer::start("live-access-sign-out").await;
    let answer = server
        .send(
            Method::POST,
            "/api/auth/sign-out",
            None,
            Some(&server.member_token),
        )
        .await;
    assert!(answer.status.is_success(), "{}", answer.status);
    assert_eq!(
        server.access_changes.take(),
        [AccessChange::OfSession(session_token_hash(
            &server.member_token
        ))]
    );
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_an_accepted_invitation_tells_the_connections_of_the_person() {
    for invited_to in BOTH_KINDS {
        let team_server = invited_to.start("live-access").await;
        let [right, _] = invited_to.rights();
        let token = invited_to
            .owner_invites(&team_server, MEMBER_EMAIL, right)
            .await;
        team_server.server.access_changes.take();
        let accepted = member_accepts(&team_server, &token).await;
        assert!(accepted.status.is_success(), "{}", accepted.status);
        assert_eq!(
            team_server.server.access_changes.take(),
            [AccessChange::OfPerson(MEMBER_USER_ID.to_owned())]
        );
    }
}

/// Sends the owner's request to the server the connections are on.
async fn owner_sends(live: &LiveServer, method: Method, path: &str, body: Option<&str>) -> Answer {
    let answer = live
        .send(method, path, body, &live.server.owner_token)
        .await;
    assert!(answer.status.is_success(), "{}", answer.status);
    answer
}

fn members_grant_path() -> String {
    grant_path(&format!("users/{MEMBER_USER_ID}"))
}

async fn owner_grants(live: &LiveServer, path: &str, level: &str) {
    owner_sends(live, Method::PUT, path, Some(&level_body(level))).await;
}

async fn assert_told_level(client: &mut LiveClient, level: &str) {
    assert_eq!(
        client.receive().await,
        json!({ "type": "access", "access": level })
    );
}

/// Sends the member's change of the revision and gives what the server says to it.
async fn member_changes(member: &mut LiveClient, number: i64, revision: i64) -> Value {
    let operations = rename_diagram(&format!("By the member {number}"));
    member
        .send(batch_message(number, revision, operations))
        .await;
    member.receive().await
}

// AC: RT-04.2
// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_a_new_grant_is_told_at_once_and_judges_the_next_batch() {
    let live = LiveServer::start("access-grant").await;
    // A guest of a diagram gets no edit.
    start_team(&live).await;
    live.grant(Some("edit")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let path = members_grant_path();

    for level in ["view", "comment"] {
        owner_grants(&live, &path, level).await;
        assert_told_level(&mut member, level).await;
        let refused = member_changes(&mut member, 1, 1).await;
        assert_eq!(refused["type"], "refused", "{level}: {refused}");
        assert_eq!(refused["code"], "forbidden", "{level}");
        assert_told_level(&mut member, level).await;
    }
    owner
        .send(batch_message(2, 1, rename_diagram("By the owner")))
        .await;
    assert_eq!(member.receive().await["revision"], 2);

    // On the same connection, with the batch that was refused.
    owner_grants(&live, &path, "edit").await;
    assert_told_level(&mut member, "edit").await;
    let confirmed = member_changes(&mut member, 1, 2).await;
    assert_eq!(confirmed["type"], "batch", "{confirmed}");
    assert_eq!(confirmed["revision"], 3);

    // What happens after the level is gone is not for them any more.
    owner_sends(&live, Method::DELETE, &path, None).await;
    owner
        .send(batch_message(3, 3, rename_diagram("After that")))
        .await;
    assert_eq!(member.receive_close().await, (4404, String::new()));
    assert!(member.next_frame().await.is_none());
    owner.receive_batches(3).await;
}

/// A team of the owner's with the member in it and the library, on which only owners and admins of
/// the team have a level. Gives the team's path.
async fn start_team(live: &LiveServer) -> String {
    let body = json!({ "name": "Shop" }).to_string();
    let team = owner_sends(live, Method::POST, "/api/teams", Some(&body)).await;
    let team_id = team.json()["id"]
        .as_str()
        .expect("a team has an id")
        .to_owned();
    let database = &live.server.database;
    database
        .execute(
            "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'member')",
            &[&team_id, MEMBER_USER_ID],
        )
        .await;
    database
        .execute(
            "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
            &[&team_id, LIBRARY_ID],
        )
        .await;
    format!("/api/teams/{team_id}")
}

/// A user group of the team with this level on the library and nobody in it. Gives its path.
async fn start_group(live: &LiveServer, team_path: &str, level: &str) -> String {
    let body = json!({ "name": "Editors", "default_level": null }).to_string();
    let groups_path = format!("{team_path}/groups");
    let group = owner_sends(live, Method::POST, &groups_path, Some(&body)).await;
    let group = group.json();
    let group_id = group["id"].as_str().expect("a group has an id");
    owner_grants(live, &grant_path(&format!("groups/{group_id}")), level).await;
    format!("{groups_path}/{group_id}")
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_joining_and_leaving_a_group_and_its_end_are_told_at_once() {
    let live = LiveServer::start("access-group").await;
    let group_path = start_group(&live, &start_team(&live).await, "edit").await;
    let in_group = format!("{group_path}/members/{MEMBER_USER_ID}");
    live.grant(Some("view")).await;
    let mut member = live.member_joins(1).await;
    for (method, level) in [
        (Method::PUT, "edit"),
        (Method::DELETE, "view"),
        (Method::PUT, "edit"),
    ] {
        owner_sends(&live, method, &in_group, None).await;
        assert_told_level(&mut member, level).await;
    }

    // Without the grant of their own the group is all they have.
    live.grant(None).await;
    owner_sends(&live, Method::DELETE, &group_path, None).await;
    assert_eq!(member.receive_close_code().await, 4404);
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_another_role_in_the_team_and_its_end_are_told_at_once() {
    let live = LiveServer::start("access-role").await;
    let team_path = start_team(&live).await;
    let member_path = format!("{team_path}/members/{MEMBER_USER_ID}");
    live.grant(Some("comment")).await;
    let mut member = live.member_joins(1).await;
    for (role, level) in [
        ("admin", "admin"),
        ("member", "comment"),
        ("admin", "admin"),
    ] {
        owner_sends(&live, Method::PATCH, &member_path, Some(&role_body(role))).await;
        assert_told_level(&mut member, level).await;
    }
    owner_sends(&live, Method::DELETE, &member_path, None).await;
    assert_eq!(member.receive_close().await, (4404, String::new()));
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_a_deleted_diagram_closes_with_4404_and_says_so() {
    for is_whole_team in [false, true] {
        let live = LiveServer::start("access-deleted").await;
        let team_path = start_team(&live).await;
        live.grant(Some("edit")).await;
        let mut member = live.member_joins(1).await;
        if is_whole_team {
            let body = json!({ "confirmation": "Shop" }).to_string();
            owner_sends(&live, Method::DELETE, &team_path, Some(&body)).await;
        } else {
            owner_sends(&live, Method::DELETE, &diagram_path(), None).await;
        }
        assert_eq!(member.receive_close().await, (4404, "deleted".to_owned()));
    }
}

// AC: RT-04.3
#[tokio::test]
async fn rt_04_3_who_has_not_joined_is_told_the_level_when_they_do() {
    let live = LiveServer::start("access-before-joining").await;
    live.grant(Some("edit")).await;
    let mut member = live.connect(&live.server.member_token).await;
    owner_grants(&live, &members_grant_path(), "view").await;
    member.send(common::live_client::join_message(1)).await;
    let joined = member.receive().await;
    assert_eq!(joined["type"], "joined", "{joined}");
    assert_eq!(joined["access"], "view");
}

#[tokio::test]
async fn who_can_look_at_the_diagram_is_told_with_the_level_as_it_is() {
    let live = LiveServer::start("access-visibility").await;
    live.grant(Some("comment")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let share_link_path = format!("{}/share-link", diagram_path());
    let public = json!({ "visibility": "public" }).to_string();
    let private = json!({ "visibility": "private" }).to_string();
    for (method, path, body) in [
        (Method::PUT, visibility_path(), Some(public)),
        (Method::POST, share_link_path, None),
        (Method::PUT, visibility_path(), Some(private)),
    ] {
        owner_sends(&live, method, &path, body.as_deref()).await;
        assert_told_level(&mut member, "comment").await;
        assert_told_level(&mut owner, "admin").await;
    }
}

/// Another session of the member's, in another browser.
async fn sign_member_in(live: &LiveServer) -> String {
    let body = json!({ "email": MEMBER_EMAIL, "password": valid_password() }).to_string();
    let path = "/api/auth/sign-in";
    let answer = live
        .server
        .send(Method::POST, path, Some(&body), None)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    session_token(&answer)
}

// AC: RT-04.4
#[tokio::test]
async fn rt_04_4_signing_out_ends_the_connections_of_that_session_at_once() {
    let live = LiveServer::start("access-sign-out").await;
    live.grant(Some("edit")).await;
    let other_token = sign_member_in(&live).await;
    let mut member = live.member_joins(1).await;
    let mut member_elsewhere = live.join(&other_token, 1).await.0;
    let sign_out = async |path: &str, session_token: &str| {
        let answer = live.send(Method::POST, path, None, session_token).await;
        assert!(answer.status.is_success(), "{path}: {}", answer.status);
    };
    sign_out("/api/auth/sign-out", &live.server.member_token).await;
    assert_eq!(member.receive_close_code().await, 4401);
    member_elsewhere.assert_was_told_nothing(1).await;

    let third_token = sign_member_in(&live).await;
    let mut member_again = live.join(&third_token, 1).await.0;
    sign_out("/api/auth/sign-out-everywhere", &third_token).await;
    assert_eq!(member_again.receive_close_code().await, 4401);
    assert_eq!(member_elsewhere.receive_close_code().await, 4401);
}

// AC: RT-04.4
#[tokio::test]
async fn rt_04_4_a_new_password_ends_the_connections_of_every_other_session_at_once() {
    let live = LiveServer::start("access-password").await;
    live.grant(Some("edit")).await;
    let other_token = sign_member_in(&live).await;
    let mut member = live.member_joins(1).await;
    let mut member_elsewhere = live.join(&other_token, 1).await.0;
    let body = json!({ "current_password": valid_password(), "new_password": new_password() });
    let changed = live
        .send(
            Method::POST,
            "/api/account/password",
            Some(&body.to_string()),
            &live.server.member_token,
        )
        .await;
    assert!(changed.status.is_success(), "{}", changed.status);
    assert_eq!(member_elsewhere.receive_close_code().await, 4401);
    member.assert_was_told_nothing(1).await;
}

// AC: RT-04.4
#[tokio::test]
async fn rt_04_4_suspending_and_deleting_an_account_end_its_connections_at_once() {
    for is_deleted in [false, true] {
        let live = LiveServer::start("access-account").await;
        live.grant(Some("edit")).await;
        let mut owner = live.owner_joins(1).await;
        let mut member = live.member_joins(1).await;
        if is_deleted {
            let body = json!({ "confirmation": MEMBER_EMAIL }).to_string();
            let path = format!("/api/instance/users/{MEMBER_USER_ID}");
            owner_sends(&live, Method::DELETE, &path, Some(&body)).await;
        } else {
            owner_sends(&live, Method::PUT, &suspension_path(MEMBER_USER_ID), None).await;
        }
        assert_eq!(member.receive_close_code().await, 4401);
        owner.assert_was_told_nothing(1).await;
    }
}

// AC: RT-04.4
#[tokio::test]
async fn rt_04_4_a_session_from_the_provider_ends_by_its_time_with_4401() {
    let (single_sign_on, provider) =
        SingleSignOnServer::start_with_provider("live-session-time").await;
    single_sign_on
        .save_accepted(json!({ "sso_session_hours": 2 }))
        .await;
    single_sign_on
        .connect(&provider.issuer, MEMBER_USER_ID)
        .await;
    let signed_in = single_sign_on.sign_in_at_provider(&provider, "%2F").await;
    let provider_token = session_token(&signed_in);
    let live = LiveServer::over(single_sign_on.people, |state| state).await;
    live.grant(Some("edit")).await;
    let mut from_provider = live.join(&provider_token, 1).await.0;
    let mut with_password = live.member_joins(1).await;

    let session_seconds = 2 * 60 * 60;
    live.tend_at(session_seconds - 1).await;
    from_provider.assert_was_told_nothing(1).await;
    // Nobody asks for anything: the check that is due anyway finds that the time is over.
    live.tend_at(session_seconds + 30).await;
    assert_eq!(from_provider.receive_close_code().await, 4401);
    with_password.assert_was_told_nothing(1).await;
}
