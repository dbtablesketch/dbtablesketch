//! How an event of the audit log is stored, the same on both databases. There is no statement that
//! changes one (SV-12.4).

use serde_json::value::RawValue;
use time::{OffsetDateTime, UtcOffset};

use super::read_time;
use crate::error::AppError;
use crate::features::audit::event::{AuditEvent, AuditSource};
use crate::features::audit::filter::AuditFilter;
use crate::features::audit::kind::{AuditKind, AuditSubject};
use crate::features::audit::repository::{AuditPerson, RecordedEvent};
use crate::features::auth::clock::uuid_v7_at;

/// Stores an [`AuditEventRow`], its fields in their order.
pub(super) const INSERT_EVENT: &str = "INSERT INTO audit_events \
     (id, at, actor_user_id, kind, subject_type, subject_id, details, concerned_user_id, team_id, \
     client_address) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)";

/// The columns of one event.
pub(super) struct AuditEventRow<'a> {
    pub(super) id: String,
    pub(super) at: String,
    pub(super) actor_user_id: Option<&'a str>,
    pub(super) kind: &'static str,
    pub(super) subject_type: &'static str,
    pub(super) subject_id: &'a str,
    pub(super) details: String,
    pub(super) concerned_user_id: Option<String>,
    pub(super) team_id: Option<&'a str>,
    pub(super) client_address: Option<String>,
}

impl<'a> AuditEventRow<'a> {
    /// The row of an event with an id of its own. A team's holds no client address, whatever the
    /// source knows.
    pub(super) fn new(source: AuditSource<'a>, event: &AuditEvent<'a>) -> Result<Self, AppError> {
        let client_address = match event.team_id {
            Some(_) => None,
            None => source.client_address.map(|address| address.to_string()),
        };
        Ok(Self {
            id: uuid_v7_at(source.at),
            at: sortable_time(source.at),
            actor_user_id: source.actor_user_id,
            kind: event.kind.as_str(),
            subject_type: event.kind.subject().as_str(),
            subject_id: event.subject_id,
            details: serde_json::to_string(&event.details).map_err(AppError::internal)?,
            concerned_user_id: event.concerned_user_id().map(str::to_owned),
            team_id: event.team_id,
            client_address,
        })
    }
}

/// Selects a [`RecordedEventRow`] for each of the newest `$6` events of a log that come before the
/// time `$1` and id `$2`, not before the time `$3`, of the kind `$4` and done by or about the person
/// `$5` when these two are given. Both ends are always given, so that every page starts at its place
/// in the index. `$of_log` picks the log, `$details` is how the database reads the JSON text.
///
/// The names are looked up for the page alone, and only those of the log's own team: a deleted
/// team's name is gone, and an event of the instance has no `team_id` to find one by (SV-12.5). It names only
/// the email of a pending invitation to the instance.
macro_rules! select_events_sql {
    ($of_log:literal, $details:literal) => {
        concat!(
            "SELECT page.id, page.at, page.kind, page.actor_user_id, actors.name AS actor_name, \
             page.subject_type, page.subject_id, COALESCE(teams.name, user_groups.name, \
             diagrams.name) AS subject_name, page.details, page.concerned_user_id, \
             concerned_users.name AS concerned_name, invitations.email AS invited_email, \
             invitations.expires_at AS invitation_expires_at, page.client_address \
             FROM (SELECT id, at, actor_user_id, kind, subject_type, subject_id, details, \
             concerned_user_id, team_id, client_address FROM audit_events WHERE ",
            $of_log,
            " AND (at, id) < ($1, $2) AND at >= $3 AND ($4 IS NULL OR kind = $4) \
             AND ($5 IS NULL OR actor_user_id = $5 OR concerned_user_id = $5) \
             ORDER BY at DESC, id DESC LIMIT $6) AS page \
             LEFT JOIN users AS actors ON actors.id = page.actor_user_id \
             LEFT JOIN users AS concerned_users ON concerned_users.id = page.concerned_user_id \
             LEFT JOIN teams ON page.subject_type = 'team' AND teams.id = page.subject_id \
             AND teams.id = page.team_id \
             LEFT JOIN user_groups ON page.subject_type = 'group' \
             AND user_groups.id = page.subject_id AND user_groups.team_id = page.team_id \
             LEFT JOIN diagrams ON page.subject_type = 'diagram' \
             AND diagrams.id = page.subject_id AND diagrams.team_id = page.team_id \
             LEFT JOIN invitations \
             ON (page.team_id IS NOT NULL OR page.subject_type = 'invitation') AND invitations.id = \
             CASE WHEN page.subject_type = 'invitation' THEN page.subject_id ELSE ",
            $details,
            " ->> 'invitation_id' END ORDER BY page.at DESC, page.id DESC"
        )
    };
}

