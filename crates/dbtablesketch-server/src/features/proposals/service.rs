//! Sends proposals and reads them, for a program that has a token (PR-01, AP-07), and reads, applies, declines,
//! reopens and deletes them for a signed-in person (PR-04, PR-06, PR-07.1).

use std::sync::Arc;

use axum::extract::FromRef;
use serde_json::Value;
use time::OffsetDateTime;

use super::applying::{AppliedRevision, ApplyRequest};
use super::dto::ProposalListQuery;
use super::proposal::{ProposalEntry, ProposalState, SentThrough};
use super::proposal_texts::read_reason;
use super::repository::{
    AddOutcome, DeclineOutcome, NewProposal, ProposalPage, ProposalRepository, ReopenOutcome,
    proposal_not_found,
};
use super::told_event::{ProposalChange, ProposalNews};
use super::tried_patch::{TriedPatch, try_patch};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::service::AccessService;
use crate::features::accounts::repository::User;
use crate::features::api::idempotency::{IdempotencyService, KeyedRequest, MadeByKey, MadeOnce};
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::diagram_making::import_places::ImportPlaces;
use crate::features::diagrams::dto::wire_time;
use crate::features::diagrams::repository::DiagramListEntry;
use crate::features::diagrams::service::DiagramService;
use crate::features::discussions::dto::ParticipantBody;
use crate::features::discussions::service::is_uuid_v7;
use crate::features::live::service::LiveService;
use crate::state::AppState;

/// How many proposals a page of a list has (PR-02.1).
pub const PAGE_PROPOSAL_COUNT: usize = 50;

/// What a program proposes, its texts checked. Not `Debug`, so nothing of it is in a log line.
pub struct ProposalOrder {
    /// The title, trimmed.
    pub title: String,
    /// The message, `None` without one.
    pub message: Option<String>,
    /// The operations of the patch, with the ids its writer chose.
    pub operations: Vec<Value>,
    /// What it is sent through.
    pub sent_through: SentThrough,
}

/// A proposal as it is at the moment it was read. Not `Debug`, as the entry is not.
pub struct SeenProposal {
    /// Everything but the patch.
    pub entry: ProposalEntry,
    /// The state at that moment.
    pub state: ProposalState,
}

/// A proposal that was sent. Not `Debug`, as the entry is not.
pub struct SentProposal {
    /// The proposal as it is now.
    pub seen: SeenProposal,
    /// Whether an earlier request with the same key made it. It can be closed or expired by now.
    pub was_there_already: bool,
}

/// A proposal with its patch, as it is at the moment it was read. Not `Debug`, as the entry is not.
pub struct SeenProposalWithPatch {
    /// Everything but the patch.
    pub seen: SeenProposal,
    /// The operations as JSON, with the ids the server gave.
    pub patch: String,
    /// The listed changes with their old values when it was sent, as JSON.
    pub first_changes: String,
}

/// One page of a diagram's proposals. Not `Debug`, as the proposals are not.
pub struct ProposalListPage {
    /// The proposals, the newest first.
    pub proposals: Vec<SeenProposal>,
    /// The id of the last one when there are more after it.
    pub next_after: Option<String>,
    /// How many proposals of the diagram are open.
    pub open_count: i64,
}

/// Sends and reads proposals, and decides about them.
#[derive(Clone)]
pub struct ProposalService {
    proposals: Arc<dyn ProposalRepository>,
    diagrams: DiagramService,
    access: AccessService,
    idempotency: IdempotencyService,
    /// Applies them, in the order of every other change of the diagram, and tells who has it open.
    live: LiveService,
    clock: Arc<dyn Clock>,
    import_places: Arc<ImportPlaces>,
    /// The largest document the server stores (SV-05.8).
    max_diagram_bytes: usize,
}

