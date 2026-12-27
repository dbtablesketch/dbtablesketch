//! The rows of the audit log, for the tests of what writes them.

use dbtablesketch_server::features::audit::kind::{AuditKind, AuditScope};
use serde_json::Value;

use super::TestDatabase;
use super::team_server::MEMBER_USER_ID;

/// The time of the server's clock as the log stores it.
const EVENT_TIME: &str = "2026-12-13T09:30:00.000000Z";

/// The address of a request without a connection, which the tests send.
const TEST_CLIENT_ADDRESS: &str = "0.0.0.0";

/// One row of the log without its id.
#[derive(Debug, PartialEq, Eq)]
pub struct StoredEvent {
    pub kind: String,
    /// The team whose log it is in, `instance` for the instance's.
    pub log: String,
    pub actor_user_id: String,
    pub subject_type: String,
    pub subject_id: String,
    pub details: Value,
    /// `none` when the event holds no address.
    pub client_address: String,
    pub at: String,
}

/// Every event, by kind and subject.
pub async fn stored_events(database: &TestDatabase) -> Vec<StoredEvent> {
    let rows = database
        .text_rows(
            "SELECT kind, COALESCE(team_id, 'instance'), COALESCE(actor_user_id, 'operator'), \
             subject_type, subject_id, details, COALESCE(client_address, 'none'), at \
             FROM audit_events ORDER BY kind, subject_id",
            &[],
        )
        .await;
    rows.into_iter()
        .map(|row| {
            let [
                kind,
                log,
                actor_user_id,
                subject_type,
                subject_id,
                details,
                client_address,
                at,
            ] = <[String; 8]>::try_from(row).expect("eight columns");
            StoredEvent {
                kind,
                log,
                actor_user_id,
                subject_type,
                subject_id,
                details: serde_json::from_str(&details).expect("the details are JSON"),
                client_address,
                at,
            }
        })
        .collect()
}

/// An event the member causes: a team's holds no client address, the instance's does.
pub fn member_event(
    kind: AuditKind,
    team_id: &str,
    subject_id: &str,
    details: Value,
) -> StoredEvent {
    event_by(MEMBER_USER_ID, kind, team_id, subject_id, details)
}

/// The same for an event this person causes.
pub fn event_by(
    actor_user_id: &str,
    kind: AuditKind,
    team_id: &str,
    subject_id: &str,
    details: Value,
) -> StoredEvent {
    let (log, client_address) = match kind.scope() {
        AuditScope::Team => (team_id, "none"),
        AuditScope::Instance => ("instance", TEST_CLIENT_ADDRESS),
    };
    StoredEvent {
        kind: kind.as_str().to_owned(),
        log: log.to_owned(),
        actor_user_id: actor_user_id.to_owned(),
        subject_type: kind.subject().as_str().to_owned(),
        subject_id: subject_id.to_owned(),
        details,
        client_address: client_address.to_owned(),
        at: EVENT_TIME.to_owned(),
    }
}

/// Takes the log away, so no event can be written.
pub async fn hide_audit_events(database: &TestDatabase) {
    database
        .execute(
            "ALTER TABLE audit_events RENAME TO hidden_audit_events",
            &[],
        )
        .await;
}

/// Forgets the events of what a test prepared.
pub async fn clear_audit_events(database: &TestDatabase) {
    database.execute("DELETE FROM audit_events", &[]).await;
}
