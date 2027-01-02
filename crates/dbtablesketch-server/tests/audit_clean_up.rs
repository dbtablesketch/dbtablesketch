//! How long the audit log keeps an event (SV-12.6), over a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set) with a fake clock.

mod common;

use std::sync::Arc;

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::daily_clean_up::run_daily_clean_ups;
use dbtablesketch_server::features::audit::kind::AuditKind;
use dbtablesketch_server::features::audit::service::AuditService;
use serde_json::json;
use time::{Duration, OffsetDateTime};

use common::audit_log::insert_events;
use common::clock_advancing_timer::ClockAdvancingTimer;
use common::fixed_now;
use common::team_server::{MEMBER_USER_ID, TeamServer};

/// More events than one statement deletes.
const EVENT_COUNT: u32 = 2500;

/// Right before the first event of `insert_events`.
fn before_the_events() -> OffsetDateTime {
    fixed_now() - Duration::days(3)
}

/// A server with old events in the log of its team and one in the instance's.
async fn start_with_events(test_name: &str) -> TeamServer {
    let team_server = TeamServer::start(test_name).await;
    insert_events(
        &team_server.server.database,
        &team_server.team_id,
        AuditKind::MemberJoined,
        MEMBER_USER_ID,
        EVENT_COUNT,
    )
    .await;
    team_server
        .change(
            "INSERT INTO audit_events (id, at, kind, subject_type, subject_id, details) \
             VALUES ('of the instance', '2026-12-10T09:30:00.100000Z', 'signed_in', 'user', ?, '{}')",
            &[MEMBER_USER_ID],
        )
        .await;
    team_server
}

/// Runs the task from this moment on for so many days, a clean-up at the start of each.
async fn run_clean_ups(team_server: &TeamServer, from: OffsetDateTime, days: u32) {
    let server = &team_server.server;
    server.clock.set(from);
    let timer = Arc::new(ClockAdvancingTimer::new(server.clock.clone(), days * 24));
    let clean_ups = tokio::spawn(run_daily_clean_ups(
        AuditService::from_ref(&server.state()),
        timer.clone(),
    ));
    timer.finished.notified().await;
    clean_ups.abort();
}

async fn event_count(team_server: &TeamServer) -> String {
    team_server
        .server
        .database
        .text("SELECT CAST(COUNT(*) AS TEXT) FROM audit_events", &[])
        .await
}

// AC: SV-12.6
#[tokio::test]
async fn sv_12_6_events_older_than_365_days_are_deleted_once_a_day_in_every_log() {
    let team_server = start_with_events("clean-up-year").await;
    let all_events = (EVENT_COUNT + 1).to_string();
    let a_year_later = before_the_events() + Duration::days(365);

    run_clean_ups(&team_server, a_year_later, 1).await;
    assert_eq!(
        event_count(&team_server).await,
        all_events,
        "not old enough"
    );

    run_clean_ups(&team_server, a_year_later, 2).await;
    assert_eq!(event_count(&team_server).await, "0", "a day later");
}

// AC: SV-12.6
#[tokio::test]
async fn sv_12_6_the_setting_audit_days_says_how_long_events_stay() {
    let team_server = start_with_events("clean-up-setting").await;
    let saved = team_server
        .owner_sends(
            Method::PUT,
            "/api/instance/settings",
            Some(&json!({ "audit_days": 30 }).to_string()),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    assert_eq!(saved.json()["audit_days"], 30);

    run_clean_ups(&team_server, before_the_events() + Duration::days(31), 1).await;
    // The save's own event is three days younger.
    assert_eq!(event_count(&team_server).await, "1");
}
