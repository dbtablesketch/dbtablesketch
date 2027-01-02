//! A request for every line of the team's table of routes, and the server they are sent to: a team with
//! two owners, a member in a group, an empty group, a folder, a pending invitation
//! and a colleague's API token.

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::teams::route_rules::{TEAM_PATH, TeamRightsRow, TeamRouteRule};
use serde_json::json;

use super::sharing_server::Answer;
use super::team_server::{TEAM_NAME, TeamServer, role_body};

/// Another member of the team, whom the requests of row B5 are about.
pub const COLLEAGUE_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";

/// A second owner, whom the requests of row B6 are about.
pub const SECOND_OWNER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000004";

/// A group of the team with the colleague in it.
pub const EDITORS_GROUP_ID: &str = "editors";

/// A group of the team without members, so a refused request to join it can be seen to do nothing.
pub const EMPTY_GROUP_ID: &str = "empty";

/// A folder of the team.
pub const FOLDER_ID: &str = "drafts";

/// A pending invitation to the team, so a refused request to revoke it can be seen to do nothing.
pub const INVITATION_ID: &str = "pending";

/// The colleague's API token that opens the team.
pub const TOKEN_ID: &str = "script";

/// What is stored of that token.
pub const TOKEN_HASH: &str = "hash-of-the-api-token";

/// A value of the provider's claim whose people the team takes as admins.
pub const CLAIM_VALUE: &str = "/staff/leads";

/// A valid body for a line of the table and what it answers whoever may send it. A new line needs
/// one here.
pub fn example_request(rule: &TeamRouteRule) -> (Option<String>, StatusCode) {
    match (rule.method.as_str(), rule.path) {
        (
            "GET",
            "" | "/members" | "/claim-values" | "/groups" | "/folders" | "/invitations" | "/tokens"
            | "/audit" | "/audit/people" | "/audit/export",
        ) => (None, StatusCode::OK),
        ("PATCH", "") => (
            Some(json!({ "name": "Renamed" }).to_string()),
            StatusCode::OK,
        ),
        ("DELETE", "") => (
            Some(json!({ "confirmation": TEAM_NAME }).to_string()),
            StatusCode::NO_CONTENT,
        ),
        ("PATCH", "/members/{user_id}") => (Some(role_body("admin")), StatusCode::OK),
        ("DELETE", "/members/me" | "/members/{user_id}") => (None, StatusCode::NO_CONTENT),
        ("POST", "/claim-values") => (
            Some(json!({ "value": "designers", "role": "member" }).to_string()),
            StatusCode::CREATED,
        ),
        ("DELETE", "/claim-values") => (
            Some(json!({ "value": CLAIM_VALUE }).to_string()),
            StatusCode::NO_CONTENT,
        ),
        ("POST", "/groups") => (
            Some(json!({ "name": "Reviewers", "default_level": "comment" }).to_string()),
            StatusCode::CREATED,
        ),
        ("PATCH", "/groups/{group_id}") => (
            Some(json!({ "name": "Writers", "default_level": null }).to_string()),
            StatusCode::OK,
        ),
        ("DELETE", "/groups/{group_id}")
        | ("PUT" | "DELETE", "/groups/{group_id}/members/{user_id}") => {
            (None, StatusCode::NO_CONTENT)
        }
        ("POST", "/folders") => (
            Some(json!({ "name": "Archive" }).to_string()),
            StatusCode::CREATED,
        ),
        ("PATCH", "/folders/{folder_id}") => (
            Some(json!({ "name": "Finished" }).to_string()),
            StatusCode::OK,
        ),
        ("DELETE", "/folders/{folder_id}") => (None, StatusCode::NO_CONTENT),
        ("POST", "/invitations") => (
            Some(json!({ "email": "new@example.com", "role": "member" }).to_string()),
            StatusCode::CREATED,
        ),
        ("POST", "/invitations/{invitation_id}/send-again") => (None, StatusCode::OK),
        ("DELETE", "/invitations/{invitation_id}" | "/tokens/{token_id}") => {
            (None, StatusCode::NO_CONTENT)
        }
        (method, path) => panic!("add a request for {method} {TEAM_PATH}{path} to this test"),
    }
}

