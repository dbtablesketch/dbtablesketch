//! The wire shapes of proposals in the app. Those of `/v1` are its own (`features/api/dto.rs`), and name
//! no person. None that holds a text is `Debug`, so no text reaches a log line by accident.

use std::borrow::Cow;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use serde_json::value::RawValue;

use super::applying::AppliedRevision;
use super::proposal::{ChangeCounts, Decision, ProposalState, SentThrough};
use super::repository::ProposalList;
use super::service::{ProposalListPage, SeenProposal, SeenProposalWithPatch};
use crate::error::{AppError, FieldError};
use crate::features::diagrams::dto::wire_time;
use crate::features::discussions::dto::ParticipantBody;
use crate::features::discussions::service::is_uuid_v7;

const STATE_UNKNOWN: FieldError = FieldError {
    field: Cow::Borrowed("state"),
    code: "state_unknown",
    message: "Choose open or closed.",
};

const AFTER_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("after"),
    code: "after_invalid",
    message: "Give the next_after of an earlier answer.",
};

/// The query of the list, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct ProposalListQuery {
    /// `open` or `closed`, open without one.
    pub state: Option<String>,
    /// The id of the last proposal of the page before.
    pub after: Option<String>,
}

impl ProposalListQuery {
    /// Which list to read, and after which proposal; 422 `invalid_fields` with every field that cannot
    /// be read.
    pub fn read(&self) -> Result<(ProposalList, Option<&str>), AppError> {
        let list = match self.state.as_deref() {
            None | Some("open") => Ok(ProposalList::Open),
            Some("closed") => Ok(ProposalList::Closed),
            Some(_) => Err(STATE_UNKNOWN),
        };
        let after = match self.after.as_deref() {
            Some(id) if !is_uuid_v7(id) => Err(AFTER_INVALID),
            after => Ok(after),
        };
        match (list, after) {
            (Ok(list), Ok(after)) => Ok((list, after)),
            (list, after) => Err(AppError::InvalidFields(
                [list.err(), after.err()].into_iter().flatten().collect(),
            )),
        }
    }
}

/// The body of `POST .../decline` (PR-04.5).
#[derive(Deserialize)]
pub struct DeclineRequest {
    /// Why, `null` or left out for no reason; any JSON value is read, so a wrong one has its own error
    /// code.
    #[serde(default)]
    pub reason: Value,
}

/// The answer of `POST .../apply` (PR-04.1).
#[derive(Serialize)]
pub struct AppliedBody {
    /// The diagram's revision with the changes.
    pub revision: i64,
    /// The version tagged just before them.
    pub version_id: String,
}

impl From<AppliedRevision> for AppliedBody {
    fn from(applied: AppliedRevision) -> Self {
        Self {
            revision: applied.revision,
            version_id: applied.version_id,
        }
    }
}

/// A proposal without its patch.
#[derive(Serialize)]
pub struct ProposalBody {
    /// The proposal's id.
    pub id: String,
    /// The title as sent.
    pub title: String,
    /// The message as sent, `null` without one.
    pub message: Option<String>,
    /// `open`, `applied`, `declined` or `expired`.
    pub state: ProposalState,
    /// How many changes it had when it was sent.
    pub counts: ChangeCounts,
    /// Whose token sent it, `null` when the account was deleted.
    pub sent_by: Option<ParticipantBody>,
    /// What it was sent through, `api` or `mcp`.
    pub sent_through: SentThrough,
    /// When it was sent, as RFC 3339 text.
    pub created_at: String,
    /// When it expires, or did, as RFC 3339 text, if nobody decides before.
    pub expires_at: String,
    /// When somebody decided, as RFC 3339 text, `null` while nobody has.
    pub closed_at: Option<String>,
    /// Who decided, `null` while nobody has and when the account was deleted.
    pub closed_by: Option<ParticipantBody>,
    /// Why it was declined, `null` without a reason.
    pub decline_reason: Option<String>,
    /// The diagram's revision with the changes, `null` for one that is not applied.
    pub applied_revision: Option<i64>,
    /// The version tagged just before they were applied, `null` for one that is not applied and once
    /// that version is deleted.
    pub applied_version_id: Option<String>,
}

