//! The statements of the proposals, the same on both databases, and what their rows mean. Only
//! [`SELECT_PROPOSAL`] reads a patch.

use super::read_time;
use crate::error::AppError;
use crate::features::discussions::repository::Participant;
use crate::features::proposals::proposal::{
    ChangeCounts, Closing, Decision, Proposal, ProposalEntry, SentThrough,
};
use crate::features::proposals::repository::ProposalList;

/// Adds an open proposal.
pub(super) const INSERT_PROPOSAL: &str = "INSERT INTO proposals \
     (id, diagram_id, title, message, patch, first_changes, added_count, changed_count, \
     removed_count, layout_count, sent_by, sent_through, created_at, expires_at, state) \
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'open')";

/// How many proposals of the diagram `$1` are open at the time `$2`.
pub(super) const COUNT_OPEN: &str = "SELECT COUNT(*) FROM proposals \
     WHERE diagram_id = $1 AND state = 'open' AND expires_at > $2";

/// Who sent the proposal `$2` of the diagram `$1`.
pub(super) const SELECT_SENDER: &str =
    "SELECT sent_by FROM proposals WHERE diagram_id = $1 AND id = $2";

/// Declines the proposal `$1` at the time `$2` by the person `$3` with the reason `$4`.
pub(super) const DECLINE_PROPOSAL: &str = "UPDATE proposals \
     SET state = 'declined', closed_at = $2, closed_by = $3, decline_reason = $4 WHERE id = $1";

/// Closes the proposal `$1` as applied at the time `$2` by the person `$3`, with the revision `$4` that has
/// its changes and the version `$5` from before them.
pub(super) const APPLY_PROPOSAL: &str = "UPDATE proposals \
     SET state = 'applied', closed_at = $2, closed_by = $3, applied_revision = $4, \
     applied_version_id = $5 WHERE id = $1";

/// Opens the proposal `$1` again until the time `$2`.
pub(super) const REOPEN_PROPOSAL: &str = "UPDATE proposals \
     SET state = 'open', expires_at = $2, closed_at = NULL, closed_by = NULL, \
     decline_reason = NULL, applied_revision = NULL, applied_version_id = NULL WHERE id = $1";

pub(super) const DELETE_PROPOSAL: &str = "DELETE FROM proposals WHERE id = $1";

/// The query for an [`EntryRow`] of each proposal the rest of the statement names, with more columns
/// when some are given.
macro_rules! select_entries_sql {
    ($more_columns:literal, $rest:literal) => {
        concat!(
            "SELECT proposals.id, proposals.diagram_id, proposals.title, proposals.message, \
             proposals.added_count, proposals.changed_count, proposals.removed_count, \
             proposals.layout_count, proposals.sent_through, proposals.created_at, \
             proposals.expires_at, proposals.state, proposals.closed_at, proposals.decline_reason, \
             proposals.applied_revision, proposals.applied_version_id, \
             senders.id AS sender_id, senders.name AS sender_name, \
             sender_avatars.avatar_id AS sender_avatar_id, \
             closers.id AS closer_id, closers.name AS closer_name, \
             closer_avatars.avatar_id AS closer_avatar_id",
            $more_columns,
            " FROM proposals \
             LEFT JOIN users AS senders ON senders.id = proposals.sent_by \
             LEFT JOIN user_avatars AS sender_avatars ON sender_avatars.user_id = senders.id \
             LEFT JOIN users AS closers ON closers.id = proposals.closed_by \
             LEFT JOIN user_avatars AS closer_avatars ON closer_avatars.user_id = closers.id ",
            $rest
        )
    };
}

/// The [`EntryRow`] of the proposal `$1`.
pub(super) const SELECT_ENTRY: &str = select_entries_sql!("", "WHERE proposals.id = $1");

/// The [`EntryRow`] of the proposal `$2` of the diagram `$1`.
pub(super) const SELECT_ENTRY_OF_DIAGRAM: &str =
    select_entries_sql!("", "WHERE proposals.diagram_id = $1 AND proposals.id = $2");

/// The [`ProposalRow`] of the proposal `$2` of the diagram `$1`.
pub(super) const SELECT_PROPOSAL: &str = select_entries_sql!(
    ", proposals.patch, proposals.first_changes",
    "WHERE proposals.diagram_id = $1 AND proposals.id = $2"
);

