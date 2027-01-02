//! The events the instance's changes write to the audit log (SV-12.1, SV-12.4), over the real router
//! and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The
//! requests come from the router's own table, `INSTANCE_ROUTE_RULES`. No assertion message prints a
//! password.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::instance::route_rules::{
    INSTANCE_PATH, INSTANCE_ROUTE_RULES, InstanceRightsRow, InstanceRouteRule,
};
use serde_json::{Value, json};

use common::audit_log::{
    StoredEvent, clear_audit_events, event_by, hide_audit_events, stored_events,
};
use common::email_server::{EmailServer, mail_password, working_email_settings};
use common::instance_requests::{example_request, send, start_for};
use common::sharing_server::Answer;
use common::team_requests::INVITATION_ID;
use common::team_server::MEMBER_USER_ID;

fn case_name(rule: &InstanceRouteRule) -> String {
    format!("{} {INSTANCE_PATH}{}", rule.method, rule.path)
}

async fn admin_user_id(server: &EmailServer) -> String {
    server
        .people
        .database
        .text("SELECT id FROM users WHERE id <> ?", &[MEMBER_USER_ID])
        .await
}

/// The path of the export below the instance's, the one request that writes an event and changes no
/// setting.
const EXPORT_PATH: &str = "/audit/export";

/// What sending the example request of a line once more does.
fn is_done_again(rule: &InstanceRouteRule) -> bool {
    // Each export and each link of an invitation is one of its own.
    rule.path == EXPORT_PATH
        || (rule.method == Method::POST && rule.path.starts_with("/invitations"))
}

/// The events the example request of a line writes, which answered this.
async fn expected_events(
    server: &EmailServer,
    rule: &InstanceRouteRule,
    answer: &Answer,
) -> Vec<StoredEvent> {
    if rule.path == EXPORT_PATH {
        let admin_user_id = admin_user_id(server).await;
        let kind = AuditKind::InstanceLogExported;
        let details = json!({ "format": "csv" });
        return vec![event_by(&admin_user_id, kind, "", "instance", details)];
    }
    let (subject_id, details) = match (rule.method.as_str(), rule.path) {
        ("POST", "/invitations" | "/invitations/{invitation_id}/send-again") => {
            let invitation_id = answer.json()["id"].as_str().map(str::to_owned);
            (invitation_id.expect("an invitation has an id"), json!({}))
        }
        ("DELETE", "/invitations/{invitation_id}") => (INVITATION_ID.to_owned(), json!({})),
        (
            "PUT" | "DELETE",
            "/users/{user_id}" | "/users/{user_id}/suspension" | "/users/{user_id}/avatar",
        ) => (MEMBER_USER_ID.to_owned(), json!({})),
        ("PUT", "/users/{user_id}/role") => (
            MEMBER_USER_ID.to_owned(),
            json!({ "role": { "old": "member", "new": "admin" } }),
        ),
        _ => return setting_events(server, &expected_changes(rule)).await,
    };
    let admin_user_id = admin_user_id(server).await;
    rule.audit_kinds
        .iter()
        .map(|kind| event_by(&admin_user_id, *kind, "", &subject_id, details.clone()))
        .collect()
}

/// The events of settings the admin changed, given as key and details in the order of the keys.
async fn setting_events(server: &EmailServer, changes: &[(&str, Value)]) -> Vec<StoredEvent> {
    let admin_user_id = admin_user_id(server).await;
    changes
        .iter()
        .map(|(key, details)| {
            let kind = AuditKind::SettingChanged;
            event_by(&admin_user_id, kind, "", key, details.clone())
        })
        .collect()
}

/// The settings the example request of a line changes. A new line that writes an event needs its own
/// here.
fn expected_changes(rule: &InstanceRouteRule) -> Vec<(&'static str, Value)> {
    if rule.audit_kinds.is_empty() {
        return Vec::new();
    }
    match (rule.method.as_str(), rule.path) {
        ("PUT", "/settings") => vec![
            (
                "playground_table_cap",
                json!({ "value": { "old": null, "new": 20 } }),
            ),
            (
                "sign_up_open",
                json!({ "value": { "old": false, "new": true } }),
            ),
        ],
        // The port and the security are those of a new instance.
        ("PUT", "/email") => vec![
            (
                "email.enabled",
                json!({ "value": { "old": false, "new": true } }),
            ),
            (
                "email.host",
                json!({ "value": { "old": "", "new": "smtp.example.com" } }),
            ),
            ("email.password", json!({})),
            ("email.sender_address", json!({})),
            ("email.sender_name", json!({})),
            ("email.username", json!({})),
        ],
        ("PUT", "/single-sign-on") => vec![
            ("single_sign_on.button_name", json!({})),
            ("single_sign_on.client_id", json!({})),
            ("single_sign_on.client_secret", json!({})),
            ("single_sign_on.issuer", json!({})),
        ],
        // The kind is that of a new instance.
        ("PUT", "/assistant") => vec![
            ("assistant.address", json!({})),
            ("assistant.enabled", json!({})),
            ("assistant.key", json!({})),
            ("assistant.model", json!({})),
        ],
        _ => panic!("say what {} writes to the audit log", case_name(rule)),
    }
}

