//! A server with a team, for the team tests: its owner, who is the owner of the sharing server, and
//! another signed-in user, whose role in the team each test decides.

use axum::http::{Method, StatusCode};
use serde_json::json;

use super::sharing_server::{Answer, LIBRARY_ID, SharingServer, diagram_path};

/// The user the server has beside the owner.
pub const MEMBER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";

/// A team id nobody has.
pub const MISSING_TEAM_ID: &str = "0193b8a0-0000-7000-8000-0000000000fe";

/// The name the team has at first.
pub const TEAM_NAME: &str = "Shop";

pub struct TeamServer {
    pub server: SharingServer,
    pub team_id: String,
    pub owner_user_id: String,
}

impl TeamServer {
    pub async fn start(test_name: &str) -> Self {
        let server = SharingServer::start(&format!("team-{test_name}")).await;
        let owner_user_id = server
            .database
            .text(
                "SELECT id FROM users WHERE id <> ? AND role = 'admin'",
                &[MEMBER_USER_ID],
            )
            .await;
        let created = server
            .send(
                Method::POST,
                "/api/teams",
                Some(&json!({ "name": TEAM_NAME }).to_string()),
                Some(&server.owner_token),
            )
            .await;
        assert_eq!(created.status, StatusCode::CREATED);
        let team_id = created.json()["id"]
            .as_str()
            .expect("a team has an id")
            .to_owned();
        Self {
            server,
            team_id,
            owner_user_id,
        }
    }

    pub async fn change(&self, sql: &'static str, values: &[&str]) {
        self.server.database.execute(sql, values).await;
    }

    /// Stores a user who never signs in, with this role in the team.
    pub async fn add_person(&self, user_id: &str, email: &str, role: &str) {
        self.change(
            "INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at) \
             VALUES (?, 'Mary Shaw', ?, 'unused', 'member', '2026-12-13T09:30:00Z', \
             '2026-12-13T09:30:00Z')",
            &[user_id, email],
        )
        .await;
        self.set_role(user_id, role).await;
    }

    /// Writes the person's role in the team, whatever it was.
    pub async fn set_role(&self, user_id: &str, role: &str) {
        self.change(
            "DELETE FROM team_members WHERE team_id = ? AND user_id = ?",
            &[&self.team_id, user_id],
        )
        .await;
        self.change(
            "INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)",
            &[&self.team_id, user_id, role],
        )
        .await;
    }

    /// Everybody's id and role, in the order of the ids.
    pub async fn stored_roles(&self) -> Vec<Vec<String>> {
        self.server
            .database
            .text_rows(
                "SELECT user_id, role FROM team_members WHERE team_id = ? ORDER BY user_id",
                &[&self.team_id],
            )
            .await
    }

    pub async fn owner_count(&self) -> usize {
        let roles = self.stored_roles().await;
        roles.iter().filter(|row| row[1] == "owner").count()
    }

    /// Puts the owner's library into the team, where nobody has a grant on it.
    pub async fn move_library_into_team(&self) {
        self.change(
            "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
            &[&self.team_id, LIBRARY_ID],
        )
        .await;
    }

    /// Gives the member this level on a diagram by a direct grant.
    pub async fn grant_to_member(&self, diagram_id: &str, level: &str) {
        self.change(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
            &[diagram_id, MEMBER_USER_ID, level],
        )
        .await;
    }

    /// The team's path with `rest` after it.
    pub fn team_path(&self, rest: &str) -> String {
        format!("/api/teams/{}{rest}", self.team_id)
    }

    pub async fn owner_sends(&self, method: Method, path: &str, body: Option<&str>) -> Answer {
        self.server
            .send(method, path, body, Some(&self.server.owner_token))
            .await
    }

    pub async fn member_sends(&self, method: Method, path: &str, body: Option<&str>) -> Answer {
        self.server
            .send(method, path, body, Some(&self.server.member_token))
            .await
    }

    /// The level the member reads on the library, `None` when it is a missing one to them.
    pub async fn member_level(&self) -> Option<String> {
        let answer = self.member_sends(Method::GET, &diagram_path(), None).await;
        if answer.status == StatusCode::NOT_FOUND {
            return None;
        }
        assert_eq!(answer.status, StatusCode::OK);
        let access = answer.json()["access"].clone();
        Some(access.as_str().expect("access is a level").to_owned())
    }
}

pub fn role_body(role: &str) -> String {
    json!({ "role": role }).to_string()
}
