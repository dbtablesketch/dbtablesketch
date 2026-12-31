//! The rules of live editing: who may join a diagram and change it, and when open diagrams are looked
//! after (RT-04).

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;
use dbtablesketch_core::model::Diagram;
use tokio::sync::{oneshot, watch};
use tokio::task::JoinSet;

use super::discussion_listeners::DiscussionWrite;
use super::live_diagram::{BatchAnswer, JoinAnswer, LiveStorage};
use super::messages::{PersonPosition, PresentPerson};
use super::open_connections::ConnectionPlace;
use super::open_diagrams::OpenDiagrams;
use super::present_people::PresencePlace;
use super::sent_batch::SentBatch;
use super::shared_drawings::DrawingPlace;
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::repository::{AccessRepository, PersonOnDiagram};
use crate::features::auth::current_user::CurrentUser;
use crate::features::diagrams::service::{SavedDiagram, diagram_not_found};
use crate::features::discussions::told_event::DiscussionNews;
use crate::features::proposals::applying::{AppliedRevision, ApplyOrder};
use crate::features::proposals::told_event::ProposalNews;
use crate::state::AppState;

/// Joins diagrams and takes batches for signed-in people, with the ports it needs.
#[derive(Clone)]
pub struct LiveService {
    open_diagrams: Arc<OpenDiagrams>,
    access: Arc<dyn AccessRepository>,
    storage: LiveStorage,
}

impl FromRef<AppState> for LiveService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            open_diagrams: state.open_diagrams.clone(),
            access: state.access.clone(),
            storage: LiveStorage {
                batches: state.batches.clone(),
                diagrams: state.diagrams.clone(),
                discussions: state.discussions.clone(),
                proposals: state.proposals.clone(),
                clock: state.clock.clone(),
                max_diagram_bytes: state.max_diagram_bytes,
                code_readings: state.open_diagrams.code_readings.clone(),
            },
        }
    }
}

/// How many old batches are deleted at once, so that no change waits long for the database.
const SWEEP_STEP: i64 = 1_000;

impl LiveService {
    /// The person receives the diagram's batches from now on, and those after `revision` at once.
    /// Needs view; without a level the diagram answers as a missing one.
    pub async fn join(
        &self,
        user_id: &str,
        diagram_id: &str,
        revision: i64,
    ) -> Result<JoinAnswer, AppError> {
        let level = self.require_view(user_id, diagram_id).await?;
        let diagram = self.open_diagrams.diagram(diagram_id);
        diagram.join(&self.storage, user_id, level, revision).await
    }

    /// Shows the person to everybody who has the diagram open, for as long as the place is held, and
    /// answers who is there now, the person last. Only for a connection that has joined.
    pub(super) async fn show_person(
        &self,
        user_id: &str,
        diagram_id: &str,
        connection_id: &str,
        access: AccessLevel,
    ) -> Result<(PresencePlace, Vec<Arc<PresentPerson>>), AppError> {
        let person = self.find_person(user_id, diagram_id).await?;
        let diagram = self.open_diagrams.diagram(diagram_id);
        Ok(diagram.present_people.join(PresentPerson {
            connection_id: connection_id.to_owned(),
            user_id: user_id.to_owned(),
            name: person.name,
            avatar_id: person.avatar_id,
            access,
            is_guest: person.is_guest,
            position: PersonPosition::default(),
        }))
    }

    /// A place among those who draw for each other, for as long as it is held. Only for a connection that
    /// has joined.
    pub(super) fn drawing_place(&self, diagram_id: &str, connection_id: &str) -> DrawingPlace {
        let diagram = self.open_diagrams.diagram(diagram_id);
        diagram.shared_drawings.join(connection_id)
    }

    /// What the others are told of the person.
    pub(super) async fn find_person(
        &self,
        user_id: &str,
        diagram_id: &str,
    ) -> Result<PersonOnDiagram, AppError> {
        self.access
            .find_person(user_id, diagram_id)
            .await?
            .ok_or_else(diagram_not_found)
    }

    /// Gives the batch its place in the diagram's order, stores it and then tells everybody. Without a
    /// level the diagram answers as a missing one, and below edit the batch is refused.
    ///
    /// The work goes on when the caller stops waiting, as when the sender's connection ends.
    pub async fn accept(
        &self,
        user_id: &str,
        diagram_id: &str,
        sent: SentBatch,
    ) -> Result<BatchAnswer, AppError> {
        let level = self.require_view(user_id, diagram_id).await?;
        let diagram = self.open_diagrams.diagram(diagram_id);
        let storage = self.storage.clone();
        let user_id = user_id.to_owned();
        tokio::spawn(async move {
            let sent = Arc::new(sent);
            diagram.accept(&storage, &user_id, level, sent).await
        })
        .await
        .map_err(AppError::internal)?
    }