// AC: SV-12.1, SV-12.3
#[tokio::test]
async fn sv_12_1_each_change_of_the_instance_writes_one_event() {
    for rule in INSTANCE_ROUTE_RULES {
        let case = case_name(rule);
        let (server, _mail_server) = start_for(rule, "audit-allowed").await;
        let admin_token = Some(server.people.owner_token.as_str());
        let database = &server.people.database;
        assert_eq!(stored_events(database).await, [], "{case}: before");

        let answer = send(&server, rule, admin_token).await;
        let (_, allowed_status) = example_request(rule);
        assert_eq!(answer.status, allowed_status, "{case}");
        let expected_events = expected_events(&server, rule, &answer).await;
        assert_eq!(stored_events(database).await, expected_events, "{case}");

        if is_done_again(rule) {
            continue;
        }
        let sent_again = send(&server, rule, admin_token).await;
        let status_again = if rule.path == "/users/{user_id}" {
            // The account is gone.
            StatusCode::NOT_FOUND
        } else {
            allowed_status
        };
        assert_eq!(sent_again.status, status_again, "{case}: sent again");
        assert_eq!(
            stored_events(database).await,
            expected_events,
            "{case}: sent again"
        );
    }
}

// AC: SV-12.1
#[tokio::test]
async fn sv_12_1_a_refused_change_of_the_instance_writes_no_event() {
    let server = EmailServer::start("audit-refused").await;
    let member_token = Some(server.people.member_token.as_str());
    for rule in INSTANCE_ROUTE_RULES {
        if rule.row == InstanceRightsRow::Anyone {
            continue;
        }
        let case = case_name(rule);
        for (session_token, status) in [
            (member_token, StatusCode::FORBIDDEN),
            (None, StatusCode::UNAUTHORIZED),
        ] {
            let answer = send(&server, rule, session_token).await;
            assert_eq!(answer.status, status, "{case}");
        }
    }
    // One refused value keeps the others out too.
    for (path, body) in [
        (
            "/api/instance/settings",
            json!({ "sign_up_open": true, "update_check": "hourly" }),
        ),
        (
            "/api/instance/email",
            json!({ "sender_name": "Shop", "port": 0 }),
        ),
    ] {
        let admin_token = Some(server.people.owner_token.as_str());
        let answer = server
            .send(Method::PUT, path, Some(&body.to_string()), admin_token)
            .await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{path}");
    }
    assert_eq!(stored_events(&server.people.database).await, []);
}

// AC: SV-12.4
#[tokio::test]
async fn sv_12_4_a_change_of_the_instance_without_its_event_is_undone() {
    for rule in INSTANCE_ROUTE_RULES {
        if rule.audit_kinds.is_empty() {
            continue;
        }
        let case = case_name(rule);
        let (server, _mail_server) = start_for(rule, "audit-fails").await;
        let database = &server.people.database;
        hide_audit_events(database).await;
        let contents_before = database.contents().await;
        let answer = send(&server, rule, Some(&server.people.owner_token)).await;
        assert_eq!(answer.status, StatusCode::INTERNAL_SERVER_ERROR, "{case}");
        assert!(
            database.contents().await == contents_before,
            "{case} changed a table"
        );
    }
}

// AC: SV-12.1, SV-12.3
#[tokio::test]
async fn sv_12_1_the_email_settings_tell_what_changed_and_never_a_name_or_the_password() {
    let server = EmailServer::start("audit-email").await;
    let database = &server.people.database;
    server.save_accepted(working_email_settings()).await;
    for (change, expected_changes) in [
        // The same password entered again for another server is no other password.
        (
            json!({ "host": "smtp.example.net", "password": mail_password() }),
            vec![(
                "email.host",
                json!({ "value": { "old": "smtp.example.com", "new": "smtp.example.net" } }),
            )],
        ),
        // The port goes with the security while none is given.
        (
            json!({ "port": null, "security": "tls", "password": mail_password() }),
            vec![
                ("email.port", json!({ "value": { "old": 587, "new": 465 } })),
                (
                    "email.security",
                    json!({ "value": { "old": "starttls", "new": "tls" } }),
                ),
            ],
        ),
        (
            json!({ "sender_name": "Shop" }),
            vec![("email.sender_name", json!({}))],
        ),
        // Without a username the password is forgotten.
        (
            json!({ "username": "" }),
            vec![("email.password", json!({})), ("email.username", json!({}))],
        ),
    ] {
        clear_audit_events(database).await;
        server.save_accepted(change).await;
        assert_eq!(
            stored_events(database).await,
            setting_events(&server, &expected_changes).await
        );
    }
}