/// The events of the team `$7`.
macro_rules! select_team_events_sql {
    ($details:literal) => {
        select_events_sql!("team_id = $7", $details)
    };
}

/// The events of the instance.
macro_rules! select_instance_events_sql {
    ($details:literal) => {
        select_events_sql!("team_id IS NULL", $details)
    };
}

pub(super) use {select_events_sql, select_instance_events_sql, select_team_events_sql};

/// Selects the id and name of everybody with an account whom a log names.
macro_rules! select_people_sql {
    ($of_log:literal) => {
        concat!(
            "SELECT id, name FROM users WHERE id IN \
             (SELECT actor_user_id FROM audit_events WHERE ",
            $of_log,
            " UNION SELECT concerned_user_id FROM audit_events WHERE ",
            $of_log,
            ")"
        )
    };
}

/// The people of the log of the team `$1`.
pub(super) const SELECT_PEOPLE_OF_TEAM: &str = select_people_sql!("team_id = $1");

/// The people of the log of the instance.
pub(super) const SELECT_PEOPLE_OF_INSTANCE: &str = select_people_sql!("team_id IS NULL");

/// Deletes the `$2` oldest events from before the time `$1`.
pub(super) const DELETE_EVENTS_BEFORE: &str = "DELETE FROM audit_events WHERE id IN \
     (SELECT id FROM audit_events WHERE at < $1 ORDER BY at LIMIT $2)";

/// Later than the time of any event.
const AFTER_EVERY_TIME: &str = "9999-12-31T23:59:59.999999Z";

/// What a [`AuditFilter`] binds to `$1` to `$5` of [`select_events_sql`].
pub(super) struct FilterValues<'a> {
    pub(super) before_at: String,
    pub(super) before_id: &'a str,
    pub(super) from: String,
    pub(super) kind: Option<&'static str>,
    pub(super) person_id: Option<&'a str>,
}

impl<'a> FilterValues<'a> {
    pub(super) fn new(filter: &'a AuditFilter) -> Self {
        let (before_at, before_id) = match &filter.before {
            Some(cursor) => (sortable_time(cursor.at), cursor.id.as_str()),
            None => (AFTER_EVERY_TIME.to_owned(), ""),
        };
        Self {
            before_at,
            before_id,
            // Every text comes after the empty one.
            from: filter.from.map(sortable_time).unwrap_or_default(),
            kind: filter.kind.map(AuditKind::as_str),
            person_id: filter.person_id.as_deref(),
        }
    }
}

/// An event as [`select_events_sql`] reads it.
#[derive(sqlx::FromRow)]
pub(super) struct RecordedEventRow {
    id: String,
    at: String,
    kind: String,
    actor_user_id: Option<String>,
    actor_name: Option<String>,
    subject_type: String,
    subject_id: String,
    subject_name: Option<String>,
    details: String,
    concerned_user_id: Option<String>,
    concerned_name: Option<String>,
    invited_email: Option<String>,
    invitation_expires_at: Option<String>,
    client_address: Option<String>,
}

