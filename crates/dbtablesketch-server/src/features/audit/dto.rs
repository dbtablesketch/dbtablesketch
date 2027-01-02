//! The bodies of the audit log's endpoints. A JSON export holds the same events as the list.

use serde::Serialize;
use serde_json::value::RawValue;

use super::kind::AuditSubject;
use super::repository::{AuditPerson, RecordedEvent};
use super::service::AuditPage;
use crate::error::AppError;
use crate::features::diagrams::dto::wire_time;

/// A person of an event.
#[derive(Debug, Serialize)]
pub struct AuditPersonBody {
    /// The person's id.
    pub id: String,
    /// The name they have now, null once their account is deleted.
    pub name: Option<String>,
    /// Whether their account is deleted.
    pub is_deleted: bool,
}

impl From<AuditPerson> for AuditPersonBody {
    fn from(person: AuditPerson) -> Self {
        Self {
            is_deleted: person.name.is_none(),
            id: person.id,
            name: person.name,
        }
    }
}

/// What an event is about.
#[derive(Debug, Serialize)]
pub struct AuditSubjectBody {
    /// `team`, `user`, `group`, `invitation`, `diagram`, `api_token`, `setting` or `instance`.
    #[serde(rename = "type")]
    pub subject_type: String,
    /// Its id, or a setting's key.
    pub id: String,
    /// The name it has now, for an invitation the email while it is pending. Null for a setting and
    /// the instance, which have none, and for an API token, whose name is in the details.
    pub name: Option<String>,
    /// Whether it is gone: deleted, or for an invitation used, revoked or expired.
    pub is_deleted: bool,
}

/// An event.
#[derive(Debug, Serialize)]
pub struct AuditEventBody {
    /// The event's id.
    pub id: String,
    /// When it happened.
    pub at: String,
    /// What happened.
    pub kind: String,
    /// Who did it, null for the operator of the server and for whoever failed to sign in.
    pub person: Option<AuditPersonBody>,
    /// What it is about.
    pub subject: AuditSubjectBody,
    /// What changed.
    pub details: Box<RawValue>,
    /// The person an event about something else concerns, whose level on a diagram changed for
    /// example.
    pub concerned_person: Option<AuditPersonBody>,
    /// The email of the invitation to a diagram that `details` names, while it is pending.
    pub invited_email: Option<String>,
    /// Where the request came from. Never there in a team's log (SV-12.5).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub client_address: Option<String>,
}

impl AuditEventBody {
    /// The event as the API answers it.
    pub fn from_event(event: RecordedEvent) -> Result<Self, AppError> {
        let has_no_name = [
            AuditSubject::ApiToken,
            AuditSubject::Setting,
            AuditSubject::Instance,
        ]
        .iter()
        .any(|subject| subject.as_str() == event.subject_type);
        Ok(Self {
            id: event.id,
            at: wire_time(event.at)?,
            kind: event.kind,
            person: event.person.map(AuditPersonBody::from),
            subject: AuditSubjectBody {
                is_deleted: event.subject_name.is_none() && !has_no_name,
                subject_type: event.subject_type,
                id: event.subject_id,
                name: event.subject_name,
            },
            details: event.details,
            concerned_person: event.concerned_person.map(AuditPersonBody::from),
            invited_email: event.invited_email,
            client_address: event.client_address,
        })
    }
}

/// The answer of the list.
#[derive(Debug, Serialize)]
pub struct AuditPageBody {
    /// The events, the newest first.
    pub events: Vec<AuditEventBody>,
    /// What to send as `cursor` for the next page, null on the last one.
    pub next_cursor: Option<String>,
}

impl AuditPageBody {
    /// The page as the API answers it.
    pub fn from_page(page: AuditPage) -> Result<Self, AppError> {
        Ok(Self {
            events: page
                .events
                .into_iter()
                .map(AuditEventBody::from_event)
                .collect::<Result<_, _>>()?,
            next_cursor: page
                .next_cursor
                .map(|cursor| cursor.to_text())
                .transpose()?,
        })
    }
}

/// A person to filter by.
#[derive(Debug, Serialize)]
pub struct AuditPersonChoiceBody {
    /// The person's id, to send as `person_id`.
    pub id: String,
    /// The person's name.
    pub name: String,
}
