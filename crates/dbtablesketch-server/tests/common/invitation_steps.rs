//! What the tests of invitations share: the two kinds, a team's and a diagram's, and the requests of
//! the person who has a link. No assertion message prints a token.

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::auth::session_service::session_token_hash;
use serde_json::{Value, json};

use super::sharing_server::{Answer, LIBRARY_ID, diagram_path};
use super::team_server::TeamServer;
use super::valid_password;

/// An email no account has.
pub const NEW_EMAIL: &str = "new@example.com";

/// What a link of the test server starts with: it has no public URL, and the requests no host.
const LINK_START: &str = "http://localhost/invite#";

pub const READ_PATH: &str = "/api/invitations/read";
pub const ACCEPT_PATH: &str = "/api/invitations/accept";
pub const SIGN_UP_PATH: &str = "/api/invitations/sign-up";

/// What an invitation is to. The rules both kinds share are tested with each (TM-06.2).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum InvitedTo {
    /// The team of the test server.
    Team,
    /// The library, which is in that team.
    Diagram,
}

pub const BOTH_KINDS: [InvitedTo; 2] = [InvitedTo::Team, InvitedTo::Diagram];

impl InvitedTo {
    /// A server with the library in the team, where only the owner may invite.
    pub async fn start(self, test_name: &str) -> TeamServer {
        let kind_name = match self {
            Self::Team => "team",
            Self::Diagram => "diagram",
        };
        let team_server = TeamServer::start(&format!("{test_name}-{kind_name}")).await;
        team_server.move_library_into_team().await;
        team_server
    }

    pub fn invitations_path(self, team_server: &TeamServer) -> String {
        match self {
            Self::Team => team_server.team_path("/invitations"),
            Self::Diagram => format!("{}/invitations", diagram_path()),
        }
    }

    /// The field that says what the invitation gives.
    pub fn right_field(self) -> &'static str {
        match self {
            Self::Team => "role",
            Self::Diagram => "level",
        }
    }

    /// The lower and the higher right an invitation can give.
    pub fn rights(self) -> [&'static str; 2] {
        match self {
            Self::Team => ["member", "admin"],
            Self::Diagram => ["view", "comment"],
        }
    }

    pub fn invite_body(self, email: &str, right: &str) -> String {
        json!({ "email": email, (self.right_field()): right }).to_string()
    }

    /// The owner's invitation for this email; answers its token.
    pub async fn owner_invites(self, team_server: &TeamServer, email: &str, right: &str) -> String {
        let made = team_server
            .owner_sends(
                Method::POST,
                &self.invitations_path(team_server),
                Some(&self.invite_body(email, right)),
            )
            .await;
        assert_eq!(made.status, StatusCode::CREATED);
        token_of(&made)
    }

    /// The pending invitations as the owner lists them: a team's by themselves, a diagram's with who
    /// has access.
    pub async fn pending(self, team_server: &TeamServer) -> Value {
        let path = match self {
            Self::Team => self.invitations_path(team_server),
            Self::Diagram => format!("{}/access", diagram_path()),
        };
        let listed = team_server.owner_sends(Method::GET, &path, None).await;
        assert_eq!(listed.status, StatusCode::OK);
        let body = listed.json();
        match self {
            Self::Team => body,
            Self::Diagram => body["invitations"].clone(),
        }
    }

    /// How many people came in beside the owner: members of the team, or direct grants on the library.
    pub async fn accepted_count(self, team_server: &TeamServer) -> i64 {
        let database = &team_server.server.database;
        match self {
            Self::Team => {
                database
                    .count(
                        "SELECT COUNT(*) FROM team_members WHERE team_id = ? AND user_id <> ?",
                        &[&team_server.team_id, &team_server.owner_user_id],
                    )
                    .await
            }
            Self::Diagram => {
                database
                    .count(
                        "SELECT COUNT(*) FROM diagram_user_grants WHERE diagram_id = ?",
                        &[LIBRARY_ID],
                    )
                    .await
            }
        }
    }
}

pub fn token_body(token: &str) -> String {
    json!({ "token": token }).to_string()
}

pub fn sign_up_body(token: &str) -> String {
    json!({ "token": token, "name": "Mary Shaw", "password": valid_password() }).to_string()
}

/// The token in the link of an answered invitation.
pub fn token_of(made: &Answer) -> String {
    made.json()["link"]
        .as_str()
        .expect("the answer has the link")
        .strip_prefix(LINK_START)
        .expect("the token is behind the link's #")
        .to_owned()
}

pub fn field_names(body: &Value) -> Vec<String> {
    let fields = body.as_object().expect("the body is an object");
    let mut names: Vec<_> = fields.keys().cloned().collect();
    names.sort_unstable();
    names
}

pub async fn send_signed_out(team_server: &TeamServer, path: &str, body: &str) -> Answer {
    team_server
        .server
        .send(Method::POST, path, Some(body), None)
        .await
}

pub async fn member_accepts(team_server: &TeamServer, token: &str) -> Answer {
    team_server
        .member_sends(Method::POST, ACCEPT_PATH, Some(&token_body(token)))
        .await
}

pub async fn invitation_count(team_server: &TeamServer) -> i64 {
    team_server
        .server
        .database
        .count("SELECT COUNT(*) FROM invitations", &[])
        .await
}

/// Checks that the table holds the token's hash for this email and that no table holds the token.
pub async fn assert_only_the_hash_is_stored(team_server: &TeamServer, email: &str, token: &str) {
    let database = &team_server.server.database;
    let stored_hash = database
        .text(
            "SELECT token_hash FROM invitations WHERE email = ?",
            &[email],
        )
        .await;
    assert!(stored_hash == session_token_hash(token), "the hash");
    let contents = database.contents().await;
    let is_token_stored = contents.values().flatten().any(|row| row.contains(token));
    assert!(!is_token_stored, "the token itself is in no table");
}

pub fn assert_error(answer: &Answer, status: StatusCode, code: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.error_code(), code, "{case}");
}