impl FromRef<AppState> for ProposalService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            proposals: state.proposals.clone(),
            diagrams: DiagramService::from_ref(state),
            access: AccessService::from_ref(state),
            idempotency: IdempotencyService::from_ref(state),
            live: LiveService::from_ref(state),
            clock: state.clock.clone(),
            import_places: state.import_places.clone(),
            max_diagram_bytes: state.max_diagram_bytes,
        }
    }
}

impl ProposalService {
    /// The diagram of the token's place that the person may send a proposal for (row T5): 404 when they
    /// cannot open it there, 403 `forbidden` with a level below comment.
    pub async fn find_open_to_proposals(
        &self,
        sender: &User,
        team_id: Option<&str>,
        diagram_id: &str,
    ) -> Result<DiagramListEntry, AppError> {
        let diagram = self
            .diagrams
            .find_in_place(sender, team_id, diagram_id)
            .await?;
        LevelCheck::new(&sender.id, AccessLevel::Comment).judge(Some(diagram.level))?;
        Ok(diagram)
    }

    /// Tries the patch on the diagram as it is now and stores the proposal, for a diagram that
    /// [`ProposalService::find_open_to_proposals`] just answered. The refusals are those of [`try_patch`],
    /// 409 `too_many_proposals` and 503 `busy`, and none stores anything. It goes on to its end when the
    /// client has hung up. With a key that made a proposal before it answers that one (AP-07.3).
    pub async fn send(
        &self,
        sender: &User,
        diagram: DiagramListEntry,
        order: ProposalOrder,
        keyed_request: Option<KeyedRequest>,
    ) -> Result<SentProposal, AppError> {
        let service = self.clone();
        let sender = sender.clone();
        // A request ends with its connection, a task does not.
        let (entry, was_there_already) = tokio::spawn(async move {
            match keyed_request {
                Some(keyed_request) => {
                    service
                        .send_once(sender, diagram, order, keyed_request)
                        .await
                }
                None => service
                    .send_in_a_place(&sender, &diagram, order, None)
                    .await
                    .map(|entry| (entry, false)),
            }
        })
        .await
        .map_err(AppError::internal)??;
        Ok(SentProposal {
            seen: self.seen_now(entry),
            was_there_already,
        })
    }

    /// As [`ProposalService::send`], for the first request with this key alone, and whether this was not
    /// the first.
    async fn send_once(
        &self,
        sender: User,
        diagram: DiagramListEntry,
        order: ProposalOrder,
        keyed_request: KeyedRequest,
    ) -> Result<(ProposalEntry, bool), AppError> {
        let service = self.clone();
        let taken_request = keyed_request.clone();
        let make = async move {
            service
                .send_in_a_place(&sender, &diagram, order, Some(&taken_request))
                .await
        };
        match self.idempotency.make_once(&keyed_request, make).await? {
            MadeOnce::Now(entry) => Ok((entry, false)),
            MadeOnce::Before(MadeByKey::Proposal(proposal_id)) => self
                .proposals
                .find_proposal_entry(&proposal_id)
                .await?
                .map(|entry| (entry, true))
                .ok_or_else(proposal_not_found),
            MadeOnce::Before(MadeByKey::Diagram(_)) => Err(AppError::IdempotencyKeyReused),
        }
    }

