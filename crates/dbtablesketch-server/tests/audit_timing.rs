//! Measures the audit log with 100,000 events, for the plan's Handoff. Taken out again.

mod common;

use std::time::Instant;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::audit::kind::AuditKind;

use common::audit_log::{insert_events, inserted_event_id};
use common::team_server::{MEMBER_USER_ID, MISSING_TEAM_ID, TeamServer};
use common::{TestDatabaseKind, test_database_kind};

#[tokio::test]
async fn measure_the_log_with_100_000_events() {
    for (log, kind) in [
        ("team", AuditKind::MemberJoined),
        ("instance", AuditKind::SignedIn),
    ] {
        let team_server = TeamServer::start(&format!("timing-{log}")).await;
        let (team_id, path) = match log {
            "team" => (
                team_server.team_id.as_str(),
                team_server.team_path("/audit"),
            ),
            _ => ("", "/api/instance/audit".to_owned()),
        };
        let database = &team_server.server.database;
        insert_events(database, team_id, kind, MEMBER_USER_ID, 100_000).await;
        if test_database_kind() == TestDatabaseKind::Postgres {
            database.execute("ANALYZE", &[]).await;
        }
        let deep_cursor = format!("2026-12-10T09:30:00.101Z_{}", inserted_event_id(3000));
        for (name, rest) in [
            ("first page", String::new()),
            ("page near the end", format!("?cursor={deep_cursor}")),
            (
                "a person with every event",
                format!("?person_id={MEMBER_USER_ID}"),
            ),
            (
                "a person with no event",
                format!("?person_id={MISSING_TEAM_ID}"),
            ),
            ("people", "/people".to_owned()),
            ("export as csv", "/export".to_owned()),
        ] {
            let mut times = Vec::new();
            for _ in 0..7 {
                let start = Instant::now();
                let answer = team_server
                    .owner_sends(Method::GET, &format!("{path}{rest}"), None)
                    .await;
                times.push(start.elapsed());
                assert_eq!(answer.status, StatusCode::OK);
            }
            times.sort();
            println!(
                "TIMING {log}, {name}: median {:?}, slowest {:?}",
                times[3], times[6]
            );
        }
    }
}
