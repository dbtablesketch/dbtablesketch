//! What the people who have a diagram open are told of its proposals (PR-02.2).

use serde::Serialize;

/// What a stored write did to a proposal.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ProposalChange {
    /// A program sent it.
    Sent,
    /// Its changes are in the diagram.
    Applied,
    /// Somebody declined it.
    Declined,
    /// It is open again.
    Reopened,
    /// It is gone.
    Deleted,
}

/// A stored write that is to be told.
#[derive(Debug)]
pub struct ProposalNews {
    /// The proposal.
    pub proposal_id: String,
    /// What happened to it.
    pub change: ProposalChange,
    /// The name of who did it, for one that was sent the person whose token it was.
    pub user_name: String,
}

/// A `proposal` message. It says which proposal it is about and nothing of what is in it, and names a
/// person never by an email or a team.
#[derive(Debug, Serialize)]
pub struct ToldProposalEvent {
    /// The proposal.
    pub proposal_id: String,
    /// What happened to it.
    pub change: ProposalChange,
    /// The name of who did it.
    pub user_name: String,
    /// How many proposals of the diagram are open now.
    pub open_count: i64,
}