impl ProposalBody {
    /// The answer for a proposal as it was just read.
    pub fn from_seen(seen: SeenProposal) -> Result<Self, AppError> {
        let SeenProposal { entry, state } = seen;
        let mut body = Self {
            id: entry.id,
            title: entry.title,
            message: entry.message,
            state,
            counts: entry.counts,
            sent_by: entry.sent_by.map(ParticipantBody::from),
            sent_through: entry.sent_through,
            created_at: wire_time(entry.created_at)?,
            expires_at: wire_time(entry.expires_at)?,
            closed_at: None,
            closed_by: None,
            decline_reason: None,
            applied_revision: None,
            applied_version_id: None,
        };
        if let Some(closing) = entry.closing {
            body.closed_at = Some(wire_time(closing.closed_at)?);
            body.closed_by = closing.closed_by.map(ParticipantBody::from);
            match closing.decision {
                Decision::Applied {
                    revision,
                    version_id,
                } => {
                    body.applied_revision = Some(revision);
                    body.applied_version_id = version_id;
                }
                Decision::Declined { reason } => body.decline_reason = reason,
            }
        }
        Ok(body)
    }
}

/// A proposal with its patch, named as `patch.review` of the core takes it.
#[derive(Serialize)]
pub struct ProposalWithPatchBody {
    /// Everything but the patch.
    #[serde(flatten)]
    pub proposal: ProposalBody,
    /// The operations as stored, with the ids the server gave.
    pub ops: Box<RawValue>,
    /// The listed changes with their old values when it was sent, as stored.
    pub first_changes: Box<RawValue>,
}

impl ProposalWithPatchBody {
    /// The answer for a proposal as it was just read.
    pub fn from_seen(seen: SeenProposalWithPatch) -> Result<Self, AppError> {
        Ok(Self {
            proposal: ProposalBody::from_seen(seen.seen)?,
            ops: RawValue::from_string(seen.patch).map_err(AppError::internal)?,
            first_changes: RawValue::from_string(seen.first_changes).map_err(AppError::internal)?,
        })
    }
}

/// One page of a list of proposals.
#[derive(Serialize)]
pub struct ProposalListBody {
    /// The proposals, the newest first.
    pub proposals: Vec<ProposalBody>,
    /// What to send as `after` for the next page, `null` on the last one.
    pub next_after: Option<String>,
    /// How many proposals of the diagram are open, whichever list this is.
    pub open_count: i64,
}

impl ProposalListBody {
    /// The wire shape of a page.
    pub fn from_page(page: ProposalListPage) -> Result<Self, AppError> {
        Ok(Self {
            proposals: page
                .proposals
                .into_iter()
                .map(ProposalBody::from_seen)
                .collect::<Result<Vec<_>, AppError>>()?,
            next_after: page.next_after,
            open_count: page.open_count,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SOME_ID: &str = "0193b8a0-0000-7000-8000-000000000001";

    #[test]
    fn a_query_names_a_list_and_a_proposal_and_any_other_is_refused() {
        let query = |state: Option<&str>, after: Option<&str>| ProposalListQuery {
            state: state.map(str::to_owned),
            after: after.map(str::to_owned),
        };
        for (state, after, list) in [
            (None, None, ProposalList::Open),
            (Some("open"), Some(SOME_ID), ProposalList::Open),
            (Some("closed"), None, ProposalList::Closed),
        ] {
            let asked = query(state, after);
            assert_eq!(asked.read().expect("the query is read"), (list, after));
        }
        for (state, after, expected_errors) in [
            (Some("expired"), None, vec![STATE_UNKNOWN]),
            (Some(""), Some(SOME_ID), vec![STATE_UNKNOWN]),
            (None, Some("7"), vec![AFTER_INVALID]),
            (None, Some("\0"), vec![AFTER_INVALID]),
            (Some("all"), Some(""), vec![STATE_UNKNOWN, AFTER_INVALID]),
        ] {
            match query(state, after).read() {
                Err(AppError::InvalidFields(field_errors)) => {
                    assert_eq!(field_errors, expected_errors);
                }
                _ => panic!("{state:?} and {after:?} are refused"),
            }
        }
    }
}