    /// As [`ProposalService::send`], once an import may run (AP-10.6). The level is judged again as the
    /// proposal is stored, since the patch can have waited and run for long.
    async fn send_in_a_place(
        &self,
        sender: &User,
        diagram: &DiagramListEntry,
        order: ProposalOrder,
        keyed_request: Option<&KeyedRequest>,
    ) -> Result<ProposalEntry, AppError> {
        // Kept until the proposal is stored, and taken before the document is read, which is large too.
        let _place = self.import_places.take().await?;
        let stored = self.diagrams.open_found(diagram).await?;
        let TriedPatch {
            patch,
            first_changes,
            counts,
            ..
        } = try_patch(
            stored.document,
            order.operations,
            self.clock.clone(),
            self.max_diagram_bytes,
        )
        .await?;
        let created_at = self.clock.now();
        let new_proposal = NewProposal {
            id: uuid_v7_at(created_at),
            diagram_id: diagram.id.clone(),
            title: order.title,
            message: order.message,
            patch,
            first_changes,
            counts,
            sent_through: order.sent_through,
            created_at,
        };
        let level_check = LevelCheck::new(&sender.id, AccessLevel::Comment);
        let outcome = self
            .proposals
            .add_proposal(level_check, new_proposal, keyed_request)
            .await?;
        match outcome {
            AddOutcome::Added(entry) => {
                let news = ProposalNews {
                    proposal_id: entry.id.clone(),
                    change: ProposalChange::Sent,
                    user_name: sender.name.clone(),
                };
                self.live.tell_proposal(&diagram.id, news).await;
                Ok(*entry)
            }
            AddOutcome::TooManyOpen => Err(AppError::TooManyProposals),
        }
    }

    /// The proposal as it is now, for a token that opens one place (row T6). An unknown one and one of a
    /// diagram the person cannot open there answer the same 404. PostgreSQL takes no zero byte in a text,
    /// so an id with one never reaches the database.
    pub async fn find_in_place(
        &self,
        reader: &User,
        team_id: Option<&str>,
        proposal_id: &str,
    ) -> Result<SeenProposal, AppError> {
        if proposal_id.contains('\0') {
            return Err(proposal_not_found());
        }
        let entry = self
            .proposals
            .find_proposal_entry(proposal_id)
            .await?
            .ok_or_else(proposal_not_found)?;
        let diagram = self
            .diagrams
            .find_in_place(reader, team_id, &entry.diagram_id)
            .await;
        diagram.map_err(|error| match error {
            AppError::NotFound { .. } => proposal_not_found(),
            error => error,
        })?;
        Ok(self.seen_now(entry))
    }

    /// A page of the diagram's open or closed proposals, for whoever can open it (PR-02.1).
    pub async fn list(
        &self,
        reader: &User,
        diagram_id: &str,
        query: &ProposalListQuery,
    ) -> Result<ProposalListPage, AppError> {
        self.access
            .require_level(reader, diagram_id, AccessLevel::View)
            .await?;
        let (list, after) = query.read()?;
        let page = ProposalPage {
            after,
            // One more, to know whether there is a next page.
            most: i64::try_from(PAGE_PROPOSAL_COUNT + 1).unwrap_or(i64::MAX),
        };
        let now = self.clock.now();
        let mut entries = self
            .proposals
            .list_proposals(diagram_id, list, page, now)
            .await?;
        let open_count = self.proposals.count_open_proposals(diagram_id, now).await?;
        let has_next_page = entries.len() > PAGE_PROPOSAL_COUNT;
        entries.truncate(PAGE_PROPOSAL_COUNT);
        let next_after = entries
            .last()
            .filter(|_| has_next_page)
            .map(|entry| entry.id.clone());
        Ok(ProposalListPage {
            proposals: entries
                .into_iter()
                .map(|entry| seen_at(entry, now))
                .collect(),
            next_after,
            open_count,
        })
    }

    /// The diagram's proposal with its patch, for whoever can open the diagram.
    pub async fn find_with_patch(
        &self,
        reader: &User,
        diagram_id: &str,
        proposal_id: &str,
    ) -> Result<SeenProposalWithPatch, AppError> {
        self.require_level_and_id(reader, diagram_id, proposal_id, AccessLevel::View)
            .await?;
        let proposal = self
            .proposals
            .find_proposal(diagram_id, proposal_id)
            .await?
            .ok_or_else(proposal_not_found)?;
        Ok(SeenProposalWithPatch {
            seen: self.seen_now(proposal.entry),
            patch: proposal.patch,
            first_changes: proposal.first_changes,
        })
    }

