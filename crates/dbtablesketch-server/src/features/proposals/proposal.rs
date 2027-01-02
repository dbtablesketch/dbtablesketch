//! What a proposal is, and the state it is in at a moment.

use serde::Serialize;
use time::{Duration, OffsetDateTime};

use crate::features::discussions::repository::Participant;

/// How long a proposal is open, from when it was sent or reopened (PR-06.1, PR-06.2).
pub const PROPOSAL_OPEN_FOR: Duration = Duration::days(30);

/// The most open proposals of one diagram (PR-01.4).
pub const MOST_OPEN_PROPOSALS: i64 = 100;

/// The time without the part below a second. As texts such times are in their own order, so a statement
/// can compare them, which is not so with a part below.
pub(crate) fn whole_second(time: OffsetDateTime) -> OffsetDateTime {
    time.replace_nanosecond(0).unwrap_or(time)
}

/// From which second on a proposal is expired that was sent or reopened at this time.
pub(crate) fn expiry_after(opened_at: OffsetDateTime) -> OffsetDateTime {
    whole_second(opened_at + PROPOSAL_OPEN_FOR)
}

/// The state of a proposal at a moment, as the API writes it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ProposalState {
    /// It waits for a decision.
    Open,
    /// Somebody applied it.
    Applied,
    /// Somebody declined it.
    Declined,
    /// Nobody decided in time. It is worked out from the time and stored nowhere.
    Expired,
}

/// What a proposal was sent through, as the API and the database write it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SentThrough {
    /// A request to `/v1`.
    Api,
    /// A tool of `/mcp`.
    Mcp,
}

impl SentThrough {
    /// The way as the API and the database write it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Api => "api",
            Self::Mcp => "mcp",
        }
    }

    /// The way this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Api, Self::Mcp]
            .into_iter()
            .find(|way| way.as_str() == text)
    }
}

/// How many changes a proposal had when it was sent (AP-07.4).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct ChangeCounts {
    /// Objects it adds, named schemas among them.
    pub added: i64,
    /// Objects it changes, named schemas among them.
    pub changed: i64,
    /// Objects it removes, named schemas among them.
    pub removed: i64,
    /// Changes of the layout alone.
    pub layout: i64,
}

/// What somebody decided. Not `Debug`, so the reason stays out of every log line.
#[derive(Clone, PartialEq, Eq)]
pub enum Decision {
    /// The patch is in the diagram.
    Applied {
        /// The diagram's revision with the patch.
        revision: i64,
        /// The version tagged just before, `None` when it was deleted (VH-07).
        version_id: Option<String>,
    },
    /// The diagram stays as it is.
    Declined {
        /// Why, as typed; `None` without a reason.
        reason: Option<String>,
    },
}

/// The end of a proposal that somebody decided about. Not `Debug`, as [`Decision`] is not.
#[derive(Clone, PartialEq, Eq)]
pub struct Closing {
    /// What was decided.
    pub decision: Decision,
    /// When.
    pub closed_at: OffsetDateTime,
    /// By whom, `None` when the account is deleted.
    pub closed_by: Option<Participant>,
}

/// A proposal without its patch, as a list shows it. Not `Debug`, so its texts stay out of every log
/// line.
#[derive(Clone, PartialEq, Eq)]
pub struct ProposalEntry {
    /// The proposal's id, a UUID v7. A list is in the order of the ids.
    pub id: String,
    /// The diagram it is for.
    pub diagram_id: String,
    /// The title as sent.
    pub title: String,
    /// The message as sent, `None` without one.
    pub message: Option<String>,
    /// How many changes it had when it was sent.
    pub counts: ChangeCounts,
    /// Whose token sent it, `None` when the account is deleted.
    pub sent_by: Option<Participant>,
    /// What it was sent through.
    pub sent_through: SentThrough,
    /// When it was sent.
    pub created_at: OffsetDateTime,
    /// From when on it is expired, if nobody has decided.
    pub expires_at: OffsetDateTime,
    /// The decision, `None` while there is none.
    pub closing: Option<Closing>,
}

impl ProposalEntry {
    /// The state at this moment. In the very second of `expires_at` an open one is expired (PR-06.1).
    pub fn state_at(&self, now: OffsetDateTime) -> ProposalState {
        match self.closing.as_ref().map(|closing| &closing.decision) {
            Some(Decision::Applied { .. }) => ProposalState::Applied,
            Some(Decision::Declined { .. }) => ProposalState::Declined,
            None if self.expires_at <= now => ProposalState::Expired,
            None => ProposalState::Open,
        }
    }
}

/// A proposal with its patch. Not `Debug`, as the entry is not.
#[derive(Clone, PartialEq, Eq)]
pub struct Proposal {
    /// Everything but the patch.
    pub entry: ProposalEntry,
    /// The operations as JSON, with the ids the server gave.
    pub patch: String,
    /// The listed changes with their old values when it was sent, as JSON.
    pub first_changes: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: PR-06.1
    #[test]
    fn pr_06_1_an_expiry_has_no_part_below_a_second() {
        let sent_at = OffsetDateTime::UNIX_EPOCH + Duration::milliseconds(1_250);
        assert_eq!(
            expiry_after(sent_at),
            OffsetDateTime::UNIX_EPOCH + Duration::days(30) + Duration::seconds(1)
        );
    }

    #[test]
    fn a_way_is_written_and_read_by_one_name() {
        for way in [SentThrough::Api, SentThrough::Mcp] {
            assert_eq!(SentThrough::parse(way.as_str()), Some(way));
            assert_eq!(
                serde_json::to_value(way).expect("a way is written"),
                way.as_str()
            );
        }
        assert_eq!(SentThrough::parse("app"), None);
    }
}
