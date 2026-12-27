//! Every route below one diagram, sent with each of the five levels (TM-03.1) and by people who have
//! no part in the diagram (TM-03.7), over the real router and a real database (SQLite, or PostgreSQL
//! when `DBTABLESKETCH_TEST_DATABASE_URL` is set). The routes come from the router's own table,
//! `ROUTE_RULES`; a line there without a request here fails every test of this file.

mod common;

use axum::http::StatusCode;
use dbtablesketch_server::features::access::level::{AccessLevel, LEVEL_TOO_LOW_MESSAGE};
use dbtablesketch_server::features::access::route_rules::{
    DIAGRAM_PATH, ROUTE_RULES, RightsRow, RouteRule,
};
use dbtablesketch_server::features::diagrams::service::DIAGRAM_NOT_FOUND_MESSAGE;
use serde_json::json;

use common::diagram_requests::{MISSING_DIAGRAM_ID, RouteServer, example_request};
use common::sharing_server::LIBRARY_ID;
use common::team_server::MEMBER_USER_ID;

/// The member's request is refused and leaves every table as it was.
async fn assert_refused_without_a_change(
    route_server: &RouteServer,
    rule: &RouteRule,
    level: Option<AccessLevel>,
) {
    let case = case_name(rule, level);
    let contents_before = route_server.server.database.contents().await;

    let answer = route_server.member_sends(rule, LIBRARY_ID).await;

    if level.is_some() {
        assert_eq!(answer.status, StatusCode::FORBIDDEN, "{case}");
        assert_eq!(
            answer.json(),
            json!({ "error": { "code": "forbidden", "message": LEVEL_TOO_LOW_MESSAGE } }),
            "{case}"
        );
    } else {
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{case}");
        assert_eq!(
            answer.json(),
            json!({ "error": { "code": "not_found", "message": DIAGRAM_NOT_FOUND_MESSAGE } }),
            "{case}"
        );
        // Status, headers and every byte of the body.
        let missing_answer = route_server.member_sends(rule, MISSING_DIAGRAM_ID).await;
        assert_eq!(answer, missing_answer, "{case}");
    }
    let contents_after = route_server.server.database.contents().await;
    for (table_name, rows_before) in &contents_before {
        assert!(
            contents_after.get(table_name) == Some(rows_before),
            "{case} changed the table {table_name}"
        );
    }
}

fn case_name(rule: &RouteRule, level: Option<AccessLevel>) -> String {
    let level_name = level.map_or("no level", AccessLevel::as_str);
    format!(
        "{} {DIAGRAM_PATH}{} ({:?}) with {level_name}",
        rule.method, rule.path, rule.row
    )
}

/// Sends every line of the table with this level: refused below the row's level, done from it on.
/// Refused requests share a server, since they change nothing; each other one has its own.
async fn check_every_route_with(level: AccessLevel) {
    let refusing_server = RouteServer::start_public(&format!("{}-refused", level.as_str())).await;
    refusing_server.grant(level).await;
    for rule in ROUTE_RULES {
        if level < rule.row.needed_level() {
            assert_refused_without_a_change(&refusing_server, rule, Some(level)).await;
            continue;
        }
        let allowing_server =
            RouteServer::start_public(&format!("{}-allowed", level.as_str())).await;
        allowing_server.grant(level).await;
        let answer = allowing_server.member_sends(rule, LIBRARY_ID).await;
        assert_eq!(
            answer.status,
            example_request(rule, LIBRARY_ID).allowed_status,
            "{}",
            case_name(rule, Some(level))
        );
    }
}

/// Every line of the table answers the member as a diagram that does not exist.
async fn check_every_route_is_missing_on(route_server: &RouteServer) {
    for rule in ROUTE_RULES {
        assert_refused_without_a_change(route_server, rule, None).await;
    }
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_without_a_level_every_route_answers_as_for_an_unknown_id() {
    let route_server = RouteServer::start_private("none").await;
    check_every_route_is_missing_on(&route_server).await;
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_with_view_every_route_answers_as_its_row_says() {
    check_every_route_with(AccessLevel::View).await;
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_with_comment_every_route_answers_as_its_row_says() {
    check_every_route_with(AccessLevel::Comment).await;
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_with_edit_every_route_answers_as_its_row_says() {
    check_every_route_with(AccessLevel::Edit).await;
}

// AC: TM-03.1
#[tokio::test]
async fn tm_03_1_with_admin_every_route_answers_as_its_row_says() {
    check_every_route_with(AccessLevel::Admin).await;
}

// AC: TM-07.2
#[tokio::test]
async fn tm_07_2_a_member_with_an_admin_grant_does_all_of_row_a4_on_that_diagram() {
    for rule in ROUTE_RULES {
        if rule.row != RightsRow::Administer {
            continue;
        }
        let route_server = RouteServer::start_public("member-admin").await;
        route_server.join_team().await;
        route_server.grant(AccessLevel::Admin).await;
        let answer = route_server.member_sends(rule, LIBRARY_ID).await;
        assert_eq!(
            answer.status,
            example_request(rule, LIBRARY_ID).allowed_status,
            "{}",
            case_name(rule, Some(AccessLevel::Admin))
        );
    }
}

// AC: TM-07.2
#[tokio::test]
async fn tm_07_2_admin_on_one_diagram_changes_nothing_on_another_the_member_can_view() {
    let route_server = RouteServer::start_public("another-diagram").await;
    route_server.join_team().await;
    route_server.add_diagram_the_member_administers().await;
    route_server.grant(AccessLevel::View).await;
    for rule in ROUTE_RULES {
        if [RightsRow::Change, RightsRow::Administer].contains(&rule.row) {
            assert_refused_without_a_change(&route_server, rule, Some(AccessLevel::View)).await;
        }
    }
}

// AC: TM-03.7
#[tokio::test]
async fn tm_03_7_the_instance_admin_without_a_part_in_a_diagram_finds_it_on_no_route() {
    let route_server = RouteServer::start_private("instance-admin").await;
    route_server
        .server
        .database
        .execute(
            "UPDATE users SET role = 'admin' WHERE id = ?",
            &[MEMBER_USER_ID],
        )
        .await;
    check_every_route_is_missing_on(&route_server).await;
}

// AC: TM-03.7
#[tokio::test]
async fn tm_03_7_a_public_diagram_is_missing_on_every_route_to_a_signed_in_stranger() {
    let route_server = RouteServer::start_public("public-stranger").await;
    check_every_route_is_missing_on(&route_server).await;
}

#[tokio::test]
async fn the_comparison_of_the_whole_database_sees_one_changed_column() {
    let route_server = RouteServer::start_private("comparison").await;
    let database = &route_server.server.database;
    let contents_before = database.contents().await;
    assert_eq!(contents_before["diagram_versions"].len(), 2);
    assert_eq!(database.contents().await, contents_before);

    database
        .execute(
            "UPDATE diagram_versions SET note = 'Changed' WHERE id = ?",
            &[&route_server.owners_version_id],
        )
        .await;

    let contents_after = database.contents().await;
    let changed_tables: Vec<&String> = contents_before
        .keys()
        .filter(|table_name| contents_after[*table_name] != contents_before[*table_name])
        .collect();
    assert_eq!(changed_tables, ["diagram_versions"]);
}
