//! Every request that makes, uses, changes or deletes an account, for the tests of the audit log. No
//! assertion message prints a password or a token.

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use dbtablesketch_server::features::password_reset::repository::NewPasswordReset;
use serde_json::{Value, json};
use time::Duration;

use super::audit_log::clear_audit_events;
use super::invitation_steps::{SIGN_UP_PATH, token_of};
use super::sharing_server::{Answer, MEMBER_EMAIL, SharingServer, diagram_path};
use super::team_server::MEMBER_USER_ID;
use super::{fixed_now, test_password, valid_password};

/// The email of the account a request makes.
pub const NEW_ACCOUNT_EMAIL: &str = "edith@example.com";

/// The email the member changes to.
pub const OTHER_MEMBER_EMAIL: &str = "grace.hopper@example.com";

/// The name of the account a request makes.
const NEW_ACCOUNT_NAME: &str = "Edith Clarke";

/// The password a person changes to.
pub fn new_password() -> String {
    test_password("copper kettle ", 2)
}

/// The token of the member's link to set a new password.
pub fn reset_token() -> String {
    "ab".repeat(32)
}

/// A request that writes one event about an account.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AccountRequest {
    SetUp,
    SignUp,
    SignUpWithInvitation,
    SignIn,
    SignOutEverywhere,
    ChangePassword,
    ResetPasswordByMail,
    ChangeEmail,
    DeleteAccount,
}

/// Every [`AccountRequest`].
pub const ACCOUNT_REQUESTS: [AccountRequest; 9] = [
    AccountRequest::SetUp,
    AccountRequest::SignUp,
    AccountRequest::SignUpWithInvitation,
    AccountRequest::SignIn,
    AccountRequest::SignOutEverywhere,
    AccountRequest::ChangePassword,
    AccountRequest::ResetPasswordByMail,
    AccountRequest::ChangeEmail,
    AccountRequest::DeleteAccount,
];

/// A request as it is sent.
pub struct PreparedRequest {
    pub method: Method,
    pub path: &'static str,
    pub body: Option<String>,
    pub session_token: Option<String>,
}

impl AccountRequest {
    /// A server on which the request is done, with an empty log.
    pub async fn start(self, test_name: &str) -> SharingServer {
        let server = SharingServer::start(test_name).await;
        match self {
            Self::SetUp => {
                for sql in ["DELETE FROM diagrams", "DELETE FROM users"] {
                    server.database.execute(sql, &[]).await;
                }
            }
            Self::SignUp => {
                let body = json!({ "sign_up_open": true }).to_string();
                let path = "/api/instance/settings";
                let owner_token = Some(server.owner_token.as_str());
                let opened = server
                    .send(Method::PUT, path, Some(&body), owner_token)
                    .await;
                assert_eq!(opened.status, StatusCode::OK);
            }
            Self::ResetPasswordByMail => {
                let new_reset = NewPasswordReset {
                    user_id: MEMBER_USER_ID.to_owned(),
                    token_hash: session_token_hash(&reset_token()),
                    email: MEMBER_EMAIL.to_owned(),
                    expires_at: fixed_now() + Duration::hours(1),
                };
                let password_resets = server.state().password_resets;
                password_resets
                    .store_reset(new_reset)
                    .await
                    .expect("the link is stored");
            }
            _ => {}
        }
        clear_audit_events(&server.database).await;
        server
    }

