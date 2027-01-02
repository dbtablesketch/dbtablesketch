//! The requests of the instance's accounts (SV-10), for the tests of the list, of suspending and of
//! the admins.

use axum::http::{Method, StatusCode};
use serde_json::json;

use super::sharing_server::{Answer, SharingServer};
use super::team_server::MEMBER_USER_ID;
use super::valid_password;

/// Where the accounts are listed.
pub const USERS_PATH: &str = "/api/instance/users";

pub fn suspension_path(user_id: &str) -> String {
    format!("{USERS_PATH}/{user_id}/suspension")
}

/// Suspends an account with [`Method::PUT`], or ends that with [`Method::DELETE`].
pub async fn send_suspension(
    server: &SharingServer,
    method: Method,
    user_id: &str,
    session_token: &str,
) -> Answer {
    server
        .send(method, &suspension_path(user_id), None, Some(session_token))
        .await
}

pub async fn send_role(
    server: &SharingServer,
    user_id: &str,
    role: &str,
    session_token: &str,
) -> Answer {
    let body = json!({ "role": role }).to_string();
    let path = format!("{USERS_PATH}/{user_id}/role");
    server
        .send(Method::PUT, &path, Some(&body), Some(session_token))
        .await
}

/// Makes the member a second instance admin.
pub async fn make_member_an_admin(server: &SharingServer) {
    let answer = send_role(server, MEMBER_USER_ID, "admin", &server.owner_token).await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
}

/// The id of the owner, who set the instance up.
pub async fn owner_user_id(server: &SharingServer) -> String {
    server
        .database
        .text("SELECT id FROM users WHERE id <> ?", &[MEMBER_USER_ID])
        .await
}

pub async fn sign_in(server: &SharingServer, email: &str, password: &str) -> Answer {
    let body = json!({ "email": email, "password": password }).to_string();
    server
        .send(Method::POST, "/api/auth/sign-in", Some(&body), None)
        .await
}

/// `DELETE /api/account` with the right password.
pub async fn delete_own_account(
    server: &SharingServer,
    email: &str,
    session_token: &str,
) -> Answer {
    let body = json!({ "password": valid_password(), "confirmation": email }).to_string();
    server
        .send(
            Method::DELETE,
            "/api/account",
            Some(&body),
            Some(session_token),
        )
        .await
}

/// The status of `GET /api/auth/session` in this session.
pub async fn session_status(server: &SharingServer, session_token: &str) -> StatusCode {
    server
        .send(Method::GET, "/api/auth/session", None, Some(session_token))
        .await
        .status
}
