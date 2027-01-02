//! The events that changes of who has access to a team's diagram write to the audit log (SV-12.1,
//! SV-12.4), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). The requests come from the router's own table,
//! `ROUTE_RULES`, whose lines name the events they write.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::access::route_rules::{DIAGRAM_PATH, ROUTE_RULES, RouteRule};
use dbtablesketch_server::features::audit::kind::AuditKind;
use serde_json::{Value, json};

use common::audit_log::{
    StoredEvent, clear_audit_events, hide_audit_events, member_event, stored_events,
};
use common::diagram_requests::{RouteServer, example_request};
use common::invitation_steps::{InvitedTo, member_accepts};
use common::sharing_server::{Answer, LIBRARY_ID, MEMBER_EMAIL};
use common::team_server::{MEMBER_USER_ID, TeamServer};

fn case_name(rule: &RouteRule) -> String {
    format!(
        "{} {DIAGRAM_PATH}{} ({:?})",
        rule.method, rule.path, rule.row
    )
}

/// A server with the library public in a team, the member with this level on it, and an empty log.
async fn start_with_level(test_name: &str, level: AccessLevel) -> RouteServer {
    let route_server = RouteServer::start_public(test_name).await;
    route_server.grant(level).await;
    clear_audit_events(&route_server.server.database).await;
    route_server
}

/// The same with admin and whatever else the line's request needs.
async fn start_for(rule: &RouteRule, test_name: &str) -> RouteServer {
    let route_server = RouteServer::start_public(test_name).await;
    route_server.grant_for(rule, AccessLevel::Admin).await;
    clear_audit_events(&route_server.server.database).await;
    route_server
}

async fn owner_user_id(route_server: &RouteServer) -> String {
    route_server
        .server
        .database
        .text("SELECT id FROM users WHERE role = 'admin'", &[])
        .await
}

/// What the example request of a line writes: the kind and the details. A new line that writes an
/// event needs its own here.
async fn expected_change(
    route_server: &RouteServer,
    rule: &RouteRule,
    answer: &Answer,
) -> (AuditKind, Value) {
    let readers = json!({ "id": "readers", "name": "Readers" });
    match (rule.method.as_str(), rule.path) {
        ("DELETE", "") => (AuditKind::DiagramDeleted, json!({})),
        ("PUT", "/place") => (AuditKind::DiagramMoved, json!({ "direction": "out_of" })),
        ("DELETE", "/versions/{version_id}") => (
            AuditKind::DiagramVersionDeleted,
            json!({
                "version_id": route_server.owners_version_id,
                "user_id": owner_user_id(route_server).await,
            }),
        ),
        ("PUT", "/visibility") => (
            AuditKind::DiagramVisibilityChanged,
            json!({ "visibility": { "old": "public", "new": "private" } }),
        ),
        ("POST", "/share-link") => (AuditKind::DiagramShareLinkReplaced, json!({})),
        ("DELETE", "/access/me") => (
            AuditKind::DiagramGuestLeft,
            json!({ "user_id": MEMBER_USER_ID, "level": { "old": "admin", "new": null } }),
        ),
        ("PUT", "/access/users/{user_id}") => (
            AuditKind::DiagramAccessChanged,
            json!({ "user_id": "colleague", "level": { "old": "view", "new": "comment" } }),
        ),
        ("DELETE", "/access/users/{user_id}") => (
            AuditKind::DiagramAccessRemoved,
            json!({ "user_id": "colleague", "level": { "old": "view", "new": null } }),
        ),
        ("PUT", "/access/groups/{group_id}") => (
            AuditKind::DiagramAccessChanged,
            json!({ "group": readers, "level": { "old": "view", "new": "comment" } }),
        ),
        ("DELETE", "/access/groups/{group_id}") => (
            AuditKind::DiagramAccessRemoved,
            json!({ "group": readers, "level": { "old": "view", "new": null } }),
        ),
        ("POST", "/invitations" | "/invitations/{invitation_id}/send-again") => (
            AuditKind::DiagramInvitationCreated,
            json!({
                "invitation_id": answer.json()["id"],
                "level": { "old": null, "new": "view" },
            }),
        ),
        ("DELETE", "/invitations/{invitation_id}") => (
            AuditKind::DiagramInvitationRevoked,
            json!({ "invitation_id": "pending", "level": { "old": "view", "new": null } }),
        ),
        _ => panic!("say what {} writes to the audit log", case_name(rule)),
    }
}

