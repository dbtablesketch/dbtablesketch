//! The list of the routes that need a session, for the tests that send them without one.

use axum::http::Method;
use dbtablesketch_server::features::access::route_rules::{DIAGRAM_PATH, ROUTE_RULES};
use dbtablesketch_server::features::instance::route_rules::{
    INSTANCE_PATH, INSTANCE_ROUTE_RULES, InstanceRightsRow,
};
use dbtablesketch_server::features::teams::route_rules::{TEAM_PATH, TEAM_ROUTE_RULES};

use super::sharing_server::LIBRARY_ID;
use super::team_server::MEMBER_USER_ID;

/// The API routes that need a signed-in user (SV-04.14). A new route that takes `CurrentUser`
/// joins this list.
pub const SIGNED_IN_API_ROUTES: [(&str, &str); 93] = [
    ("GET", "/api/auth/session"),
    ("POST", "/api/auth/sign-out-everywhere"),
    ("POST", "/api/account/email-confirmation"),
    ("PUT", "/api/account/email-confirmation"),
    ("GET", "/api/account/notifications"),
    ("PUT", "/api/account/notifications"),
    ("PUT", "/api/account/avatar"),
    ("DELETE", "/api/account/avatar"),
    ("GET", "/api/avatars/some-avatar"),
    ("GET", "/api/account/tokens"),
    ("POST", "/api/account/tokens"),
    ("DELETE", "/api/account/tokens/some-token"),
    ("GET", "/api/account/assistant-key"),
    ("PUT", "/api/account/assistant-key"),
    ("DELETE", "/api/account/assistant-key"),
    ("POST", "/api/account/assistant-key/test"),
    ("POST", "/api/auth/oidc/connect"),
    ("POST", "/api/auth/oidc/disconnect"),
    ("POST", "/api/auth/oidc/sign-in-again"),
    ("GET", "/api/folders"),
    ("POST", "/api/folders"),
    ("PATCH", "/api/folders/some-folder"),
    ("DELETE", "/api/folders/some-folder"),
    ("PUT", "/api/diagrams/some-diagram/folder"),
    ("GET", "/api/diagrams/some-diagram/place"),
    ("PUT", "/api/diagrams/some-diagram/place"),
    ("GET", "/api/diagrams/some-diagram/live"),
    ("POST", "/api/diagrams/some-diagram/embed-tokens"),
    ("GET", "/api/diagrams/some-diagram/discussions"),
    ("GET", "/api/diagrams/some-diagram/discussions/summary"),
    ("GET", "/api/diagrams/some-diagram/discussions/people"),
    ("PUT", "/api/diagrams/some-diagram/discussions/read"),
    ("GET", "/api/diagrams/some-diagram/discussions/some-thread"),
    (
        "PUT",
        "/api/diagrams/some-diagram/discussions/some-thread/read",
    ),
    ("POST", "/api/diagrams/some-diagram/discussions"),
    (
        "POST",
        "/api/diagrams/some-diagram/discussions/some-thread/messages",
    ),
    (
        "PUT",
        "/api/diagrams/some-diagram/discussions/some-thread/status",
    ),
    (
        "PUT",
        "/api/diagrams/some-diagram/discussions/some-thread/anchor",
    ),
    (
        "PUT",
        "/api/diagrams/some-diagram/discussions/some-thread/messages/some-message",
    ),
    (
        "DELETE",
        "/api/diagrams/some-diagram/discussions/some-thread/messages/some-message",
    ),
    (
        "DELETE",
        "/api/diagrams/some-diagram/discussions/some-thread",
    ),
    ("GET", "/api/diagrams/some-diagram/proposals"),
    ("GET", "/api/diagrams/some-diagram/proposals/some-proposal"),
    (
        "DELETE",
        "/api/diagrams/some-diagram/proposals/some-proposal",
    ),
    (
        "POST",
        "/api/diagrams/some-diagram/proposals/some-proposal/apply",
    ),
    (
        "POST",
        "/api/diagrams/some-diagram/proposals/some-proposal/decline",
    ),
    (
        "POST",
        "/api/diagrams/some-diagram/proposals/some-proposal/reopen",
    ),
    ("POST", "/api/diagrams/some-diagram/assistant/answers"),
    ("POST", "/api/diagrams/some-diagram/versions"),
    ("GET", "/api/diagrams/some-diagram/versions"),
    ("GET", "/api/diagrams/some-diagram/versions/some-version"),
    ("DELETE", "/api/diagrams/some-diagram/versions/some-version"),
    ("POST", "/api/teams"),
    ("GET", "/api/teams"),
    ("GET", "/api/teams/some-team"),
    ("PATCH", "/api/teams/some-team"),
    ("DELETE", "/api/teams/some-team"),
    ("GET", "/api/teams/some-team/members"),
    ("DELETE", "/api/teams/some-team/members/me"),
    ("PATCH", "/api/teams/some-team/members/some-user"),
    ("DELETE", "/api/teams/some-team/members/some-user"),
    ("GET", "/api/teams/some-team/groups"),
    ("POST", "/api/teams/some-team/groups"),
    ("PATCH", "/api/teams/some-team/groups/some-group"),
    ("DELETE", "/api/teams/some-team/groups/some-group"),
    (
        "PUT",
        "/api/teams/some-team/groups/some-group/members/some-user",
    ),
    (
        "DELETE",
        "/api/teams/some-team/groups/some-group/members/some-user",
    ),
    ("GET", "/api/teams/some-team/folders"),
    ("POST", "/api/teams/some-team/folders"),
    ("PATCH", "/api/teams/some-team/folders/some-folder"),
    ("DELETE", "/api/teams/some-team/folders/some-folder"),
    ("GET", "/api/teams/some-team/invitations"),
    ("POST", "/api/teams/some-team/invitations"),
    ("DELETE", "/api/teams/some-team/invitations/some-invitation"),
    (
        "POST",
        "/api/teams/some-team/invitations/some-invitation/send-again",
    ),
    ("GET", "/api/teams/some-team/tokens"),
    ("DELETE", "/api/teams/some-team/tokens/some-token"),
    ("GET", "/api/teams/some-team/audit"),
    ("GET", "/api/teams/some-team/audit/people"),
    ("GET", "/api/teams/some-team/audit/export"),
    ("GET", "/api/instance/audit"),
    ("GET", "/api/instance/audit/people"),
    ("GET", "/api/instance/audit/export"),
    ("POST", "/api/invitations/accept"),
    ("GET", "/api/diagrams/some-diagram/access"),
    ("DELETE", "/api/diagrams/some-diagram/access/me"),
    ("PUT", "/api/diagrams/some-diagram/access/users/some-user"),
    (
        "DELETE",
        "/api/diagrams/some-diagram/access/users/some-user",
    ),
    ("PUT", "/api/diagrams/some-diagram/access/groups/some-group"),
    (
        "DELETE",
        "/api/diagrams/some-diagram/access/groups/some-group",
    ),
    ("POST", "/api/diagrams/some-diagram/invitations"),
    (
        "DELETE",
        "/api/diagrams/some-diagram/invitations/some-invitation",
    ),
    (
        "POST",
        "/api/diagrams/some-diagram/invitations/some-invitation/send-again",
    ),
];

