//! The events a team's changes write to the audit log (SV-12.1, SV-12.4), over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The requests
//! come from the router's own table, `TEAM_ROUTE_RULES`, whose lines name the events they write.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::teams::role::TeamRole;
use dbtablesketch_server::features::teams::route_rules::{
    TEAM_PATH, TEAM_ROUTE_RULES, TeamRightsRow, TeamRouteRule,
};
use serde_json::{Value, json};

use common::audit_log::{StoredEvent, hide_audit_events, member_event, stored_events};
use common::invitation_steps::{ACCEPT_PATH, InvitedTo};
use common::sharing_server::{Answer, MEMBER_EMAIL};
use common::team_requests::{
    CLAIM_VALUE, COLLEAGUE_USER_ID, EDITORS_GROUP_ID, EMPTY_GROUP_ID, INVITATION_ID,
    SECOND_OWNER_USER_ID, TOKEN_ID, example_request, member_sends, start_with_colleagues,
};
use common::team_server::{MEMBER_USER_ID, TEAM_NAME, TeamServer};
use common::valid_password;

fn case_name(rule: &TeamRouteRule) -> String {
    format!("{} {TEAM_PATH}{} ({:?})", rule.method, rule.path, rule.row)
}

/// A server with the member as an owner, who may send every line of the table.
async fn start_with_member_as_owner(test_name: &str) -> TeamServer {
    let team_server = start_with_colleagues(test_name).await;
    team_server.set_role(MEMBER_USER_ID, "owner").await;
    team_server
}