    /// Applies the open proposal to the diagram as it is now (PR-04.1), which needs edit: the version from
    /// before it, the changes and the proposal's new state are stored together or not at all. The refusals
    /// are those of [`LiveService::apply_proposal`] and 503 `busy`. It goes on to its end when the browser
    /// has hung up.
    pub async fn apply(
        &self,
        decider: &User,
        diagram_id: &str,
        proposal_id: &str,
        request: &ApplyRequest,
    ) -> Result<AppliedRevision, AppError> {
        self.require_level_and_id(decider, diagram_id, proposal_id, AccessLevel::Edit)
            .await?;
        let order = request.read(proposal_id)?;
        let write = {
            let service = self.clone();
            let (user_id, diagram_id) = (decider.id.clone(), diagram_id.to_owned());
            async move {
                // Taken before the diagram's lock, so that nobody's change waits for a place.
                let _place = service.import_places.take().await?;
                let applied = service
                    .live
                    .apply_proposal(&user_id, &diagram_id, order)
                    .await?;
                Ok((applied, Some(ProposalChange::Applied)))
            }
        };
        self.write_and_tell(decider, diagram_id, proposal_id, write)
            .await
    }

    /// Runs a write of the person's on the proposal, which answers what it changed when it stored
    /// something, and tells that to everybody who has the diagram open. Both go on to their end when the
    /// browser has hung up, so what is stored is always told.
    async fn write_and_tell<Answer: Send + 'static>(
        &self,
        user: &User,
        diagram_id: &str,
        proposal_id: &str,
        write: impl Future<Output = Result<(Answer, Option<ProposalChange>), AppError>> + Send + 'static,
    ) -> Result<Answer, AppError> {
        let live = self.live.clone();
        let user_name = user.name.clone();
        let (diagram_id, proposal_id) = (diagram_id.to_owned(), proposal_id.to_owned());
        // A request ends with its connection, a task does not.
        tokio::spawn(async move {
            let (answer, change) = write.await?;
            if let Some(change) = change {
                let news = ProposalNews {
                    proposal_id,
                    change,
                    user_name,
                };
                live.tell_proposal(&diagram_id, news).await;
            }
            Ok(answer)
        })
        .await
        .map_err(AppError::internal)?
    }

    /// Declines the open proposal (PR-04.5), which needs edit. One that is closed or expired answers 409
    /// `proposal_closed` and stays as it is (PR-04.7).
    pub async fn decline(
        &self,
        decider: &User,
        diagram_id: &str,
        proposal_id: &str,
        reason: &Value,
    ) -> Result<SeenProposal, AppError> {
        self.require_level_and_id(decider, diagram_id, proposal_id, AccessLevel::Edit)
            .await?;
        let reason = read_reason(reason)
            .map_err(|field_error| AppError::InvalidFields(vec![field_error]))?;
        let now = self.clock.now();
        let write = {
            let proposals = self.proposals.clone();
            let user_id = decider.id.clone();
            let (diagram_id, proposal_id) = (diagram_id.to_owned(), proposal_id.to_owned());
            async move {
                let level_check = LevelCheck::new(&user_id, AccessLevel::Edit);
                let outcome = proposals
                    .decline_proposal(
                        level_check,
                        &diagram_id,
                        &proposal_id,
                        reason.as_deref(),
                        now,
                    )
                    .await?;
                match outcome {
                    DeclineOutcome::Declined(entry) => {
                        Ok((seen_at(*entry, now), Some(ProposalChange::Declined)))
                    }
                    DeclineOutcome::NotOpen(entry) => Err(proposal_closed(seen_at(*entry, now))),
                }
            }
        };
        self.write_and_tell(decider, diagram_id, proposal_id, write)
            .await
    }

    /// Opens a closed or expired proposal again for 30 days (PR-04.6, PR-06.2), which needs edit. An open
    /// one stays as it is, and a diagram with 100 open ones answers 409 `too_many_proposals` (PR-01.4).
    pub async fn reopen(
        &self,
        decider: &User,
        diagram_id: &str,
        proposal_id: &str,
    ) -> Result<SeenProposal, AppError> {
        self.require_level_and_id(decider, diagram_id, proposal_id, AccessLevel::Edit)
            .await?;
        let now = self.clock.now();
        let write = {
            let proposals = self.proposals.clone();
            let user_id = decider.id.clone();
            let (diagram_id, proposal_id) = (diagram_id.to_owned(), proposal_id.to_owned());
            async move {
                let level_check = LevelCheck::new(&user_id, AccessLevel::Edit);
                let outcome = proposals
                    .reopen_proposal(level_check, &diagram_id, &proposal_id, now)
                    .await?;
                match outcome {
                    ReopenOutcome::Reopened(entry) => {
                        Ok((seen_at(*entry, now), Some(ProposalChange::Reopened)))
                    }
                    ReopenOutcome::AlreadyOpen(entry) => Ok((seen_at(*entry, now), None)),
                    ReopenOutcome::TooManyOpen => Err(AppError::TooManyProposals),
                }
            }
        };
        self.write_and_tell(decider, diagram_id, proposal_id, write)
            .await
    }

    /// Deletes the proposal, open or closed (PR-06.3): one's own with comment, and anybody's with edit,
    /// which the store judges.
    pub async fn delete(
        &self,
        user: &User,
        diagram_id: &str,
        proposal_id: &str,
    ) -> Result<(), AppError> {
        self.require_level_and_id(user, diagram_id, proposal_id, AccessLevel::Comment)
            .await?;
        let write = {
            let proposals = self.proposals.clone();
            let user_id = user.id.clone();
            let (diagram_id, proposal_id) = (diagram_id.to_owned(), proposal_id.to_owned());
            async move {
                let level_check = LevelCheck::new(&user_id, AccessLevel::Comment);
                proposals
                    .delete_proposal(level_check, &diagram_id, &proposal_id)
                    .await?;
                Ok(((), Some(ProposalChange::Deleted)))
            }
        };
        self.write_and_tell(user, diagram_id, proposal_id, write)
            .await
    }

    /// Judges the level first, so whoever has none hears of no proposal. No proposal has another kind of
    /// id than a UUID v7, and PostgreSQL refuses some texts with an error.
    async fn require_level_and_id(
        &self,
        user: &User,
        diagram_id: &str,
        proposal_id: &str,
        needed_level: AccessLevel,
    ) -> Result<(), AppError> {
        self.access
            .require_level(user, diagram_id, needed_level)
            .await?;
        if is_uuid_v7(proposal_id) {
            Ok(())
        } else {
            Err(proposal_not_found())
        }
    }

    fn seen_now(&self, entry: ProposalEntry) -> SeenProposal {
        seen_at(entry, self.clock.now())
    }
}

fn seen_at(entry: ProposalEntry, now: OffsetDateTime) -> SeenProposal {
    let state = entry.state_at(now);
    SeenProposal { entry, state }
}

/// 409 `proposal_closed` unless the proposal is open at this moment.
pub(crate) fn require_open(entry: ProposalEntry, now: OffsetDateTime) -> Result<(), AppError> {
    let seen = seen_at(entry, now);
    if seen.state == ProposalState::Open {
        Ok(())
    } else {
        Err(proposal_closed(seen))
    }
}

/// The 409 for a decision about a proposal that is not open any more: the state, and who decided when
/// (PR-04.7). It says nothing of the reason.
pub(crate) fn proposal_closed(seen: SeenProposal) -> AppError {
    let (closed_at, closed_by) = match seen.entry.closing {
        Some(closing) => (Some(closing.closed_at), closing.closed_by),
        None => (None, None),
    };
    match closed_at.map(wire_time).transpose() {
        Ok(closed_at) => AppError::ProposalClosed {
            state: seen.state,
            closed_at,
            closed_by: closed_by.map(ParticipantBody::from),
        },
        Err(error) => error,
    }
}
