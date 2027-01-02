//! Whose proposal it is and who decides about it: no API token does (PR-07.2), and one stays when its
//! sender is gone (PR-07.5). Over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a token.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::api::route_rules::{
    DIAGRAM_PROPOSALS_PATH, PROPOSAL_PATH, V1_ROUTE_RULES,
};
use dbtablesketch_server::features::api_tokens::api_token::ApiTokenScope;
use dbtablesketch_server::features::mcp::tool_list::tool_definitions;
use serde_json::{Value, json};

use common::diagram_requests::RouteServer;
use common::discussion_steps::{grant_member, numbered_id};
use common::proposal_steps::{
    apply_body, declined, digest_on, ids_of, proposal_rules, read_proposals, send_apply,
    send_delete, send_reopen,
};
use common::sharing_server::{LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, SharingServer};
use common::team_server::{MEMBER_USER_ID, grant_path};
use common::user_requests::send_suspension;
use common::v1_proposals::{
    EXAMPLE_PROPOSAL_ID, STORED_PATCH, add_example_proposal, add_proposal_sent_by, proposal_path,
};
use common::v1_requests::{make_api_token, v1_get, v1_request_with_body};

/// The rows of the diagram and its proposals, which no token may change.
async fn diagram_and_proposals(server: &SharingServer) -> Vec<Vec<String>> {
    let mut contents = server.database.contents().await;
    [
        "diagrams",
        "diagram_documents",
        "diagram_batches",
        "diagram_versions",
        "proposals",
    ]
    .map(|table_name| contents.remove(table_name).expect("the table is there"))
    .to_vec()
}

// AC: PR-07.2
#[tokio::test]
async fn pr_07_2_no_token_applies_declines_reopens_or_deletes() {
    let route_server = RouteServer::start_private("proposals-tokens").await;
    let server = &route_server.server;
    let deciding_rules: Vec<_> = proposal_rules()
        .into_iter()
        .filter(|rule| rule.method != Method::GET)
        .collect();
    for (method, path) in [
        (Method::POST, "/proposals/{proposal_id}/apply"),
        (Method::POST, "/proposals/{proposal_id}/decline"),
        (Method::POST, "/proposals/{proposal_id}/reopen"),
        (Method::DELETE, "/proposals/{proposal_id}"),
    ] {
        let is_there = deciding_rules
            .iter()
            .any(|rule| rule.method == method && rule.path == path);
        assert!(is_there, "{method} {path}");
    }
    let before = diagram_and_proposals(server).await;
    for scope in ["read", "read_write"] {
        // The owner of the diagram's team, who has admin on it and may do each of these signed in.
        let team_id = Some(RouteServer::TEAM_ID);
        let made = make_api_token(server, &server.owner_token, team_id, scope).await;
        let read = v1_get(server, "/v1/diagrams", Some(&made.token)).await;
        assert_eq!(read.status, StatusCode::OK, "{scope}: the token works");
        for rule in &deciding_rules {
            let case = format!("{} {}, {scope}", rule.method, rule.path);
            let answer = route_server
                .send_with_api_token(rule, LIBRARY_ID, &made.token)
                .await;
            assert_eq!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
            assert_eq!(answer.error_code(), "unauthenticated", "{case}");
        }
    }
    assert!(diagram_and_proposals(server).await == before);
}

// AC: PR-07.2
#[test]
fn pr_07_2_the_table_of_v1_only_sends_and_reads_proposals() {
    let proposal_routes: Vec<_> = V1_ROUTE_RULES
        .iter()
        .filter(|rule| rule.path.contains("proposal"))
        .map(|rule| (rule.method.as_str(), rule.path))
        .collect();
    assert_eq!(
        proposal_routes,
        [("POST", DIAGRAM_PROPOSALS_PATH), ("GET", PROPOSAL_PATH)],
        "a program sends proposals and reads them, and a person decides"
    );
}

// AC: PR-07.2, MC-04.6
#[test]
fn pr_07_2_the_tools_of_mcp_only_send_and_read_proposals() {
    let proposal_tools: Vec<_> = tool_definitions()
        .iter()
        .filter(|definition| definition.name.contains("propos"))
        .map(|definition| (definition.name.as_str(), definition.scope))
        .collect();
    assert_eq!(
        proposal_tools,
        [
            ("get_proposal_status", ApiTokenScope::Read),
            ("propose_diagram_changes", ApiTokenScope::ReadWrite),
        ],
        "an agent sends proposals and reads them, and a person decides"
    );
    let writing_tools: Vec<_> = tool_definitions()
        .iter()
        .filter(|definition| definition.scope == ApiTokenScope::ReadWrite)
        .map(|definition| definition.name.as_str())
        .collect();
    assert_eq!(writing_tools, ["create_diagram", "propose_diagram_changes"]);
}

