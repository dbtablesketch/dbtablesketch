//! Every request of the three tables whose lines name events, and every one that changes an account,
//! sent by somebody who may, for the test
//! that no event holds a secret (SV-12.3). No assertion message prints one.

use axum::http::StatusCode;
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::access::route_rules::ROUTE_RULES;
use dbtablesketch_server::features::instance::route_rules::INSTANCE_ROUTE_RULES;
use dbtablesketch_server::features::teams::route_rules::TEAM_ROUTE_RULES;

use super::TestDatabase;
use super::account_requests::{
    ACCOUNT_REQUESTS, NEW_ACCOUNT_EMAIL, OTHER_MEMBER_EMAIL, new_password, reset_token,
};
use super::diagram_requests::RouteServer;
use super::email_server::mail_password;
use super::sharing_server::{Answer, MEMBER_EMAIL, OWNER_EMAIL, SharingServer};
use super::team_requests::{TOKEN_HASH, member_sends, start_with_colleagues};
use super::team_server::MEMBER_USER_ID;
use super::{instance_requests, valid_password};

/// What the requests and the rows they change hold and no event may, each with a name to print.
const FORBIDDEN_TEXTS: &[(&str, &str)] = &[
    ("the owner's email", OWNER_EMAIL),
    ("the member's email", MEMBER_EMAIL),
    ("a colleague's email", "mary@example.com"),
    ("another owner's email", "shaw@example.com"),
    ("an invited email", "invited@example.com"),
    ("a newly invited email", "new@example.com"),
    ("a guest's email", "guest@example.com"),
    ("the email of a new account", NEW_ACCOUNT_EMAIL),
    ("the member's new email", OTHER_MEMBER_EMAIL),
    ("the first name of a new account", "Edith"),
    ("the last name of a new account", "Clarke"),
    ("the owner's first name", "Ada"),
    ("the owner's last name", "Lovelace"),
    ("the member's first name", "Grace"),
    ("the member's last name", "Hopper"),
    ("a colleague's first name", "Mary"),
    ("a colleague's last name", "Shaw"),
    ("the address mails come from", "diagrams@example.com"),
    ("the name mails come from", "Diagrams"),
    ("the diagram's name", "Library"),
    ("the diagram's description", "Books, members and loans"),
    ("a table", "authors"),
    ("the document", "format_version"),
    ("a version's name", "Owner"),
    ("another version's name", "Member"),
    ("a tagged version's name", "Checked"),
    ("the hash of an API token", TOKEN_HASH),
];

/// The secrets an answer gives: the token of an invitation's link and a share id.
fn secrets_of(answer: &Answer) -> Vec<(&'static str, String)> {
    let Ok(body) = serde_json::from_slice::<serde_json::Value>(&answer.body) else {
        return Vec::new();
    };
    let link_token = body["link"]
        .as_str()
        .and_then(|link| link.split_once('#'))
        .map(|(_, token)| ("the token of a link", token.to_owned()));
    let share_id = body["share_id"]
        .as_str()
        .map(|share_id| ("a share id", share_id.to_owned()));
    link_token.into_iter().chain(share_id).collect()
}

/// Checks that the request wrote an event when its line names one, and that no event holds any of
/// the texts or a secret of the server or the answer.
async fn assert_log_tells_no_secret(
    server: &SharingServer,
    database: &TestDatabase,
    answer: &Answer,
    names_events: bool,
    case: &str,
) {
    // The live connection is no WebSocket here, which is asked after the level.
    let is_done = answer.status.is_success() || answer.status == StatusCode::UPGRADE_REQUIRED;
    assert!(is_done, "{case}: {}", answer.status);
    let events = &database.contents().await["audit_events"];
    assert!(!names_events || !events.is_empty(), "{case} wrote no event");
    let mut secrets = vec![
        ("the owner's session", server.owner_token.clone()),
        ("the member's session", server.member_token.clone()),
        ("a person's password", valid_password()),
        ("the mail server's password", mail_password()),
        ("a new password", new_password()),
        ("the token of a reset link", reset_token()),
    ];
    for row in database
        .text_rows("SELECT password_hash FROM users", &[])
        .await
    {
        secrets.push(("a password's hash", row[0].clone()));
    }
    for row in database
        .text_rows("SELECT token_hash FROM sessions", &[])
        .await
    {
        secrets.push(("the hash of a session's token", row[0].clone()));
    }
    for row in database
        .text_rows("SELECT token_hash FROM invitations", &[])
        .await
    {
        secrets.push(("a token's hash", row[0].clone()));
    }
    for row in database
        .text_rows(
            "SELECT share_id FROM diagrams WHERE share_id IS NOT NULL",
            &[],
        )
        .await
    {
        secrets.push(("the stored share id", row[0].clone()));
    }
    secrets.extend(secrets_of(answer));
    let forbidden_texts = FORBIDDEN_TEXTS
        .iter()
        .copied()
        .chain(secrets.iter().map(|(name, text)| (*name, text.as_str())));
    for (name, text) in forbidden_texts {
        assert!(!text.is_empty(), "{name} is empty");
        assert!(
            !events.iter().any(|event| event.contains(text)),
            "{case}: the log holds {name}"
        );
    }
}

/// Sends every line of the teams' table as an owner.
pub async fn check_every_team_request() {
    for rule in TEAM_ROUTE_RULES {
        let team_server = start_with_colleagues("audit-secrets").await;
        team_server.set_role(MEMBER_USER_ID, "owner").await;
        let answer = member_sends(&team_server, rule, &team_server.team_id).await;
        assert_log_tells_no_secret(
            &team_server.server,
            &team_server.server.database,
            &answer,
            !rule.audit_kinds.is_empty(),
            &format!("{} {} of a team", rule.method, rule.path),
        )
        .await;
    }
}

/// Sends every line of the diagrams' table as somebody with admin on the diagram.
pub async fn check_every_diagram_request() {
    for rule in ROUTE_RULES {
        let route_server = RouteServer::start_public("audit-secrets").await;
        route_server.grant_for(rule, AccessLevel::Admin).await;
        let answer = route_server
            .member_sends(rule, super::sharing_server::LIBRARY_ID)
            .await;
        assert_log_tells_no_secret(
            &route_server.server,
            &route_server.server.database,
            &answer,
            !rule.audit_kinds.is_empty(),
            &format!("{} {} of a diagram", rule.method, rule.path),
        )
        .await;
    }
}

/// Sends every line of the instance's table as the instance admin.
pub async fn check_every_instance_request() {
    for rule in INSTANCE_ROUTE_RULES {
        let (server, _mail_server) = instance_requests::start_for(rule, "audit-secrets").await;
        let admin_token = Some(server.people.owner_token.as_str());
        let answer = instance_requests::send(&server, rule, admin_token).await;
        assert_log_tells_no_secret(
            &server.people,
            &server.people.database,
            &answer,
            !rule.audit_kinds.is_empty(),
            &format!("{} {} of the instance", rule.method, rule.path),
        )
        .await;
    }
}

/// Sends every request that changes an account, and a sign-in with a wrong password.
pub async fn check_every_account_request() {
    for request in ACCOUNT_REQUESTS {
        let server = request.start("audit-secrets").await;
        let answer = request.send(&server).await;
        let case = format!("{request:?}");
        assert_log_tells_no_secret(&server, &server.database, &answer, true, &case).await;
    }
}
