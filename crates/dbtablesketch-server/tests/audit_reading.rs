//! Who reads the audit log and what it tells them (SV-12.4 to SV-12.7), over the real router and a real
//! database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::route_rules::ROUTE_RULES;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::instance::route_rules::INSTANCE_ROUTE_RULES;
use dbtablesketch_server::features::teams::role::TEAM_NOT_FOUND_MESSAGE;
use dbtablesketch_server::features::teams::route_rules::TEAM_ROUTE_RULES;
use serde_json::{Value, json};
use time::Duration;

use common::audit_log::{
    clear_audit_events, event_of_kind, insert_events, inserted_event_id, stored_events,
};
use common::sharing_server::{LIBRARY_ID, MEMBER_EMAIL, OWNER_NAME, diagram_path};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TEAM_NAME, TeamServer};
use common::{fixed_now, valid_password};

const INSTANCE_LOG_PATH: &str = "/api/instance/audit";

/// The name of the member.
const MEMBER_NAME: &str = "Grace Hopper";

/// What is below the path of a log.
const LOG_PATHS: [&str; 3] = ["", "/people", "/export"];

/// The owner's answer to a request that succeeds.
async fn owner_reads(team_server: &TeamServer, path: &str) -> Value {
    let answer = team_server.owner_sends(Method::GET, path, None).await;
    // The path can hold a person's id, which no message prints.
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

/// The owner's request that changes something and succeeds.
async fn owner_changes(team_server: &TeamServer, method: Method, path: &str, body: Value) {
    let answer = team_server
        .owner_sends(method, path, Some(&body.to_string()))
        .await;
    assert!(answer.status.is_success(), "{path}: {}", answer.status);
}

fn event_ids(page: &Value) -> Vec<String> {
    page["events"]
        .as_array()
        .expect("the page has events")
        .iter()
        .map(|event| event["id"].as_str().expect("an event has an id").to_owned())
        .collect()
}

async fn member_deletes_account(team_server: &TeamServer) {
    let body = json!({ "password": valid_password(), "confirmation": MEMBER_EMAIL });
    let deleted = team_server
        .member_sends(Method::DELETE, "/api/account", Some(&body.to_string()))
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
}

// AC: SV-12.5
#[tokio::test]
async fn sv_12_5_a_team_s_log_is_read_by_its_owners_and_admins_alone() {
    let team_server = TeamServer::start("audit-readers").await;
    let team_id = team_server.team_id.clone();
    team_server.move_library_into_team().await;
    let make_role = "UPDATE users SET role = ? WHERE id = ?";
    for (person, team_role, instance_role, status) in [
        ("an owner", Some("owner"), "member", StatusCode::OK),
        ("an admin", Some("admin"), "member", StatusCode::OK),
        ("a member", Some("member"), "member", StatusCode::FORBIDDEN),
        ("an outsider", None, "member", StatusCode::NOT_FOUND),
        ("the instance admin", None, "admin", StatusCode::NOT_FOUND),
    ] {
        team_server
            .change(
                "DELETE FROM team_members WHERE user_id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
        if let Some(team_role) = team_role {
            team_server.set_role(MEMBER_USER_ID, team_role).await;
        }
        team_server
            .change(make_role, &[instance_role, MEMBER_USER_ID])
            .await;
        for log_path in LOG_PATHS {
            let path = team_server.team_path(&format!("/audit{log_path}"));
            let answer = team_server.member_sends(Method::GET, &path, None).await;
            assert_eq!(answer.status, status, "{person} at {log_path}");
            if status != StatusCode::NOT_FOUND {
                continue;
            }
            assert_eq!(
                answer.json()["error"]["message"],
                TEAM_NOT_FOUND_MESSAGE,
                "{person} at {log_path}"
            );
            let missing_path = path.replace(&team_id, MISSING_TEAM_ID);
            let missing = team_server
                .member_sends(Method::GET, &missing_path, None)
                .await;
            assert_eq!(answer, missing, "{person} at {log_path}");
        }
        let instance_status = match instance_role {
            "admin" => StatusCode::OK,
            _ => StatusCode::FORBIDDEN,
        };
        for log_path in LOG_PATHS {
            let path = format!("{INSTANCE_LOG_PATH}{log_path}");
            let answer = team_server.member_sends(Method::GET, &path, None).await;
            assert_eq!(answer.status, instance_status, "{person} at {path}");
            if instance_status == StatusCode::FORBIDDEN {
                assert_eq!(answer.error_code(), "forbidden", "{person} at {path}");
            }
        }
    }
}

// AC: SV-12.5
#[tokio::test]
async fn sv_12_5_the_instance_s_log_knows_of_a_deleted_team_only_the_id() {
    let team_server = TeamServer::start("audit-instance").await;
    let team_path = team_server.team_path("");
    owner_changes(
        &team_server,
        Method::PATCH,
        &team_path,
        json!({ "name": "Store" }),
    )
    .await;
    let team_page = owner_reads(&team_server, &team_server.team_path("/audit")).await;
    let renamed = event_of_kind(&team_page, AuditKind::TeamRenamed);
    assert!(renamed.get("client_address").is_none(), "{renamed}");
    assert_eq!(
        owner_reads(&team_server, INSTANCE_LOG_PATH).await,
        json!({ "events": [], "next_cursor": null })
    );

    owner_changes(
        &team_server,
        Method::DELETE,
        &team_path,
        json!({ "confirmation": "Store" }),
    )
    .await;
    let page = owner_reads(&team_server, INSTANCE_LOG_PATH).await;
    let deleted = event_of_kind(&page, AuditKind::TeamDeleted);
    assert_eq!(
        page["events"],
        json!([{
            "id": deleted["id"],
            "at": "2026-12-13T09:30:00Z",
            "kind": "team_deleted",
            "person": {
                "id": team_server.owner_user_id,
                "name": OWNER_NAME,
                "is_deleted": false,
            },
            "subject": {
                "type": "team",
                "id": team_server.team_id,
                "name": null,
                "is_deleted": true,
            },
            "details": {},
            "concerned_person": null,
            "invited_email": null,
            "client_address": "0.0.0.0",
        }])
    );
}

// AC: SV-12.5, SV-12.6
#[tokio::test]
async fn sv_12_5_events_have_the_names_of_now_until_what_they_name_is_gone() {
    let team_server = TeamServer::start("audit-names").await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    let group_id = team_server.create_group("Reviewers", None).await;
    let granted = team_server
        .owner_grants(&format!("users/{MEMBER_USER_ID}"), "view")
        .await;
    assert!(granted.status.is_success());
    owner_changes(
        &team_server,
        Method::POST,
        &team_server.team_path("/invitations"),
        json!({ "email": "new@example.com", "role": "member" }),
    )
    .await;
    owner_changes(
        &team_server,
        Method::POST,
        &format!("{}/invitations", diagram_path()),
        json!({ "email": "guest@example.com", "level": "view" }),
    )
    .await;
    owner_changes(
        &team_server,
        Method::PATCH,
        &team_server.team_path(&format!("/groups/{group_id}")),
        json!({ "name": "Writers", "default_level": null }),
    )
    .await;

    let log_path = team_server.team_path("/audit");
    let page = owner_reads(&team_server, &log_path).await;
    let made_group = event_of_kind(&page, AuditKind::GroupCreated);
    assert_eq!(made_group["subject"]["name"], "Writers");
    assert_eq!(made_group["details"]["name"]["new"], "Reviewers");
    let given = event_of_kind(&page, AuditKind::DiagramAccessGiven);
    let library_name = given["subject"]["name"].clone();
    assert!(library_name.is_string(), "{given}");
    assert_eq!(given["subject"]["id"], LIBRARY_ID);
    assert_eq!(
        given["concerned_person"],
        json!({ "id": MEMBER_USER_ID, "name": MEMBER_NAME, "is_deleted": false })
    );
    let invited = event_of_kind(&page, AuditKind::InvitationCreated);
    assert_eq!(invited["subject"]["name"], "new@example.com");
    assert_eq!(invited["invited_email"], Value::Null);
    let invited_guest = event_of_kind(&page, AuditKind::DiagramInvitationCreated);
    assert_eq!(invited_guest["subject"]["name"], library_name);
    assert_eq!(invited_guest["invited_email"], "guest@example.com");

    member_deletes_account(&team_server).await;
    owner_changes(
        &team_server,
        Method::DELETE,
        &team_server.team_path(&format!("/groups/{group_id}")),
        json!({}),
    )
    .await;
    // Both invitations have expired by then.
    let server = &team_server.server;
    server.clock.set(fixed_now() + Duration::days(8));
    let answer = team_server.owner_sends(Method::GET, &log_path, None).await;
    let text = String::from_utf8_lossy(&answer.body);
    for gone in [
        MEMBER_NAME,
        MEMBER_EMAIL,
        "new@example.com",
        "guest@example.com",
    ] {
        assert!(!text.contains(gone), "the log still says {gone}");
    }
    let page = answer.json();
    let gone_person = json!({ "id": MEMBER_USER_ID, "name": null, "is_deleted": true });
    let given = event_of_kind(&page, AuditKind::DiagramAccessGiven);
    assert_eq!(given["concerned_person"], gone_person);
    let left = event_of_kind(&page, AuditKind::MemberLeft);
    assert_eq!(left["person"], gone_person);
    assert_eq!(left["subject"]["is_deleted"], true);
    for kind in [AuditKind::GroupCreated, AuditKind::InvitationCreated] {
        let subject = &event_of_kind(&page, kind)["subject"];
        assert_eq!(subject["name"], Value::Null, "{subject}");
        assert_eq!(subject["is_deleted"], true, "{subject}");
    }
}

// AC: SV-12.7
#[tokio::test]
async fn sv_12_7_a_new_event_neither_repeats_nor_hides_one_on_the_next_page() {
    let team_server = TeamServer::start("audit-pages").await;
    let database = &team_server.server.database;
    let team_id = &team_server.team_id;
    let kind = AuditKind::MemberJoined;
    insert_events(database, team_id, kind, MEMBER_USER_ID, 120).await;
    let log_path = team_server.team_path("/audit");
    let mut path = log_path.clone();
    let mut ids = Vec::new();
    let mut page_sizes = Vec::new();
    loop {
        let page = owner_reads(&team_server, &path).await;
        let page_ids = event_ids(&page);
        page_sizes.push(page_ids.len());
        ids.extend(page_ids);
        let Some(next_cursor) = page["next_cursor"].as_str() else {
            break;
        };
        path = format!("{log_path}?cursor={next_cursor}");
        // Newer than every page that is left.
        owner_changes(
            &team_server,
            Method::PATCH,
            &team_server.team_path(""),
            json!({ "name": format!("Shop {}", page_sizes.len()) }),
        )
        .await;
    }
    assert_eq!(page_sizes, [50, 50, 20]);
    let expected_ids: Vec<String> = (1..=120).rev().map(inserted_event_id).collect();
    assert_eq!(ids, expected_ids);
}

// AC: SV-12.7
#[tokio::test]
async fn sv_12_7_the_log_is_filtered_by_person_kind_and_dates() {
    let team_server = TeamServer::start("audit-filters").await;
    let database = &team_server.server.database;
    let team_id = &team_server.team_id;
    let kind = AuditKind::MemberJoined;
    insert_events(database, team_id, kind, MEMBER_USER_ID, 5).await;
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    team_server
        .owner_grants(&format!("users/{MEMBER_USER_ID}"), "view")
        .await;
    owner_changes(
        &team_server,
        Method::PATCH,
        &team_server.team_path(""),
        json!({ "name": "Store" }),
    )
    .await;
    let owner_id = &team_server.owner_user_id;
    for (position, (query, count)) in [
        (String::new(), 7),
        // Their own, and the one about their level on the diagram.
        (format!("person_id={MEMBER_USER_ID}"), 6),
        (format!("person_id={owner_id}"), 2),
        (format!("person_id={MISSING_TEAM_ID}"), 0),
        ("kind=member_joined".to_owned(), 5),
        ("kind=diagram_access_given".to_owned(), 1),
        // The events 1 and 2 share the first time, and 3, 4 and 5 the next.
        ("to=2026-12-10T09:30:00.100001Z".to_owned(), 2),
        ("from=2026-12-10T09:30:00.100001Z".to_owned(), 5),
        ("from=2026-12-13T10:30:00%2B01:00".to_owned(), 2),
        (
            format!("person_id={owner_id}&kind=team_renamed&from=2026-12-13T00:00:00Z"),
            1,
        ),
    ]
    .into_iter()
    .enumerate()
    {
        let path = team_server.team_path(&format!("/audit?{query}"));
        let page = owner_reads(&team_server, &path).await;
        assert_eq!(event_ids(&page).len(), count, "query {position}");
    }
    for (query, field, code) in [
        ("person_id=mary", "person_id", "person_id_invalid"),
        ("kind=signed_in", "kind", "audit_kind_unknown"),
        ("from=yesterday", "from", "moment_invalid"),
        ("to=2026-12-13", "to", "moment_invalid"),
        ("cursor=first", "cursor", "cursor_invalid"),
        (
            "kind=member_left&kind=member_joined",
            "query",
            "query_invalid",
        ),
    ] {
        let path = team_server.team_path(&format!("/audit?{query}"));
        let answer = team_server.owner_sends(Method::GET, &path, None).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY, "{query}");
        let answer = answer.json();
        assert_eq!(answer["error"]["fields"][field]["code"], code, "{query}");
    }
}

// AC: SV-12.7
#[tokio::test]
async fn sv_12_7_the_people_to_filter_by_are_those_the_log_names() {
    let team_server = TeamServer::start("audit-people").await;
    let database = &team_server.server.database;
    let team_id = &team_server.team_id;
    let people_path = team_server.team_path("/audit/people");
    assert_eq!(owner_reads(&team_server, &people_path).await, json!([]));

    let kind = AuditKind::MemberJoined;
    insert_events(database, team_id, kind, MEMBER_USER_ID, 3).await;
    owner_changes(
        &team_server,
        Method::PATCH,
        &team_server.team_path(""),
        json!({ "name": "Store" }),
    )
    .await;
    let owner = json!({ "id": team_server.owner_user_id, "name": OWNER_NAME });
    let member = json!({ "id": MEMBER_USER_ID, "name": MEMBER_NAME });
    for (query, expected) in [
        ("", json!([owner, member])),
        ("?search=HOPP", json!([member])),
        ("?search=%25", json!([])),
    ] {
        let path = format!("{people_path}{query}");
        assert_eq!(owner_reads(&team_server, &path).await, expected, "{query}");
    }
    let instance_people = format!("{INSTANCE_LOG_PATH}/people");
    assert_eq!(owner_reads(&team_server, &instance_people).await, json!([]));

    member_deletes_account(&team_server).await;
    assert_eq!(
        owner_reads(&team_server, &people_path).await,
        json!([owner])
    );
}

// AC: SV-12.4
#[tokio::test]
async fn sv_12_4_no_route_changes_or_deletes_an_event() {
    let route_lines = TEAM_ROUTE_RULES
        .iter()
        .map(|rule| (&rule.method, rule.path))
        .chain(
            INSTANCE_ROUTE_RULES
                .iter()
                .map(|rule| (&rule.method, rule.path)),
        )
        .chain(ROUTE_RULES.iter().map(|rule| (&rule.method, rule.path)));
    let mut log_route_count = 0;
    for (method, path) in route_lines {
        if path.contains("audit") {
            assert_eq!(method, Method::GET, "{path}");
            log_route_count += 1;
        }
    }
    assert_eq!(log_route_count, 2 * LOG_PATHS.len());

    let team_server = TeamServer::start("audit-unchanged").await;
    let database = &team_server.server.database;
    clear_audit_events(database).await;
    let kind = AuditKind::MemberJoined;
    insert_events(database, &team_server.team_id, kind, MEMBER_USER_ID, 1).await;
    let events_before = stored_events(database).await;
    let event_path = format!("/{}", inserted_event_id(1));
    for log_path in [
        INSTANCE_LOG_PATH.to_owned(),
        team_server.team_path("/audit"),
    ] {
        for method in [Method::POST, Method::PUT, Method::PATCH, Method::DELETE] {
            for (rest, status) in [
                ("", StatusCode::METHOD_NOT_ALLOWED),
                (event_path.as_str(), StatusCode::NOT_FOUND),
            ] {
                let path = format!("{log_path}{rest}");
                let body = json!({ "confirmation": TEAM_NAME }).to_string();
                let answer = team_server
                    .owner_sends(method.clone(), &path, Some(&body))
                    .await;
                assert_eq!(answer.status, status, "{method} {path}");
            }
        }
    }
    assert_eq!(stored_events(database).await, events_before);
}
