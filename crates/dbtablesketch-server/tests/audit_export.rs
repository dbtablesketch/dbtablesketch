//! The export of the audit log as a file (SV-12.8), over the real router and a real database (SQLite,
//! or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use axum::body::{Body, Bytes};
use axum::http::header::{CONTENT_DISPOSITION, CONTENT_TYPE};
use axum::http::{Method, StatusCode};
use axum::response::Response;
use dbtablesketch_server::build_router;
use dbtablesketch_server::features::audit::export::EXPORT_EVENT_COUNT;
use dbtablesketch_server::features::audit::kind::AuditKind;
use http_body_util::BodyExt;
use serde_json::{Value, json};
use time::Duration;
use tower::ServiceExt;

use common::audit_log::{
    clear_audit_events, event_by, hide_audit_events, insert_events, inserted_event_id,
    stored_events,
};
use common::sharing_server::{Answer, MEMBER_EMAIL, request_for};
use common::team_server::{MEMBER_USER_ID, TeamServer};
use common::{fixed_now, valid_password};

const EVENT_COUNT: u32 = 10_000;

/// Starts an export of the owner without reading any of it.
async fn start_export(team_server: &TeamServer, path: &str) -> Response {
    let server = &team_server.server;
    let request = request_for(Method::GET, path, None, Some(&server.owner_token));
    build_router(server.state())
        .oneshot(request)
        .await
        .expect("the router always answers")
}

/// The next piece of a file, `None` at its end.
async fn next_piece(body: &mut Body) -> Option<Result<Bytes, axum::Error>> {
    let frame = body.frame().await?;
    Some(frame.map(|frame| frame.into_data().expect("the file has only data")))
}

/// The export of the owner as the file it is.
async fn export(team_server: &TeamServer, path: &str) -> Answer {
    let answer = team_server.owner_sends(Method::GET, path, None).await;
    assert_eq!(answer.status, StatusCode::OK, "{path}");
    answer
}

fn text_of(answer: Answer) -> String {
    String::from_utf8(answer.body).expect("the file is UTF-8")
}

async fn start_with_events(test_name: &str, count: u32) -> TeamServer {
    let team_server = TeamServer::start(test_name).await;
    insert_events(
        &team_server.server.database,
        &team_server.team_id,
        AuditKind::MemberJoined,
        MEMBER_USER_ID,
        count,
    )
    .await;
    team_server
}

// AC: SV-12.8
#[tokio::test]
async fn sv_12_8_ten_thousand_events_come_in_pieces_each_read_when_it_is_taken() {
    let team_server = start_with_events("export-pieces", EVENT_COUNT).await;
    let path = team_server.team_path("/audit/export?format=json");

    let mut body = start_export(&team_server, &path).await.into_body();
    let mut file = Vec::new();
    let mut piece_count = 0;
    while let Some(piece) = next_piece(&mut body).await {
        file.extend_from_slice(&piece.expect("the piece is read"));
        piece_count += 1;
    }
    // The last one finds no more events and closes the list.
    assert_eq!(piece_count, EVENT_COUNT / EXPORT_EVENT_COUNT + 1);
    let events: Vec<Value> = serde_json::from_slice(&file).expect("the file is a list");
    let ids: Vec<&str> = events
        .iter()
        .map(|event| event["id"].as_str().expect("an event has an id"))
        .collect();
    let expected_ids: Vec<String> = (1..=EVENT_COUNT).rev().map(inserted_event_id).collect();
    assert!(ids == expected_ids, "every event once, the newest first");

    // A log that cannot be read on the way breaks the download off.
    let mut body = start_export(&team_server, &path).await.into_body();
    let first_piece = next_piece(&mut body).await.expect("there is a piece");
    assert!(first_piece.is_ok());
    hide_audit_events(&team_server.server.database).await;
    let second_piece = next_piece(&mut body).await.expect("the body does not end");
    assert!(second_piece.is_err());
}

// AC: SV-12.8
#[tokio::test]
async fn sv_12_8_an_export_writes_its_own_event_before_the_first_byte_and_leaves_it_out() {
    let team_server = start_with_events("export-event", 1).await;
    let database = &team_server.server.database;
    for (path, kind, team_id, subject_id) in [
        (
            team_server.team_path("/audit/export?format=json"),
            AuditKind::TeamLogExported,
            team_server.team_id.as_str(),
            team_server.team_id.as_str(),
        ),
        (
            "/api/instance/audit/export?format=json".to_owned(),
            AuditKind::InstanceLogExported,
            "",
            "instance",
        ),
    ] {
        let answer = start_export(&team_server, &path).await;
        let expected_event = event_by(
            &team_server.owner_user_id,
            kind,
            team_id,
            subject_id,
            json!({ "format": "json" }),
        );
        assert!(
            stored_events(database).await.contains(&expected_event),
            "{path}"
        );
        let file = answer
            .into_body()
            .collect()
            .await
            .expect("the file is read")
            .to_bytes();
        let file = String::from_utf8_lossy(&file);
        assert!(!file.contains(kind.as_str()), "{path}");
    }
}