impl RecordedEventRow {
    fn into_event(self, now: OffsetDateTime) -> Result<RecordedEvent, AppError> {
        let is_pending = match &self.invitation_expires_at {
            Some(expires_at) => now < read_time(expires_at)?,
            None => false,
        };
        let pending_email = self.invited_email.filter(|_| is_pending);
        let concerned_person = self.concerned_user_id.map(|id| AuditPerson {
            id,
            name: self.concerned_name,
        });
        let is_about = |subject: AuditSubject| self.subject_type == subject.as_str();
        // A person or an invitation is named once, as the subject when it is one.
        let (subject_name, concerned_person, invited_email) = if is_about(AuditSubject::User) {
            let name = concerned_person.and_then(|person| person.name);
            (name, None, None)
        } else if is_about(AuditSubject::Invitation) {
            (pending_email, concerned_person, None)
        } else {
            (self.subject_name, concerned_person, pending_email)
        };
        Ok(RecordedEvent {
            id: self.id,
            at: read_time(&self.at)?,
            kind: self.kind,
            person: self.actor_user_id.map(|id| AuditPerson {
                id,
                name: self.actor_name,
            }),
            subject_type: self.subject_type,
            subject_id: self.subject_id,
            subject_name,
            details: RawValue::from_string(self.details).map_err(AppError::internal)?,
            concerned_person,
            invited_email,
            client_address: self.client_address,
        })
    }
}

/// The events of these rows, in their order.
pub(super) fn recorded_events(
    rows: Vec<RecordedEventRow>,
    now: OffsetDateTime,
) -> Result<Vec<RecordedEvent>, AppError> {
    rows.into_iter().map(|row| row.into_event(now)).collect()
}

/// The time as RFC 3339 text in UTC, always with six digits after the second. The other tables' times
/// drop trailing zeros, so their texts do not sort by time, and the log is read in that order.
pub(super) fn sortable_time(time: OffsetDateTime) -> String {
    let time = time.to_offset(UtcOffset::UTC);
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:06}Z",
        time.year(),
        u8::from(time.month()),
        time.day(),
        time.hour(),
        time.minute(),
        time.second(),
        time.microsecond()
    )
}

#[cfg(test)]
mod tests {
    use std::net::{IpAddr, Ipv4Addr};

    use time::Duration;

    use super::*;
    use crate::features::audit::event::AuditDetails;
    use crate::features::audit::kind::AuditKind;
    use crate::infrastructure::db::read_time;

    #[test]
    fn the_text_of_a_time_sorts_as_the_time_and_is_read_back() {
        let second = OffsetDateTime::UNIX_EPOCH + Duration::days(20_000);
        let times = [
            second,
            second + Duration::microseconds(1),
            second + Duration::milliseconds(500),
            second + Duration::seconds(1),
        ];
        let texts = times.map(sortable_time);
        assert!(texts.is_sorted(), "{texts:?}");
        for (time, text) in times.into_iter().zip(&texts) {
            assert_eq!(read_time(text).expect("the text is a time"), time);
        }
    }

    // AC: SV-12.5
    #[test]
    fn sv_12_5_only_an_event_of_the_instance_holds_the_client_address() {
        let source = AuditSource::by_user("ada", OffsetDateTime::UNIX_EPOCH)
            .from_address(IpAddr::V4(Ipv4Addr::LOCALHOST));
        let team_event =
            AuditEvent::of_team(AuditKind::MemberLeft, "shop", "ada", AuditDetails::none());
        let instance_event =
            AuditEvent::of_instance(AuditKind::TeamDeleted, "shop", AuditDetails::none());
        let team_row = AuditEventRow::new(source, &team_event).expect("a row");
        let instance_row = AuditEventRow::new(source, &instance_event).expect("a row");
        assert_eq!(team_row.client_address, None);
        assert_eq!(instance_row.client_address.as_deref(), Some("127.0.0.1"));
    }
}