/// Every request of `/api` that needs a signed-in user, from the router's own tables and the list
/// above, for the library and this team. A new path parameter needs its value here.
pub fn every_signed_in_request(team_id: &str) -> Vec<(Method, String)> {
    let mut requests: Vec<(Method, String)> = Vec::new();
    for rule in ROUTE_RULES {
        let path = format!("/api{DIAGRAM_PATH}{}", rule.path);
        requests.push((rule.method.clone(), path));
    }
    for rule in TEAM_ROUTE_RULES {
        let path = format!("/api{TEAM_PATH}{}", rule.path);
        requests.push((rule.method.clone(), path));
    }
    for rule in INSTANCE_ROUTE_RULES {
        if rule.row != InstanceRightsRow::Anyone {
            let path = format!("/api{INSTANCE_PATH}{}", rule.path);
            requests.push((rule.method.clone(), path));
        }
    }
    let other_routes = [
        ("GET", "/api/diagrams"),
        ("POST", "/api/diagrams"),
        ("PATCH", "/api/account"),
        ("DELETE", "/api/account"),
        ("POST", "/api/account/password"),
    ];
    for (method, path) in SIGNED_IN_API_ROUTES.into_iter().chain(other_routes) {
        let method = method.parse().expect("the method is valid");
        requests.push((method, path.to_owned()));
    }
    for (_, path) in &mut requests {
        *path = path
            .replace("{diagram_id}", LIBRARY_ID)
            .replace("{team_id}", team_id)
            .replace("{user_id}", MEMBER_USER_ID)
            .replace("{version_id}", "some-version")
            .replace("{thread_id}", "some-thread")
            .replace("{message_id}", "some-message")
            .replace("{proposal_id}", "some-proposal")
            .replace("{group_id}", "some-group")
            .replace("{folder_id}", "some-folder")
            .replace("{invitation_id}", "some-invitation")
            .replace("{token_id}", "some-token");
        assert!(!path.contains('{'), "fill in every id of {path}");
    }
    requests
}
