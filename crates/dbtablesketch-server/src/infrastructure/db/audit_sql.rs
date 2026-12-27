//! How an event of the audit log is stored, the same on both databases. There is no statement that
//! changes one (SV-12.4).

use time::{OffsetDateTime, UtcOffset};

use crate::error::AppError;
use crate::features::audit::event::{AuditEvent, AuditSource};
use crate::features::auth::clock::uuid_v7_at;

/// Stores an [`AuditEventRow`], its fields in their order.
pub(super) const INSERT_EVENT: &str = "INSERT INTO audit_events \
     (id, at, actor_user_id, kind, subject_type, subject_id, details, team_id, client_address) \
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)";

/// The columns of one event.
pub(super) struct AuditEventRow<'a> {
    pub(super) id: String,
    pub(super) at: String,
    pub(super) actor_user_id: Option<&'a str>,
    pub(super) kind: &'static str,
    pub(super) subject_type: &'static str,
    pub(super) subject_id: &'a str,
    pub(super) details: String,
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
            team_id: event.team_id,
            client_address,
        })
    }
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
