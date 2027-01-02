//! A server with a team, for the team tests: its owner, who is the owner of the sharing server, and
//! another signed-in user, whose role in the team each test decides.

use std::time::Duration;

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

    /// Stores a user who never signs in and has this level on the library as a guest: no role in the
    /// team, only a grant.
    pub async fn add_guest(&self, user_id: &str, email: &str, level: &str) {
        self.add_person(user_id, email, "member").await;
        self.change(
            "DELETE FROM team_members WHERE team_id = ? AND user_id = ?",
            &[&self.team_id, user_id],
        )
        .await;
        self.change(
            "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
            &[LIBRARY_ID, user_id, level],
        )
        .await;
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

    /// Makes a user group through the API as the owner, with this default level or none, and answers
    /// its id.
    pub async fn create_group(&self, name: &str, default_level: Option<&str>) -> String {
        let body = json!({ "name": name, "default_level": default_level }).to_string();
        let created = self
            .owner_sends(Method::POST, &self.team_path("/groups"), Some(&body))
            .await;
        assert_eq!(created.status, StatusCode::CREATED, "{name}");
        created.json()["id"]
            .as_str()
            .expect("a group has an id")
            .to_owned()
    }

    /// Puts a person into a group through the API as the owner.
    pub async fn join_group(&self, group_id: &str, user_id: &str) {
        let answer = self
            .owner_sends(
                Method::PUT,
                &self.team_path(&format!("/groups/{group_id}/members/{user_id}")),
                None,
            )
            .await;
        assert_eq!(answer.status, StatusCode::NO_CONTENT);
    }

    /// Gives a person (`users/{id}`) or a group (`groups/{id}`) this level on the library through
    /// the API as the owner.
    pub async fn owner_grants(&self, grantee_path: &str, level: &str) -> Answer {
        self.owner_sends(
            Method::PUT,
            &grant_path(grantee_path),
            Some(&level_body(level)),
        )
        .await
    }

    /// Sends a removal of the member and a request of the owner that gives them something while
    /// another transaction holds the team, so both have started before either can go on. The
    /// removal starts a moment earlier when `is_removal_first`, otherwise the other one does. Answers the statuses of the removal and of the other
    /// request.
    pub async fn remove_member_during(
        &self,
        is_removal_first: bool,
        path: &str,
        body: Option<&str>,
    ) -> [StatusCode; 2] {
        let holding = self
            .server
            .database
            .execute_uncommitted(
                "UPDATE teams SET name = name WHERE id = ?",
                &[&self.team_id],
            )
            .await;
        let head_start = Duration::from_millis(100);
        let (removal_delay, giving_delay) = if is_removal_first {
            (Duration::ZERO, head_start)
        } else {
            (head_start, Duration::ZERO)
        };
        let removal_path = self.team_path(&format!("/members/{MEMBER_USER_ID}"));
        let removal = async {
            tokio::time::sleep(removal_delay).await;
            self.owner_sends(Method::DELETE, &removal_path, None).await
        };
        let giving = async {
            tokio::time::sleep(giving_delay).await;
            self.owner_sends(Method::PUT, path, body).await
        };
        let let_go_later = async {
            tokio::time::sleep(Duration::from_millis(400)).await;
            holding.commit().await;
        };
        let (removed, given, ()) = tokio::join!(removal, giving, let_go_later);
        [removed.status, given.status]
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

    /// The id of the group Everyone, which the team has from the start.
    pub async fn everyone_group_id(&self) -> String {
        self.server
            .database
            .text(
                "SELECT id FROM user_groups WHERE team_id = ? AND is_everyone",
                &[&self.team_id],
            )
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

pub fn level_body(level: &str) -> String {
    json!({ "level": level }).to_string()
}

/// The path of a grant on the library, for `users/{id}` or `groups/{id}`.
pub fn grant_path(grantee_path: &str) -> String {
    format!("{}/access/{grantee_path}", diagram_path())
}

pub fn role_body(role: &str) -> String {
    json!({ "role": role }).to_string()
}
