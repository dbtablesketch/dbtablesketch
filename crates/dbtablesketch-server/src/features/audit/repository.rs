//! The port the audit log is read through. Events are written by the repositories of what they are
//! about, in the transaction of the change; here only the export writes its own, and old events are
//! deleted by age.

use async_trait::async_trait;
use serde_json::value::RawValue;
use time::OffsetDateTime;

use super::event::AuditSource;
use super::export::ExportFormat;
use super::filter::AuditFilter;
use super::kind::AuditScope;
use crate::error::AppError;
use crate::features::teams::role::RoleCheck;

/// Whose log is read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AuditLog<'a> {
    /// The log of the team with this id.
    Team(&'a str),
    /// The log of the instance.
    Instance,
}

impl AuditLog<'_> {
    /// Which kinds it holds.
    pub fn scope(self) -> AuditScope {
        match self {
            Self::Team(_) => AuditScope::Team,
            Self::Instance => AuditScope::Instance,
        }
    }
}

/// A person the log names.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AuditPerson {
    /// The person's id.
    pub id: String,
    /// The name they have now, `None` once their account is deleted.
    pub name: Option<String>,
}

/// An event as it is read, with the names its ids have now.
#[derive(Clone, Debug)]
pub struct RecordedEvent {
    /// The event's id.
    pub id: String,
    /// When it happened.
    pub at: OffsetDateTime,
    /// The kind's name.
    pub kind: String,
    /// Who did it, `None` when no account vouches for them.
    pub person: Option<AuditPerson>,
    /// The type of what it is about.
    pub subject_type: String,
    /// The id of what it is about, or a setting's key.
    pub subject_id: String,
    /// The name of what it is about: a person's, a group's, a team's or a diagram's, or the email of
    /// a pending invitation. `None` when it is gone and for what has no name.
    pub subject_name: Option<String>,
    /// What changed, as JSON.
    pub details: Box<RawValue>,
    /// The person an event about something else concerns.
    pub concerned_person: Option<AuditPerson>,
    /// The email of the invitation to a diagram the event is about, while it is pending.
    pub invited_email: Option<String>,
    /// Where the request came from, in the log of the instance only.
    pub client_address: Option<String>,
}

/// Where the audit log is read.
#[async_trait]
pub trait AuditRepository: Send + Sync {
    /// The newest `count` events of the log that fit the filter, the newest first, in one query.
    /// An invitation that has expired at `now` shows no email. Whoever asks was checked before.
    async fn read_events(
        &self,
        log: AuditLog<'_>,
        filter: &AuditFilter,
        count: u32,
        now: OffsetDateTime,
    ) -> Result<Vec<RecordedEvent>, AppError>;

    /// The id and name of everybody with an account whom the log names, in no order.
    async fn list_people(&self, log: AuditLog<'_>) -> Result<Vec<(String, String)>, AppError>;

    /// Stores the event of an export of the instance's log. Whoever asks was checked before.
    async fn record_instance_export(
        &self,
        format: ExportFormat,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Stores the event of an export of a team's log, refused as [`RoleCheck::judge`] does.
    async fn record_team_export(
        &self,
        role_check: RoleCheck<'_>,
        team_id: &str,
        format: ExportFormat,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Deletes at most `count` events of every log from before the moment, the oldest first, and
    /// answers how many it deleted (SV-12.6).
    async fn delete_events_before(
        &self,
        moment: OffsetDateTime,
        count: u32,
    ) -> Result<u64, AppError>;
}
