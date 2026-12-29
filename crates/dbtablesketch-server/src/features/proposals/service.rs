//! Sends proposals and reads them, for a program that has a token (PR-01, AP-07).

use std::sync::Arc;

use axum::extract::FromRef;
use serde_json::Value;

use super::proposal::{ProposalEntry, ProposalState, SentThrough};
use super::repository::{AddOutcome, NewProposal, ProposalRepository, proposal_not_found};
use super::tried_patch::{TriedPatch, try_patch};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::accounts::repository::User;
use crate::features::api::idempotency::{IdempotencyService, KeyedRequest, MadeByKey, MadeOnce};
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::diagram_making::import_places::ImportPlaces;
use crate::features::diagrams::repository::DiagramListEntry;
use crate::features::diagrams::service::DiagramService;
use crate::state::AppState;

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

/// Sends and reads proposals.
#[derive(Clone)]
pub struct ProposalService {
    proposals: Arc<dyn ProposalRepository>,
    diagrams: DiagramService,
    idempotency: IdempotencyService,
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
            idempotency: IdempotencyService::from_ref(state),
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
    ) -> Result<SeenProposal, AppError> {
        let service = self.clone();
        let sender = sender.clone();
        // A request ends with its connection, a task does not.
        let entry = tokio::spawn(async move {
            match keyed_request {
                Some(keyed_request) => {
                    service
                        .send_once(sender, diagram, order, keyed_request)
                        .await
                }
                None => {
                    service
                        .send_in_a_place(&sender, &diagram, order, None)
                        .await
                }
            }
        })
        .await
        .map_err(AppError::internal)??;
        Ok(self.seen_now(entry))
    }

    /// As [`ProposalService::send`], for the first request with this key alone.
    async fn send_once(
        &self,
        sender: User,
        diagram: DiagramListEntry,
        order: ProposalOrder,
        keyed_request: KeyedRequest,
    ) -> Result<ProposalEntry, AppError> {
        let service = self.clone();
        let taken_request = keyed_request.clone();
        let make = async move {
            service
                .send_in_a_place(&sender, &diagram, order, Some(&taken_request))
                .await
        };
        match self.idempotency.make_once(&keyed_request, make).await? {
            MadeOnce::Now(entry) => Ok(entry),
            MadeOnce::Before(MadeByKey::Proposal(proposal_id)) => self
                .proposals
                .find_proposal_entry(&proposal_id)
                .await?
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
            AddOutcome::Added(entry) => Ok(*entry),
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

    fn seen_now(&self, entry: ProposalEntry) -> SeenProposal {
        let state = entry.state_at(self.clock.now());
        SeenProposal { entry, state }
    }
}