    /// Whether somebody on this server receives the diagram's batches, so that a document saved as a
    /// whole has to go through [`LiveService::save_document`].
    pub async fn has_receivers(&self, diagram_id: &str) -> bool {
        match self.open_diagrams.find(diagram_id) {
            Some(diagram) => diagram.has_receivers().await,
            None => false,
        }
    }

    /// Saves a whole document from `base_revision` as one change that everybody is told (RT-07.4).
    /// `diagram` is the document as the core read it. Needs edit; an older revision answers
    /// `revision_conflict`, and a locked diagram `diagram_locked` unless the document is the same but for
    /// the lock (DM-12.6). Both change nothing.
    ///
    /// The work goes on when the caller stops waiting.
    pub async fn save_document(
        &self,
        user_id: &str,
        diagram_id: &str,
        base_revision: i64,
        document: String,
        diagram: Diagram,
    ) -> Result<SavedDiagram, AppError> {
        let level = self.access.find_level(user_id, diagram_id).await?;
        LevelCheck::new(user_id, AccessLevel::Edit).judge(level)?;
        let live_diagram = self.open_diagrams.diagram(diagram_id);
        let storage = self.storage.clone();
        let user_id = user_id.to_owned();
        tokio::spawn(async move {
            live_diagram
                .save_document(&storage, &user_id, base_revision, document, diagram)
                .await
        })
        .await
        .map_err(AppError::internal)?
    }

    /// Applies a proposal of the diagram as one change that everybody is told (PR-04.1). Needs edit, which is
    /// judged again as it is stored. It changes nothing and answers 409 `proposal_closed` when somebody
    /// decided first or it is expired, 409 `diagram_locked` while the diagram is locked (DM-12.7), 409
    /// `review_outdated`, `proposal_does_not_fit` or `no_changes` when it does not do on the newest document
    /// what the person saw, 413 `diagram_too_large`, and 422 `invalid_fields` for the id of a batch that the
    /// diagram has.
    ///
    /// The review takes a processor for a while, so the caller holds one of the places for imports. The
    /// work goes on when the caller stops waiting.
    pub async fn apply_proposal(
        &self,
        user_id: &str,
        diagram_id: &str,
        order: ApplyOrder,
    ) -> Result<AppliedRevision, AppError> {
        let level = self.access.find_level(user_id, diagram_id).await?;
        LevelCheck::new(user_id, AccessLevel::Edit).judge(level)?;
        let diagram = self.open_diagrams.diagram(diagram_id);
        let storage = self.storage.clone();
        let user_id = user_id.to_owned();
        tokio::spawn(async move { diagram.apply_proposal(&storage, &user_id, &order).await })
            .await
            .map_err(AppError::internal)?
    }

    /// Tells an open diagram that a whole document was saved as `revision` without it. The document is
    /// stored whatever comes of this, so a failure is only logged: the next look finds it.
    pub async fn take_in_saved(&self, diagram_id: &str, revision: i64) {
        if let Some(diagram) = self.open_diagrams.find(diagram_id) {
            log_failure(diagram.take_in_saved(&self.storage, revision).await);
        }
    }

