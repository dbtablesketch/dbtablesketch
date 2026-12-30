//! Who may do what with a proposal (PR-07.1): every route of them in the app with every level, over the
//! real router and a real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).
//! What applying does is in `proposal_applying.rs`.

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::{AccessLevel, LEVEL_TOO_LOW_MESSAGE};
use dbtablesketch_server::features::access::route_rules::{ROUTE_RULES, RightsRow, RouteRule};
use dbtablesketch_server::features::diagrams::service::DIAGRAM_NOT_FOUND_MESSAGE;
use dbtablesketch_server::features::proposals::repository::PROPOSAL_NOT_FOUND_MESSAGE;
use serde_json::json;

use common::diagram_requests::{
    MISSING_DIAGRAM_ID, OTHER_DIAGRAM_ID, RouteServer, example_request,
};
use common::proposal_steps::everything_but_proposals;
use common::sharing_server::{Answer, LIBRARY_ID};

fn proposal_rules() -> Vec<&'static RouteRule> {
    let rules: Vec<_> = ROUTE_RULES
        .iter()
        .filter(|rule| rule.path.starts_with("/proposals"))
        .collect();
    assert!(!rules.is_empty());
    rules
}

fn case_name(rule: &RouteRule, who: &str) -> String {
    format!("{} {} ({:?}), {who}", rule.method, rule.path, rule.row)
}

fn assert_error(answer: &Answer, status: StatusCode, code: &str, message: &str, case: &str) {
    assert_eq!(answer.status, status, "{case}");
    let expected_body = json!({ "error": { "code": code, "message": message } });
    assert_eq!(answer.json(), expected_body, "{case}");
}

// AC: PR-07.1
#[test]
fn pr_07_1_reading_needs_view_ones_own_deletion_comment_and_a_decision_edit() {
    let rows: Vec<_> = proposal_rules()
        .iter()
        .map(|rule| (rule.method.as_str(), rule.path, rule.row.needed_level()))
        .collect();
    for expected_row in [
        ("GET", "/proposals", AccessLevel::View),
        ("GET", "/proposals/{proposal_id}", AccessLevel::View),
        ("DELETE", "/proposals/{proposal_id}", AccessLevel::Comment),
        ("DELETE", "/proposals/{proposal_id}", AccessLevel::Edit),
        ("POST", "/proposals/{proposal_id}/apply", AccessLevel::Edit),
        (
            "POST",
            "/proposals/{proposal_id}/decline",
            AccessLevel::Edit,
        ),
        ("POST", "/proposals/{proposal_id}/reopen", AccessLevel::Edit),
    ] {
        assert!(rows.contains(&expected_row), "{expected_row:?}");
    }
    for (method, path, needed_level) in rows {
        assert!(
            method == "GET" || needed_level >= AccessLevel::Comment,
            "{method} {path} changes something"
        );
    }
}

// AC: PR-07.1
#[tokio::test]
async fn pr_07_1_without_a_session_or_a_level_no_proposal_route_tells_anything() {
    let route_server = RouteServer::start_private("proposals-none").await;
    let database = &route_server.server.database;
    let contents_before = database.contents().await;
    for rule in proposal_rules() {
        let case = case_name(rule, "no level");
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        assert_error(
            &answer,
            StatusCode::NOT_FOUND,
            "not_found",
            DIAGRAM_NOT_FOUND_MESSAGE,
            &case,
        );
        // Status, headers and every byte of the body.
        let missing_answer = route_server.member_sends(rule, MISSING_DIAGRAM_ID).await;
        assert!(answer == missing_answer, "{case}: an unknown diagram");

        let signed_out = route_server.send(rule, LIBRARY_ID, "no-session").await;
        let case = case_name(rule, "no session");
        assert_eq!(signed_out.status, StatusCode::UNAUTHORIZED, "{case}");
        assert_eq!(signed_out.error_code(), "unauthenticated", "{case}");
    }
    assert!(database.contents().await == contents_before);
}