fn library_event(kind: AuditKind, details: Value) -> StoredEvent {
    member_event(kind, RouteServer::TEAM_ID, LIBRARY_ID, details)
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_each_change_of_access_to_a_diagram_writes_the_one_event_its_line_names() {
    for rule in ROUTE_RULES {
        let case = case_name(rule);
        let route_server = start_for(rule, "audit-allowed").await;
        let database = &route_server.server.database;

        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        let allowed_status = example_request(rule, LIBRARY_ID).allowed_status;
        assert_eq!(answer.status, allowed_status, "{case}");
        let mut expected_events = Vec::new();
        if !rule.audit_kinds.is_empty() {
            let (kind, details) = expected_change(&route_server, rule, &answer).await;
            assert!(rule.audit_kinds.contains(&kind), "{case} names {kind:?}");
            expected_events.push(library_event(kind, details));
        }
        assert_eq!(stored_events(database).await, expected_events, "{case}");

        // Sent again it finds everything as it wants it, or nothing to change. Only an invitation's
        // link and a public link are new ones each time.
        route_server.member_sends(rule, LIBRARY_ID).await;
        let is_new_each_time = [
            [AuditKind::DiagramInvitationCreated].as_slice(),
            [AuditKind::DiagramShareLinkReplaced].as_slice(),
        ]
        .contains(&rule.audit_kinds);
        assert_eq!(
            stored_events(database).await.len(),
            expected_events.len() + usize::from(is_new_each_time),
            "{case}: sent again"
        );
    }
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_a_first_level_and_a_diagram_made_public_are_events_too() {
    let route_server = start_with_level("audit-first", AccessLevel::Admin).await;
    let server = &route_server.server;
    let database = &server.database;
    for sql in [
        "DELETE FROM diagram_user_grants WHERE user_id = 'colleague'",
        "DELETE FROM diagram_group_grants",
        "UPDATE diagrams SET visibility = 'private', share_id = NULL",
    ] {
        database.execute(sql, &[]).await;
    }
    for (path, body, kind, details) in [
        (
            "/access/users/colleague",
            json!({ "level": "edit" }),
            AuditKind::DiagramAccessGiven,
            json!({ "user_id": "colleague", "level": { "old": null, "new": "edit" } }),
        ),
        (
            "/access/groups/readers",
            json!({ "level": "view" }),
            AuditKind::DiagramAccessGiven,
            json!({
                "group": { "id": "readers", "name": "Readers" },
                "level": { "old": null, "new": "view" },
            }),
        ),
        (
            "/visibility",
            json!({ "visibility": "public" }),
            AuditKind::DiagramVisibilityChanged,
            json!({ "visibility": { "old": "private", "new": "public" } }),
        ),
    ] {
        clear_audit_events(database).await;
        // The second request changes nothing.
        for _ in 0..2 {
            let answer = server
                .send(
                    Method::PUT,
                    &format!("/api/diagrams/{LIBRARY_ID}{path}"),
                    Some(&body.to_string()),
                    Some(&server.member_token),
                )
                .await;
            assert_eq!(answer.status, StatusCode::OK, "{path}");
        }
        assert_eq!(
            stored_events(database).await,
            [library_event(kind, details)],
            "{path}"
        );
    }
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_a_refused_change_of_access_to_a_diagram_writes_no_event() {
    let with_edit = start_with_level("audit-edit", AccessLevel::Edit).await;
    let without_a_level = RouteServer::start_public("audit-none").await;
    clear_audit_events(&without_a_level.server.database).await;
    for (route_server, status) in [
        (&with_edit, StatusCode::FORBIDDEN),
        (&without_a_level, StatusCode::NOT_FOUND),
    ] {
        for rule in ROUTE_RULES {
            if rule.row.needed_level() == AccessLevel::Admin {
                let answer = route_server.member_sends(rule, LIBRARY_ID).await;
                assert_eq!(answer.status, status, "{}", case_name(rule));
            }
        }
        assert_eq!(stored_events(&route_server.server.database).await, []);
    }
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_a_personal_diagram_writes_no_event() {
    for rule in ROUTE_RULES {
        if rule.audit_kinds.is_empty() {
            continue;
        }
        let case = case_name(rule);
        let route_server = start_for(rule, "audit-personal").await;
        let database = &route_server.server.database;
        let owner_user_id = owner_user_id(&route_server).await;
        database
            .execute(
                "UPDATE diagrams SET team_id = NULL, owner_user_id = ?",
                &[&owner_user_id],
            )
            .await;
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        // A personal diagram has no groups to give a level to.
        let status = if rule.method == Method::PUT && rule.path == "/access/groups/{group_id}" {
            StatusCode::UNPROCESSABLE_ENTITY
        } else if rule.path == "/place" {
            // Only its owner moves it, whatever level a grant gives.
            StatusCode::FORBIDDEN
        } else {
            example_request(rule, LIBRARY_ID).allowed_status
        };
        assert_eq!(answer.status, status, "{case}");
        assert_eq!(stored_events(database).await, [], "{case}");
    }
}

// AC: SV-12.4
#[tokio::test]
async fn sv_12_4_a_change_of_access_to_a_diagram_without_its_event_is_undone() {
    for rule in ROUTE_RULES {
        if rule.audit_kinds.is_empty() {
            continue;
        }
        let case = case_name(rule);
        let route_server = start_for(rule, "audit-fails").await;
        let database = &route_server.server.database;
        hide_audit_events(database).await;
        let contents_before = database.contents().await;
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        assert_eq!(answer.status, StatusCode::INTERNAL_SERVER_ERROR, "{case}");
        assert!(
            database.contents().await == contents_before,
            "{case} changed a table"
        );
    }
}

/// The owner invites the member to the library at this level, who accepts. Answers the events of the
/// accepting alone.
async fn events_of_accepting(team_server: &TeamServer, level: &str) -> Vec<StoredEvent> {
    let token = InvitedTo::Diagram
        .owner_invites(team_server, MEMBER_EMAIL, level)
        .await;
    let database = &team_server.server.database;
    clear_audit_events(database).await;
    let accepted = member_accepts(team_server, &token).await;
    assert_eq!(accepted.status, StatusCode::OK);
    stored_events(database).await
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_whoever_gets_a_level_by_an_invitation_is_in_the_log_of_the_team() {
    let team_server = InvitedTo::Diagram.start("audit-guest").await;
    let expected_event = |kind: AuditKind, old_level: Option<&str>, new_level: &str| {
        let details = json!({
            "user_id": MEMBER_USER_ID,
            "level": { "old": old_level, "new": new_level },
        });
        member_event(kind, &team_server.team_id, LIBRARY_ID, details)
    };
    assert_eq!(
        events_of_accepting(&team_server, "view").await,
        [expected_event(AuditKind::DiagramGuestJoined, None, "view")]
    );
    assert_eq!(
        events_of_accepting(&team_server, "comment").await,
        [expected_event(
            AuditKind::DiagramAccessChanged,
            Some("view"),
            "comment"
        )]
    );
    // A lower level than the one they have changes nothing.
    assert_eq!(events_of_accepting(&team_server, "view").await, []);

    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server
        .change("DELETE FROM diagram_user_grants", &[])
        .await;
    assert_eq!(
        events_of_accepting(&team_server, "view").await,
        [expected_event(AuditKind::DiagramAccessGiven, None, "view")]
    );
}

// AC: SV-12.4
#[tokio::test]
async fn sv_12_4_a_guest_whose_coming_gets_no_event_stays_out() {
    let team_server = InvitedTo::Diagram.start("audit-guest-fails").await;
    let token = InvitedTo::Diagram
        .owner_invites(&team_server, MEMBER_EMAIL, "view")
        .await;
    let database = &team_server.server.database;
    hide_audit_events(database).await;
    let contents_before = database.contents().await;
    let failed = member_accepts(&team_server, &token).await;
    assert_eq!(failed.status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(database.contents().await == contents_before);
}