// AC: PR-07.2
#[tokio::test]
async fn pr_07_2_v1_and_mcp_have_no_such_route_for_the_token_that_sent_it() {
    let server = SharingServer::start("proposals-v1-decisions").await;
    add_example_proposal(&server).await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let before = diagram_and_proposals(&server).await;
    let one_proposal = proposal_path(EXAMPLE_PROPOSAL_ID);
    let below_the_diagram = format!("/v1/diagrams/{LIBRARY_ID}/proposals/{EXAMPLE_PROPOSAL_ID}");
    let below_mcp = format!("/mcp/proposals/{EXAMPLE_PROPOSAL_ID}");
    for path in [one_proposal, below_the_diagram, below_mcp] {
        for (method, rest) in [
            (Method::POST, "/apply"),
            (Method::POST, "/decline"),
            (Method::POST, "/reopen"),
            (Method::DELETE, ""),
            (Method::PUT, ""),
            (Method::PATCH, ""),
        ] {
            let case = format!("{method} {path}{rest}");
            let request = v1_request_with_body(
                method,
                &format!("{path}{rest}"),
                Some(&made.token),
                "{}".to_owned(),
            );
            let answer = server.send_request(request).await;
            assert!(
                [StatusCode::NOT_FOUND, StatusCode::METHOD_NOT_ALLOWED].contains(&answer.status),
                "{case}: {}",
                answer.status
            );
        }
    }
    assert!(diagram_and_proposals(&server).await == before);
}

/// How somebody who sent proposals goes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum SenderGoes {
    LosesAccess,
    IsSuspended,
    IsDeleted,
}

impl SenderGoes {
    /// Lets the member go, by a request of the owner's.
    async fn happen(self, server: &SharingServer) {
        let owner_token = Some(server.owner_token.as_str());
        let answer = match self {
            Self::LosesAccess => {
                let path = grant_path(&format!("users/{MEMBER_USER_ID}"));
                server.send(Method::DELETE, &path, None, owner_token).await
            }
            Self::IsSuspended => {
                send_suspension(server, Method::PUT, MEMBER_USER_ID, &server.owner_token).await
            }
            Self::IsDeleted => {
                let path = format!("/api/instance/users/{MEMBER_USER_ID}");
                let body = json!({ "confirmation": MEMBER_EMAIL }).to_string();
                server
                    .send(Method::DELETE, &path, Some(&body), owner_token)
                    .await
            }
        };
        assert!(answer.status.is_success(), "{self:?}: {}", answer.status);
    }

    /// What the sender's own request about the proposals answers afterwards.
    fn status_for_sender(self) -> StatusCode {
        match self {
            Self::LosesAccess => StatusCode::NOT_FOUND,
            Self::IsSuspended | Self::IsDeleted => StatusCode::UNAUTHORIZED,
        }
    }
}

// AC: PR-07.5
#[tokio::test]
async fn pr_07_5_a_proposal_stays_when_its_sender_goes_and_people_with_edit_decide() {
    for goes in [
        SenderGoes::LosesAccess,
        SenderGoes::IsSuspended,
        SenderGoes::IsDeleted,
    ] {
        let server = SharingServer::start("proposals-sender").await;
        grant_member(&server, LIBRARY_ID, AccessLevel::Comment).await;
        let ids = [1, 2, 3].map(numbered_id);
        for proposal_id in &ids {
            add_proposal_sent_by(&server, proposal_id, MEMBER_USER_ID).await;
        }
        let owner_token = &server.owner_token;
        let page_before = read_proposals(&server, owner_token, "").await;
        let sender = json!({ "id": MEMBER_USER_ID, "name": "Grace Hopper", "avatar_id": null });
        assert_eq!(page_before["proposals"][0]["sent_by"], sender);

        goes.happen(&server).await;

        // All of it is as it was, but for the name of a deleted account.
        let mut expected_page = page_before;
        if goes == SenderGoes::IsDeleted {
            for proposal in expected_page["proposals"].as_array_mut().expect("a list") {
                proposal["sent_by"] = Value::Null;
            }
        }
        let page = read_proposals(&server, owner_token, "").await;
        assert_eq!(page, expected_page, "{goes:?}");
        let refused = send_delete(&server, &server.member_token, &ids[0]).await;
        assert_eq!(refused.status, goes.status_for_sender(), "{goes:?}");

        declined(&server, owner_token, &ids[0], "Not now.").await;
        let reopened = send_reopen(&server, owner_token, &ids[0]).await;
        assert_eq!(reopened.status, StatusCode::OK, "{goes:?}");
        let deleted = send_delete(&server, owner_token, &ids[1]).await;
        assert_eq!(deleted.status, StatusCode::NO_CONTENT, "{goes:?}");
        let digest = digest_on(LIBRARY_DOCUMENT, STORED_PATCH);
        let body = apply_body(&numbered_id(0xe1), &digest);
        let applied = send_apply(&server, owner_token, &ids[0], &body).await;
        assert_eq!(applied.status, StatusCode::OK, "{goes:?}");
        let open = read_proposals(&server, owner_token, "").await;
        assert_eq!(ids_of(&open), [&ids[2]], "{goes:?}");
        let closed = read_proposals(&server, owner_token, "?state=closed").await;
        assert_eq!(ids_of(&closed), [&ids[0]], "{goes:?}");
    }
}