pub async fn start_with_colleagues(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(&format!("routes-{test_name}")).await;
    team_server
        .add_person(COLLEAGUE_USER_ID, "mary@example.com", "member")
        .await;
    team_server
        .add_person(SECOND_OWNER_USER_ID, "shaw@example.com", "owner")
        .await;
    for (group_id, name) in [(EDITORS_GROUP_ID, "Editors"), (EMPTY_GROUP_ID, "Empty")] {
        team_server
            .change(
                "INSERT INTO user_groups (id, team_id, name, default_level, is_everyone) \
                 VALUES (?, ?, ?, 'edit', FALSE)",
                &[group_id, &team_server.team_id, name],
            )
            .await;
    }
    team_server
        .change(
            "INSERT INTO user_group_members (group_id, user_id) VALUES (?, ?)",
            &[EDITORS_GROUP_ID, COLLEAGUE_USER_ID],
        )
        .await;
    team_server
        .change(
            "INSERT INTO folders (id, team_id, name) VALUES (?, ?, 'Drafts')",
            &[FOLDER_ID, &team_server.team_id],
        )
        .await;
    team_server
        .change(
            "INSERT INTO invitations (id, token_hash, email, invited_by, expires_at, team_id, role) \
             VALUES (?, 'hash', 'invited@example.com', ?, '2026-12-20T09:30:00Z', ?, 'member')",
            &[
                INVITATION_ID,
                &team_server.owner_user_id,
                &team_server.team_id,
            ],
        )
        .await;
    team_server
        .change(
            "INSERT INTO api_tokens (id, token_hash, last_characters, name, user_id, team_id, \
             scope, created_at, expires_at) VALUES (?, ?, '1a2b', 'Schema script', ?, ?, 'read', \
             '2026-12-13T09:30:00Z', '2027-03-13T09:30:00Z')",
            &[
                TOKEN_ID,
                TOKEN_HASH,
                COLLEAGUE_USER_ID,
                &team_server.team_id,
            ],
        )
        .await;
    // Without a claim named by the instance admin its routes are missing.
    let single_sign_on = json!({
        "issuer": "https://id.example.com",
        "client_id": "diagrams",
        "sso_groups_claim": "groups",
    });
    team_server
        .change(
            "INSERT INTO instance_settings (key, value, updated_at) \
             VALUES ('single_sign_on', ?, '2026-12-13T09:30:00Z')",
            &[&single_sign_on.to_string()],
        )
        .await;
    team_server
        .change(
            "INSERT INTO team_claim_values (team_id, value, role) VALUES (?, ?, 'admin')",
            &[&team_server.team_id, CLAIM_VALUE],
        )
        .await;
    team_server
}

/// The member's request for this line of the table on this team.
pub async fn member_sends(team_server: &TeamServer, rule: &TeamRouteRule, team_id: &str) -> Answer {
    let concerned_user_id = if rule.row == TeamRightsRow::ManageOwners {
        SECOND_OWNER_USER_ID
    } else {
        COLLEAGUE_USER_ID
    };
    let group_id = if rule.method == Method::PUT {
        EMPTY_GROUP_ID
    } else {
        EDITORS_GROUP_ID
    };
    let path = format!("/api{TEAM_PATH}{}", rule.path)
        .replace("{team_id}", team_id)
        .replace("{group_id}", group_id)
        .replace("{folder_id}", FOLDER_ID)
        .replace("{invitation_id}", INVITATION_ID)
        .replace("{token_id}", TOKEN_ID)
        .replace("{user_id}", concerned_user_id);
    assert!(!path.contains('{'), "fill in every id of {path}");
    let (body, _) = example_request(rule);
    team_server
        .member_sends(rule.method.clone(), &path, body.as_deref())
        .await
}