    /// The request, ready to be sent. An invitation is made for it here, and its event forgotten.
    pub async fn prepare(self, server: &SharingServer) -> PreparedRequest {
        let member_token = Some(server.member_token.clone());
        let (method, path, body, session_token) = match self {
            Self::SetUp => (
                Method::POST,
                "/api/setup",
                Some(json!({
                    "name": NEW_ACCOUNT_NAME,
                    "email": NEW_ACCOUNT_EMAIL,
                    "password": valid_password(),
                })),
                None,
            ),
            Self::SignUp => (
                Method::POST,
                "/api/auth/sign-up",
                Some(json!({
                    "name": NEW_ACCOUNT_NAME,
                    "email": NEW_ACCOUNT_EMAIL,
                    "password": valid_password(),
                })),
                None,
            ),
            Self::SignUpWithInvitation => (
                Method::POST,
                SIGN_UP_PATH,
                Some(json!({
                    "token": invitation_token(server).await,
                    "name": NEW_ACCOUNT_NAME,
                    "password": valid_password(),
                })),
                None,
            ),
            Self::SignIn => (
                Method::POST,
                "/api/auth/sign-in",
                Some(json!({ "email": MEMBER_EMAIL, "password": valid_password() })),
                None,
            ),
            Self::SignOutEverywhere => (
                Method::POST,
                "/api/auth/sign-out-everywhere",
                None,
                member_token,
            ),
            Self::ChangePassword => (
                Method::POST,
                "/api/account/password",
                Some(json!({
                    "current_password": valid_password(),
                    "new_password": new_password(),
                })),
                member_token,
            ),
            Self::ResetPasswordByMail => (
                Method::PUT,
                "/api/auth/password-reset",
                Some(json!({ "token": reset_token(), "password": new_password() })),
                None,
            ),
            Self::ChangeEmail => (
                Method::PATCH,
                "/api/account",
                Some(json!({
                    "email": OTHER_MEMBER_EMAIL,
                    "current_password": valid_password(),
                })),
                member_token,
            ),
            Self::DeleteAccount => (
                Method::DELETE,
                "/api/account",
                Some(json!({ "password": valid_password(), "confirmation": MEMBER_EMAIL })),
                member_token,
            ),
        };
        PreparedRequest {
            method,
            path,
            body: body.map(|body| body.to_string()),
            session_token,
        }
    }

    pub async fn send(self, server: &SharingServer) -> Answer {
        let request = self.prepare(server).await;
        server
            .send(
                request.method,
                request.path,
                request.body.as_deref(),
                request.session_token.as_deref(),
            )
            .await
    }

    /// What the request answers.
    pub fn allowed_status(self) -> StatusCode {
        match self {
            Self::SetUp | Self::SignUp | Self::SignUpWithInvitation => StatusCode::CREATED,
            Self::SignIn | Self::ResetPasswordByMail | Self::ChangeEmail => StatusCode::OK,
            Self::SignOutEverywhere | Self::ChangePassword | Self::DeleteAccount => {
                StatusCode::NO_CONTENT
            }
        }
    }

    /// The kind and the details of the one event it writes.
    pub fn expected_change(self) -> (AuditKind, Value) {
        match self {
            Self::SetUp => (AuditKind::AccountCreated, json!({ "way": "setup" })),
            Self::SignUp => (AuditKind::AccountCreated, json!({ "way": "sign_up" })),
            Self::SignUpWithInvitation => {
                (AuditKind::AccountCreated, json!({ "way": "invitation" }))
            }
            Self::SignIn => (AuditKind::SignedIn, json!({ "way": "password" })),
            Self::SignOutEverywhere => (AuditKind::SignedOutEverywhere, json!({})),
            Self::ChangePassword => (AuditKind::PasswordChanged, json!({})),
            Self::ResetPasswordByMail => (AuditKind::PasswordReset, json!({ "way": "mail" })),
            Self::ChangeEmail => (AuditKind::EmailChanged, json!({})),
            Self::DeleteAccount => (AuditKind::AccountDeleted, json!({})),
        }
    }

    /// The person the event is about, who causes it too.
    pub fn user_id(self, answer: &Answer) -> String {
        match self {
            Self::SetUp | Self::SignUp | Self::SignUpWithInvitation => answer.json()["user"]["id"]
                .as_str()
                .expect("a new account has an id")
                .to_owned(),
            _ => MEMBER_USER_ID.to_owned(),
        }
    }
}

/// The token of the owner's invitation of a new email to the library.
async fn invitation_token(server: &SharingServer) -> String {
    let body = json!({ "email": NEW_ACCOUNT_EMAIL, "level": "view" }).to_string();
    let path = format!("{}/invitations", diagram_path());
    let owner_token = Some(server.owner_token.as_str());
    let made = server
        .send(Method::POST, &path, Some(&body), owner_token)
        .await;
    assert_eq!(made.status, StatusCode::CREATED);
    clear_audit_events(&server.database).await;
    token_of(&made)
}