    /// Runs a write in the diagram's discussions, which answers what is new when it stored something,
    /// and tells that to everybody who has the diagram open (RT-03.2). While somebody has, the writes
    /// run one after the other, and never in the order of the batches.
    ///
    /// The work goes on when the caller stops waiting, as when a browser goes away, so what is stored is
    /// always told.
    pub async fn write_discussion<Answer: Send + 'static>(
        &self,
        diagram_id: &str,
        write: impl Future<Output = Result<(Answer, Option<DiscussionNews>), AppError>> + Send + 'static,
    ) -> Result<Answer, AppError> {
        let (answer_sender, answer) = oneshot::channel();
        let write_news = Box::pin(async move {
            let (answer, news) = write.await?;
            // Nobody takes it once the caller has stopped waiting.
            let _ = answer_sender.send(answer);
            Ok(news)
        });
        self.write_and_tell(diagram_id, write_news).await?;
        answer.await.map_err(AppError::internal)
    }

    /// What is the same for every kind of write, apart so that it is compiled once.
    async fn write_and_tell(
        &self,
        diagram_id: &str,
        write: DiscussionWrite,
    ) -> Result<(), AppError> {
        let open_diagrams = self.open_diagrams.clone();
        let diagram_id = diagram_id.to_owned();
        tokio::spawn(async move {
            if let Some(diagram) = open_diagrams.find(&diagram_id) {
                return diagram.discussion_listeners.write(write).await;
            }
            // Who joined while it ran may have read the count from before it.
            if let Some(news) = write.await?
                && let Some(diagram) = open_diagrams.find(&diagram_id)
            {
                diagram.discussion_listeners.tell(&news);
            }
            Ok(())
        })
        .await
        .map_err(AppError::internal)?
    }

    /// Tells everybody who has the diagram open of a proposal's write, which has to be stored. That stays
    /// whatever comes of this, so a failure is only logged. The caller sees to it that this runs also when
    /// the client has hung up.
    pub async fn tell_proposal(&self, diagram_id: &str, news: ProposalNews) {
        if let Some(diagram) = self.open_diagrams.find(diagram_id) {
            log_failure(diagram.tell_proposal(&self.storage, news).await);
        }
    }

    /// Whether the diagram is still there, for whoever had a level on it until now.
    pub(super) async fn is_diagram_there(&self, diagram_id: &str) -> Result<bool, AppError> {
        self.access.is_diagram_there(diagram_id).await
    }

    /// Changes with each round of [`LiveService::tend_open_diagrams`], for the connections.
    pub(super) fn rounds(&self) -> watch::Receiver<()> {
        self.open_diagrams.rounds()
    }

    /// Does what is due now for every open diagram, all at the same time, and forgets those that
    /// nobody uses. What fails is logged and due again later.
    pub async fn tend_open_diagrams(&self) {
        self.open_diagrams.begin_round();
        let mut tending = JoinSet::new();
        for diagram in self.open_diagrams.all() {
            let storage = self.storage.clone();
            let looking = (diagram.clone(), storage.clone());
            tending.spawn(async move { diagram.tend(&storage).await });
            tending.spawn(async move {
                let (diagram, storage) = looking;
                diagram.look_for_discussions(&storage).await
            });
        }
        while let Some(tended) = tending.join_next().await {
            log_failure(tended.map_err(AppError::internal).flatten());
        }
        self.open_diagrams.close_unused();
    }

    /// A place for one more connection of the person to the diagram, or 429 `too_many_connections`.
    pub(super) fn take_connection_place(
        &self,
        current_user: &CurrentUser,
        diagram_id: &str,
    ) -> Result<ConnectionPlace, AppError> {
        let session_token_hash = &current_user.session_token_hash;
        self.open_diagrams
            .connections
            .take_place(&current_user.user.id, diagram_id, session_token_hash)
            .ok_or(AppError::TooManyConnections)
    }

    /// Ends every connection, when the server stops: each answers the batch it is at, takes no other
    /// and closes with 1001.
    pub fn stop_connections(&self) {
        self.open_diagrams.connections.stop();
    }

    /// Completes when every connection has ended after [`LiveService::stop_connections`], or once
    /// `longest` has passed since then.
    pub async fn connections_ended(&self, longest: Duration) {
        let connections = &self.open_diagrams.connections;
        connections.stopped().await;
        if tokio::time::timeout(longest, connections.all_ended())
            .await
            .is_err()
        {
            tracing::warn!("stopped with live connections that had not ended");
        }
    }

    /// Deletes every batch that is in the stored document and older than a day, whichever diagram it
    /// is of, in small steps. Writing a document does the same for its own diagram, so these are the
    /// last ones of diagrams that nobody changes any more.
    pub async fn delete_old_batches(&self) -> Result<(), AppError> {
        let now = self.storage.clock.now();
        loop {
            let deleted = self
                .storage
                .batches
                .delete_old_batches(now, SWEEP_STEP)
                .await?;
            if deleted == 0 {
                return Ok(());
            }
        }
    }

    /// Writes every document that lacks a change, when the server stops. What is not written is no
    /// loss, since the batches are stored: the next reader runs them.
    pub async fn write_documents(&self) {
        let mut writing = JoinSet::new();
        for diagram in self.open_diagrams.all() {
            let storage = self.storage.clone();
            writing.spawn(async move { diagram.write_document(&storage).await });
        }
        while let Some(written) = writing.join_next().await {
            log_failure(written.map_err(AppError::internal).flatten());
        }
    }

    async fn require_view(&self, user_id: &str, diagram_id: &str) -> Result<AccessLevel, AppError> {
        let level = self.access.find_level(user_id, diagram_id).await?;
        LevelCheck::new(user_id, AccessLevel::View).judge(level)
    }
}

/// Logs why an open diagram could not be looked after. A deleted one is no failure.
fn log_failure(outcome: Result<(), AppError>) {
    if let Err(error) = outcome
        && !matches!(error, AppError::NotFound { .. })
    {
        tracing::warn!(%error, "an open diagram could not be looked after");
    }
}