// AC: PR-07.1
#[tokio::test]
async fn pr_07_1_each_level_does_what_its_row_says_and_only_applying_changes_the_diagram() {
    for level in [
        AccessLevel::View,
        AccessLevel::Comment,
        AccessLevel::Edit,
        AccessLevel::Admin,
    ] {
        let who = level.as_str();
        // One server for all: the table deletes one's own proposal and then somebody else's, so what
        // decides about a proposal goes first, and what applies it after that, since it is open again then.
        let route_server = RouteServer::start_private(&format!("proposals-{who}")).await;
        route_server.grant(level).await;
        let database = &route_server.server.database;
        let mut rules = proposal_rules();
        rules.sort_by_key(|rule| (rule.method == Method::DELETE, rule.path.ends_with("/apply")));
        for rule in rules {
            let everything_else = everything_but_proposals(&route_server.server).await;
            let case = case_name(rule, who);
            let contents_before = database.contents().await;
            let answer = route_server.member_sends(rule, LIBRARY_ID).await;
            if level >= rule.row.needed_level() {
                let expected_status = example_request(rule, LIBRARY_ID).allowed_status;
                assert_eq!(answer.status, expected_status, "{case}");
            } else {
                assert_error(
                    &answer,
                    StatusCode::FORBIDDEN,
                    "forbidden",
                    LEVEL_TOO_LOW_MESSAGE,
                    &case,
                );
                assert!(database.contents().await == contents_before, "{case}");
            }
            let is_applied = answer.status.is_success() && rule.path.ends_with("/apply");
            let is_diagram_same =
                everything_but_proposals(&route_server.server).await == everything_else;
            assert_eq!(is_diagram_same, !is_applied, "{case}: the diagram stays");
        }
    }
}

// AC: PR-07.1
#[tokio::test]
async fn pr_07_1_a_proposal_is_missing_under_another_diagram() {
    let route_server = RouteServer::start_private("proposals-elsewhere").await;
    route_server.join_team().await;
    route_server.add_diagram_the_member_administers().await;
    route_server.grant(AccessLevel::Admin).await;
    let database = &route_server.server.database;
    let contents_before = database.contents().await;
    for rule in proposal_rules() {
        let case = case_name(rule, "another diagram");
        let answer = route_server.member_sends(rule, OTHER_DIAGRAM_ID).await;
        if rule.path == "/proposals" {
            assert_eq!(answer.status, StatusCode::OK, "{case}");
            let expected_page = json!({ "proposals": [], "next_after": null, "open_count": 0 });
            assert_eq!(answer.json(), expected_page, "{case}");
            continue;
        }
        assert_error(
            &answer,
            StatusCode::NOT_FOUND,
            "not_found",
            PROPOSAL_NOT_FOUND_MESSAGE,
            &case,
        );
    }
    assert!(database.contents().await == contents_before);
}

// AC: PR-07.1
#[tokio::test]
async fn pr_07_1_a_proposal_of_a_deleted_account_is_nobodys_own() {
    let route_server = RouteServer::start_private("proposals-nobodys").await;
    route_server.grant(AccessLevel::Comment).await;
    let database = &route_server.server.database;
    database
        .execute("UPDATE proposals SET sent_by = NULL", &[])
        .await;
    let own_deletion = proposal_rules()
        .into_iter()
        .find(|rule| rule.method == Method::DELETE && rule.row == RightsRow::Discuss)
        .expect("one's own proposal can be deleted");
    let answer = route_server.member_sends(own_deletion, LIBRARY_ID).await;
    let case = case_name(own_deletion, "a deleted account's");
    assert_error(
        &answer,
        StatusCode::FORBIDDEN,
        "forbidden",
        LEVEL_TOO_LOW_MESSAGE,
        &case,
    );
    let proposal_count = database.count("SELECT COUNT(*) FROM proposals", &[]).await;
    assert_eq!(proposal_count, 2);
}