const LIST_OPEN: &str = select_entries_sql!(
    "",
    "WHERE proposals.diagram_id = $1 AND proposals.state = 'open' AND proposals.expires_at > $2 \
     AND (CAST($3 AS TEXT) IS NULL OR proposals.id < $3) ORDER BY proposals.id DESC LIMIT $4"
);

const LIST_CLOSED: &str = select_entries_sql!(
    "",
    "WHERE proposals.diagram_id = $1 AND (proposals.state <> 'open' OR proposals.expires_at <= $2) \
     AND (CAST($3 AS TEXT) IS NULL OR proposals.id < $3) ORDER BY proposals.id DESC LIMIT $4"
);

/// The statement for the newest `$4` proposals of the diagram `$1` in this list at the time `$2`, older
/// than the proposal `$3` unless that is `NULL`.
pub(super) fn list_statement(list: ProposalList) -> &'static str {
    match list {
        ProposalList::Open => LIST_OPEN,
        ProposalList::Closed => LIST_CLOSED,
    }
}

/// A proposal without its patch.
#[derive(sqlx::FromRow)]
pub(super) struct EntryRow {
    id: String,
    diagram_id: String,
    title: String,
    message: Option<String>,
    added_count: i64,
    changed_count: i64,
    removed_count: i64,
    layout_count: i64,
    sent_through: String,
    created_at: String,
    expires_at: String,
    state: String,
    closed_at: Option<String>,
    decline_reason: Option<String>,
    applied_revision: Option<i64>,
    applied_version_id: Option<String>,
    sender_id: Option<String>,
    sender_name: Option<String>,
    sender_avatar_id: Option<String>,
    closer_id: Option<String>,
    closer_name: Option<String>,
    closer_avatar_id: Option<String>,
}

/// A proposal with its patch.
#[derive(sqlx::FromRow)]
pub(super) struct ProposalRow {
    #[sqlx(flatten)]
    entry: EntryRow,
    patch: String,
    first_changes: String,
}

impl EntryRow {
    pub(super) fn into_entry(self) -> Result<ProposalEntry, AppError> {
        let decision = match (self.state.as_str(), self.applied_revision) {
            ("open", _) => None,
            ("applied", Some(revision)) => Some(Decision::Applied {
                revision,
                version_id: self.applied_version_id,
            }),
            ("declined", _) => Some(Decision::Declined {
                reason: self.decline_reason,
            }),
            _ => {
                return Err(AppError::internal(
                    "a stored state is one of the three, and an applied one has its revision",
                ));
            }
        };
        let closing = match (decision, self.closed_at) {
            (None, _) => None,
            (Some(decision), Some(closed_at)) => Some(Closing {
                decision,
                closed_at: read_time(&closed_at)?,
                closed_by: participant(self.closer_id, self.closer_name, self.closer_avatar_id),
            }),
            (Some(_), None) => {
                return Err(AppError::internal("a closed proposal has the time of it"));
            }
        };
        Ok(ProposalEntry {
            id: self.id,
            diagram_id: self.diagram_id,
            title: self.title,
            message: self.message,
            counts: ChangeCounts {
                added: self.added_count,
                changed: self.changed_count,
                removed: self.removed_count,
                layout: self.layout_count,
            },
            sent_by: participant(self.sender_id, self.sender_name, self.sender_avatar_id),
            sent_through: SentThrough::parse(&self.sent_through)
                .ok_or_else(|| AppError::internal("a stored way is api or mcp"))?,
            created_at: read_time(&self.created_at)?,
            expires_at: read_time(&self.expires_at)?,
            closing,
        })
    }
}

impl ProposalRow {
    pub(super) fn into_proposal(self) -> Result<Proposal, AppError> {
        Ok(Proposal {
            entry: self.entry.into_entry()?,
            patch: self.patch,
            first_changes: self.first_changes,
        })
    }
}

/// The person of a joined row, `None` when the account is deleted.
fn participant(
    id: Option<String>,
    name: Option<String>,
    avatar_id: Option<String>,
) -> Option<Participant> {
    Some(Participant {
        id: id?,
        name: name?,
        avatar_id,
    })
}