/// What the example request of a line changes: the id it is about and the details. A new line that
/// writes an event needs its own here.
fn expected_change(rule: &TeamRouteRule, team_id: &str, answer: &Answer) -> (String, Value) {
    let (member_user_id, member_role) = match rule.row {
        TeamRightsRow::ManageOwners => (SECOND_OWNER_USER_ID, "owner"),
        _ => (COLLEAGUE_USER_ID, "member"),
    };
    let made_id = || {
        answer.json()["id"]
            .as_str()
            .expect("what was made has an id")
            .to_owned()
    };
    match (rule.method.as_str(), rule.path) {
        ("PATCH", "") => (
            team_id.to_owned(),
            json!({ "name": { "old": TEAM_NAME, "new": "Renamed" } }),
        ),
        ("DELETE", "") => (team_id.to_owned(), json!({})),
        ("DELETE", "/members/me") => (
            MEMBER_USER_ID.to_owned(),
            json!({ "role": { "old": "owner", "new": null } }),
        ),
        ("PATCH", "/members/{user_id}") => (
            member_user_id.to_owned(),
            json!({ "role": { "old": member_role, "new": "admin" } }),
        ),
        ("DELETE", "/members/{user_id}") => (
            member_user_id.to_owned(),
            json!({ "role": { "old": member_role, "new": null } }),
        ),
        ("POST", "/claim-values") => (
            team_id.to_owned(),
            json!({ "claim_value": "designers", "role": { "old": null, "new": "member" } }),
        ),
        ("DELETE", "/claim-values") => (
            team_id.to_owned(),
            json!({ "claim_value": CLAIM_VALUE, "role": { "old": "admin", "new": null } }),
        ),
        ("POST", "/groups") => (
            made_id(),
            json!({
                "name": { "old": null, "new": "Reviewers" },
                "level": { "old": null, "new": "comment" },
            }),
        ),
        ("PATCH", "/groups/{group_id}") => (
            EDITORS_GROUP_ID.to_owned(),
            json!({
                "name": { "old": "Editors", "new": "Writers" },
                "level": { "old": "edit", "new": null },
            }),
        ),
        ("DELETE", "/groups/{group_id}") => (
            EDITORS_GROUP_ID.to_owned(),
            json!({
                "name": { "old": "Editors", "new": null },
                "level": { "old": "edit", "new": null },
            }),
        ),
        ("PUT", "/groups/{group_id}/members/{user_id}") => (
            COLLEAGUE_USER_ID.to_owned(),
            json!({ "group": { "id": EMPTY_GROUP_ID, "name": "Empty" } }),
        ),
        ("DELETE", "/groups/{group_id}/members/{user_id}") => (
            COLLEAGUE_USER_ID.to_owned(),
            json!({ "group": { "id": EDITORS_GROUP_ID, "name": "Editors" } }),
        ),
        ("POST", "/invitations" | "/invitations/{invitation_id}/send-again") => (
            made_id(),
            json!({ "role": { "old": null, "new": "member" } }),
        ),
        ("DELETE", "/invitations/{invitation_id}") => (
            INVITATION_ID.to_owned(),
            json!({ "role": { "old": "member", "new": null } }),
        ),
        ("DELETE", "/tokens/{token_id}") => (
            TOKEN_ID.to_owned(),
            json!({
                "user_id": COLLEAGUE_USER_ID,
                "api_token": {
                    "name": "Schema script",
                    "scope": "read",
                    "expires_at": "2027-03-13T09:30:00Z",
                },
            }),
        ),
        ("GET", "/audit/export") => (team_id.to_owned(), json!({ "format": "csv" })),
        _ => panic!("say what {} writes to the audit log", case_name(rule)),
    }
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_each_change_of_a_team_writes_the_one_event_its_line_names() {
    for rule in TEAM_ROUTE_RULES {
        let case = case_name(rule);
        let team_server = start_with_member_as_owner("audit-allowed").await;
        let team_id = &team_server.team_id;
        let database = &team_server.server.database;
        assert_eq!(stored_events(database).await, [], "{case}: before");

        let answer = member_sends(&team_server, rule, team_id).await;
        let (_, allowed_status) = example_request(rule);
        assert_eq!(answer.status, allowed_status, "{case}");
        let expected_events: Vec<StoredEvent> = rule
            .audit_kinds
            .iter()
            .map(|kind| {
                let (subject_id, details) = expected_change(rule, team_id, &answer);
                member_event(*kind, team_id, &subject_id, details)
            })
            .collect();
        assert_eq!(stored_events(database).await, expected_events, "{case}");

        // Sent again it finds everything as it wants it, or nothing to change. Only an invitation's
        // link and an export are new ones each time.
        member_sends(&team_server, rule, team_id).await;
        let is_new_each_time = [[AuditKind::InvitationCreated], [AuditKind::TeamLogExported]]
            .iter()
            .any(|kinds| rule.audit_kinds == kinds);
        assert_eq!(
            stored_events(database).await.len(),
            expected_events.len() + usize::from(is_new_each_time),
            "{case}: sent again"
        );
    }
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_a_refused_change_of_a_team_writes_no_event() {
    let team_server = start_with_colleagues("audit-refused").await;
    let database = &team_server.server.database;
    for rule in TEAM_ROUTE_RULES {
        let answer = member_sends(&team_server, rule, &team_server.team_id).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{}", case_name(rule));
    }
    for role in [TeamRole::Member, TeamRole::Admin] {
        team_server.set_role(MEMBER_USER_ID, role.as_str()).await;
        for rule in TEAM_ROUTE_RULES {
            if role < rule.row.needed_role() {
                let answer = member_sends(&team_server, rule, &team_server.team_id).await;
                assert_eq!(answer.status, StatusCode::FORBIDDEN, "{}", case_name(rule));
            }
        }
    }
    assert_eq!(stored_events(database).await, []);
}

// AC: SV-12.4
#[tokio::test]
async fn sv_12_4_a_change_of_a_team_without_its_event_is_undone() {
    for rule in TEAM_ROUTE_RULES {
        if rule.audit_kinds.is_empty() {
            continue;
        }
        let case = case_name(rule);
        let team_server = start_with_member_as_owner("audit-fails").await;
        let database = &team_server.server.database;
        hide_audit_events(database).await;
        let contents_before = database.contents().await;
        let answer = member_sends(&team_server, rule, &team_server.team_id).await;
        assert_eq!(answer.status, StatusCode::INTERNAL_SERVER_ERROR, "{case}");
        assert!(
            database.contents().await == contents_before,
            "{case} changed a table"
        );
    }
}

/// The member opens the link of an invitation with this token.
async fn member_accepts(team_server: &TeamServer, token: &str) -> Answer {
    let body = json!({ "token": token }).to_string();
    team_server
        .member_sends(Method::POST, ACCEPT_PATH, Some(&body))
        .await
}

async fn events_of_kind(team_server: &TeamServer, kind: AuditKind) -> Vec<StoredEvent> {
    let mut events = stored_events(&team_server.server.database).await;
    events.retain(|event| event.kind == kind.as_str());
    events
}

// AC: SV-12.1, SV-12.4
#[tokio::test]
async fn sv_12_1_whoever_comes_into_a_team_by_an_invitation_is_in_its_log_once() {
    let team_server = InvitedTo::Team.start("audit-joined").await;
    let database = &team_server.server.database;
    let first_token = InvitedTo::Team
        .owner_invites(&team_server, MEMBER_EMAIL, "admin")
        .await;
    let joined = member_accepts(&team_server, &first_token).await;
    assert_eq!(joined.status, StatusCode::OK);
    let expected_event = member_event(
        AuditKind::MemberJoined,
        &team_server.team_id,
        MEMBER_USER_ID,
        json!({ "role": { "old": null, "new": "admin" } }),
    );
    assert_eq!(
        events_of_kind(&team_server, AuditKind::MemberJoined).await,
        [expected_event]
    );

    // Somebody who is in the team already comes into nothing.
    let second_token = InvitedTo::Team
        .owner_invites(&team_server, MEMBER_EMAIL, "member")
        .await;
    let accepted = member_accepts(&team_server, &second_token).await;
    assert_eq!(accepted.status, StatusCode::OK);
    let joined_events = events_of_kind(&team_server, AuditKind::MemberJoined).await;
    assert_eq!(joined_events.len(), 1);

    let third_token = InvitedTo::Team
        .owner_invites(&team_server, MEMBER_EMAIL, "member")
        .await;
    team_server
        .change(
            "DELETE FROM team_members WHERE user_id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    hide_audit_events(database).await;
    let contents_before = database.contents().await;
    let failed = member_accepts(&team_server, &third_token).await;
    assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(database.contents().await == contents_before);
}

async fn member_deletes_account(team_server: &TeamServer) -> Answer {
    let body = json!({ "password": valid_password(), "confirmation": MEMBER_EMAIL });
    team_server
        .member_sends(Method::DELETE, "/api/account", Some(&body.to_string()))
        .await
}

/// A server whose member is an admin of the team and alone in another one, whose id it answers.
async fn start_with_two_teams_of_member(test_name: &str) -> (TeamServer, String) {
    let team_server = TeamServer::start(test_name).await;
    team_server.set_role(MEMBER_USER_ID, "admin").await;
    let created = team_server
        .member_sends(
            Method::POST,
            "/api/teams",
            Some(&json!({ "name": "Alone" }).to_string()),
        )
        .await;
    assert_eq!(created.status, StatusCode::CREATED);
    let own_team_id = created.json()["id"]
        .as_str()
        .expect("a team has an id")
        .to_owned();
    (team_server, own_team_id)
}

// AC: SV-12.1, SV-12.6
#[tokio::test]
async fn sv_12_1_a_deleted_account_leaves_each_of_its_teams_an_event_without_name_or_email() {
    let (team_server, own_team_id) = start_with_two_teams_of_member("audit-account").await;
    let database = &team_server.server.database;
    let deleted = member_deletes_account(&team_server).await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let expected_events = [
        member_event(AuditKind::AccountDeleted, "", MEMBER_USER_ID, json!({})),
        member_event(
            AuditKind::MemberLeft,
            &team_server.team_id,
            MEMBER_USER_ID,
            json!({ "role": { "old": "admin", "new": null } }),
        ),
        member_event(AuditKind::TeamDeleted, "", &own_team_id, json!({})),
    ];
    assert_eq!(stored_events(database).await, expected_events);
    let log = format!("{:?}", database.contents().await["audit_events"]);
    for personal_text in [MEMBER_EMAIL, "Grace", "Hopper", "Alone"] {
        assert!(
            !log.contains(personal_text),
            "the log holds {personal_text}"
        );
    }
}

// AC: SV-12.4
#[tokio::test]
async fn sv_12_4_an_account_whose_teams_get_no_event_stays() {
    let (team_server, _) = start_with_two_teams_of_member("audit-account-fails").await;
    let database = &team_server.server.database;
    hide_audit_events(database).await;
    let contents_before = database.contents().await;
    let failed = member_deletes_account(&team_server).await;
    assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(database.contents().await == contents_before);
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_the_log_of_a_team_goes_with_the_team() {
    let team_server = start_with_member_as_owner("audit-team-goes").await;
    let database = &team_server.server.database;
    team_server.create_group("Reviewers", None).await;
    assert_eq!(stored_events(database).await.len(), 1);
    let deleted = team_server
        .owner_sends(
            Method::DELETE,
            &team_server.team_path(""),
            Some(&json!({ "confirmation": TEAM_NAME }).to_string()),
        )
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let events = stored_events(database).await;
    let kinds: Vec<&str> = events.iter().map(|event| event.kind.as_str()).collect();
    assert_eq!(kinds, [AuditKind::TeamDeleted.as_str()]);
}
