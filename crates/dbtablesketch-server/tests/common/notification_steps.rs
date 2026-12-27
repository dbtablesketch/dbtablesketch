//! What the tests of notifications share: a team with the library and the member in it, everybody's
//! address confirmed, and the owner's grants. No assertion message prints an address, a token or an id.

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use super::email_server::EmailServer;
use super::sharing_server::{Answer, LIBRARY_ID, diagram_path};
use super::team_server::MEMBER_USER_ID;

/// The team's name, which is in no other text of a mail.
pub const NOTIFYING_TEAM_NAME: &str = "Bookbinders";

/// The switches of the signed-in person.
pub const NOTIFICATIONS_PATH: &str = "/api/account/notifications";

/// Makes a team with the library and the member in it, confirms both addresses and answers the team's
/// id.
pub async fn prepare_team(server: &EmailServer) -> String {
    let body = json!({ "name": NOTIFYING_TEAM_NAME }).to_string();
    let owner_token = Some(server.people.owner_token.as_str());
    let made = server
        .send(Method::POST, "/api/teams", Some(&body), owner_token)
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    let team_id = made.json()["id"]
        .as_str()
        .expect("a team has an id")
        .to_owned();
    let database = &server.people.database;
    database
        .execute(
            "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
            &[&team_id, LIBRARY_ID],
        )
        .await;
    database
        .execute(
            "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'member')",
            &[&team_id, MEMBER_USER_ID],
        )
        .await;
    database
        .execute(
            "UPDATE users SET email_confirmed_at = '2026-12-13T09:30:00Z'",
            &[],
        )
        .await;
    team_id
}

pub fn member_grant_path() -> String {
    format!("{}/access/users/{MEMBER_USER_ID}", diagram_path())
}

pub async fn owner_sends(
    server: &EmailServer,
    method: Method,
    path: &str,
    body: Option<Value>,
) -> Answer {
    let body = body.map(|body| body.to_string());
    let owner_token = Some(server.people.owner_token.as_str());
    server
        .send(method, path, body.as_deref(), owner_token)
        .await
}

pub async fn member_sends(
    server: &EmailServer,
    method: Method,
    path: &str,
    body: Option<Value>,
) -> Answer {
    let body = body.map(|body| body.to_string());
    let member_token = Some(server.people.member_token.as_str());
    server
        .send(method, path, body.as_deref(), member_token)
        .await
}

/// The owner's grant of this level on the library to the member.
pub async fn grant_to_member(server: &EmailServer, level: &str) {
    let body = Some(json!({ "level": level }));
    let granted = owner_sends(server, Method::PUT, &member_grant_path(), body).await;
    assert_eq!(granted.status, StatusCode::OK, "{level}");
}

/// Takes the member's grant away, so that the next one is new.
pub async fn take_grant_from_member(server: &EmailServer) {
    let removed = owner_sends(server, Method::DELETE, &member_grant_path(), None).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
}

/// The stored choices, as the person's id, the kind and `on` or `off`.
pub async fn stored_choices(server: &EmailServer) -> Vec<Vec<String>> {
    server
        .people
        .database
        .text_rows(
            "SELECT user_id, kind, CASE WHEN is_on THEN 'on' ELSE 'off' END \
             FROM notification_choices ORDER BY user_id, kind",
            &[],
        )
        .await
}