// AC: SV-12.8
#[tokio::test]
async fn sv_12_8_a_csv_runs_nothing_in_a_spreadsheet_and_names_no_deleted_account() {
    let team_server = TeamServer::start("export-csv").await;
    let clock = &team_server.server.clock;
    let renamed = team_server
        .owner_sends(
            Method::PATCH,
            &team_server.team_path(""),
            Some(&json!({ "name": "=1+1" }).to_string()),
        )
        .await;
    assert_eq!(renamed.status, StatusCode::OK);
    team_server.set_role(MEMBER_USER_ID, "member").await;
    clock.set(fixed_now() + Duration::seconds(1));
    let body = json!({ "password": valid_password(), "confirmation": MEMBER_EMAIL });
    let deleted = team_server
        .member_sends(Method::DELETE, "/api/account", Some(&body.to_string()))
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    clock.set(fixed_now() + Duration::seconds(2));

    let answer = export(&team_server, &team_server.team_path("/audit/export")).await;
    assert_eq!(answer.header(CONTENT_TYPE), Some("text/csv; charset=utf-8"));
    assert_eq!(
        answer.header(CONTENT_DISPOSITION),
        Some("attachment; filename=\"audit-log-2026-12-13.csv\"")
    );
    let file = text_of(answer);
    let lines: Vec<&str> = file.split_terminator("\r\n").collect();
    let (team_id, owner_id) = (&team_server.team_id, &team_server.owner_user_id);
    assert_eq!(lines.len(), 3, "{file}");
    assert_eq!(
        lines[0],
        "id,at,kind,person_id,person_name,subject_type,subject_id,subject_name,\
         concerned_person_id,concerned_person_name,invited_email,details,client_address"
    );
    let left = format!(
        ",2026-12-13T09:30:01Z,member_left,{MEMBER_USER_ID},Deleted account,user,{MEMBER_USER_ID},\
         Deleted account,,,,\"{{\"\"role\"\":{{\"\"old\"\":\"\"member\"\",\"\"new\"\":null}}}}\","
    );
    assert!(lines[1].ends_with(&left), "{}", lines[1]);
    let renamed = format!(
        ",2026-12-13T09:30:00Z,team_renamed,{owner_id},Ada Lovelace,team,{team_id},'=1+1,,,,\
         \"{{\"\"name\"\":{{\"\"old\"\":\"\"Shop\"\",\"\"new\"\":\"\"=1+1\"\"}}}}\","
    );
    assert!(lines[2].ends_with(&renamed), "{}", lines[2]);
}

// AC: SV-12.8
#[tokio::test]
async fn sv_12_8_an_export_takes_the_filters_of_the_list_and_refuses_what_it_cannot_read() {
    let team_server = start_with_events("export-filters", 5).await;
    let database = &team_server.server.database;
    for (query, count) in [
        ("format=json", 5),
        ("format=json&kind=member_joined", 5),
        ("format=json&kind=member_left", 0),
        // The events 1 and 2 share the first time, and 3, 4 and 5 the next.
        ("format=json&to=2026-12-10T09:30:00.100001Z", 2),
        ("format=json&from=2026-12-10T09:30:00.100001Z", 3),
    ] {
        let path = team_server.team_path(&format!("/audit/export?{query}"));
        let events = export(&team_server, &path).await.json();
        assert_eq!(events.as_array().map(Vec::len), Some(count), "{query}");
    }

    clear_audit_events(database).await;
    let empty = export(&team_server, &team_server.team_path("/audit/export")).await;
    assert_eq!(text_of(empty).lines().count(), 1, "only the columns");

    clear_audit_events(database).await;
    let refused = team_server
        .owner_sends(
            Method::GET,
            &team_server.team_path("/audit/export?format=xlsx"),
            None,
        )
        .await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(
        refused.json()["error"]["fields"]["format"]["code"],
        "export_format_invalid"
    );
    assert_eq!(stored_events(database).await, []);
}
