//! The port the proposals are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::proposal::{ChangeCounts, Proposal, ProposalEntry, SentThrough};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::api::idempotency::KeyedRequest;

/// The message a missing proposal answers with.
pub const PROPOSAL_NOT_FOUND_MESSAGE: &str = "There is no proposal with this id.";

/// A proposal to store, already checked. Not `Debug`, so its texts stay out of every log line.
#[derive(Clone)]
pub struct NewProposal {
    /// Its id, a UUID v7 of the moment it was sent.
    pub id: String,
    /// The diagram it is for.
    pub diagram_id: String,
    /// The title, trimmed.
    pub title: String,
    /// The message, `None` without one.
    pub message: Option<String>,
    /// The operations as JSON, with the ids the server gave.
    pub patch: String,
    /// The listed changes with their old values, as JSON.
    pub first_changes: String,
    /// How many changes it has.
    pub counts: ChangeCounts,
    /// What it was sent through.
    pub sent_through: SentThrough,
    /// When it was sent.
    pub created_at: OffsetDateTime,
}

/// What storing a proposal did.
pub enum AddOutcome {
    /// It is stored.
    Added(Box<ProposalEntry>),
    /// The diagram has as many open ones as it may have; nothing is stored.
    TooManyOpen,
}

/// What declining a proposal did.
pub enum DeclineOutcome {
    /// It is declined now.
    Declined(Box<ProposalEntry>),
    /// It was closed or expired already, as this says; nothing changed.
    NotOpen(Box<ProposalEntry>),
}

/// What reopening a proposal did.
pub enum ReopenOutcome {
    /// It is open again.
    Reopened(Box<ProposalEntry>),
    /// It was open already; nothing changed, its time neither.
    AlreadyOpen(Box<ProposalEntry>),
    /// The diagram has as many open ones as it may have; nothing changed.
    TooManyOpen,
}

/// Which proposals of a diagram a list has.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ProposalList {
    /// Those that wait for a decision.
    Open,
    /// The applied, declined and expired ones.
    Closed,
}

/// Which entries of a list to read, the newest first.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ProposalPage<'a> {
    /// Only those older than the one with this id, the last of the page before; `None` for the newest.
    pub after: Option<&'a str>,
    /// The most to read.
    pub most: i64,
}

/// Where proposals are stored. Each write judges the person's level in its own transaction, refused as
/// [`LevelCheck::judge`] does, and has the diagram's row locked from there on, so two decisions at the
/// same moment come one after the other. None changes anything of the diagram. The reads judge no level:
/// whoever calls them has asked. `now` tells which open ones are expired. A write answers `NotFound` when
/// the diagram has no such proposal.
#[async_trait]
pub trait ProposalRepository: Send + Sync {
    /// Stores the proposal as sent by the person of `level_check`, open for
    /// [`super::proposal::PROPOSAL_OPEN_FOR`]. With a request that has taken a key the key gets the
    /// proposal in the same transaction (AP-07.3); when the key is not the request's any more nothing
    /// is stored and it answers 409 `still_creating`.
    async fn add_proposal(
        &self,
        level_check: LevelCheck<'_>,
        new_proposal: NewProposal,
        keyed_request: Option<&KeyedRequest>,
    ) -> Result<AddOutcome, AppError>;

    /// A page of the diagram's proposals, without their patches.
    async fn list_proposals(
        &self,
        diagram_id: &str,
        list: ProposalList,
        page: ProposalPage<'_>,
        now: OffsetDateTime,
    ) -> Result<Vec<ProposalEntry>, AppError>;

    /// How many proposals of the diagram are open.
    async fn count_open_proposals(
        &self,
        diagram_id: &str,
        now: OffsetDateTime,
    ) -> Result<i64, AppError>;

    /// The proposal without its patch, of whichever diagram: the caller judges its `diagram_id`.
    async fn find_proposal_entry(
        &self,
        proposal_id: &str,
    ) -> Result<Option<ProposalEntry>, AppError>;

    /// The diagram's proposal with its patch.
    async fn find_proposal(
        &self,
        diagram_id: &str,
        proposal_id: &str,
    ) -> Result<Option<Proposal>, AppError>;

    /// Declines the open proposal for the person of `level_check`, with the reason if there is one.
    async fn decline_proposal(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        proposal_id: &str,
        reason: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<DeclineOutcome, AppError>;

    /// Opens a closed or expired proposal again, for [`super::proposal::PROPOSAL_OPEN_FOR`] from now,
    /// and clears the decision about it.
    async fn reopen_proposal(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        proposal_id: &str,
        now: OffsetDateTime,
    ) -> Result<ReopenOutcome, AppError>;

    /// Deletes the proposal, open or closed, for the person of `level_check`. One that somebody else
    /// sent, or a deleted account, needs the level edit, which is judged in the same transaction.
    async fn delete_proposal(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        proposal_id: &str,
    ) -> Result<(), AppError>;
}

/// The 404 a missing proposal answers with.
pub(crate) fn proposal_not_found() -> AppError {
    AppError::NotFound {
        message: PROPOSAL_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// The level that deleting a proposal needs, by whether the person sent it.
pub(crate) fn level_to_delete_proposal(is_own: bool) -> AccessLevel {
    if is_own {
        AccessLevel::Comment
    } else {
        AccessLevel::Edit
    }
}
