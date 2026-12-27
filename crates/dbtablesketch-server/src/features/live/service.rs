//! The rules of live editing: who may join a diagram and change it, and when open diagrams are looked
//! after (RT-04).

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;
use tokio::sync::watch;
use tokio::task::JoinSet;

use super::live_diagram::{BatchAnswer, JoinAnswer, LiveStorage};
use super::open_connections::ConnectionPlace;
use super::open_diagrams::OpenDiagrams;
use super::sent_batch::{RefusedBatch, SentBatch};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::repository::AccessRepository;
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
                clock: state.clock.clone(),
                max_diagram_bytes: state.max_diagram_bytes,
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
        diagram.join(&self.storage, level, revision).await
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

    /// The answer to a batch of typed code, which the server cannot take yet: it changes nothing.
    pub async fn refuse_code_changes(
        &self,
        user_id: &str,
        diagram_id: &str,
        batch_id: &str,
    ) -> Result<RefusedBatch, AppError> {
        let level = self.require_view(user_id, diagram_id).await?;
        Ok(if level < AccessLevel::Edit {
            RefusedBatch::level_too_low(batch_id)
        } else {
            RefusedBatch::code_not_supported(batch_id)
        })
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
            tending.spawn(async move { diagram.tend(&storage).await });
        }
        while let Some(tended) = tending.join_next().await {
            log_failure(tended.map_err(AppError::internal).flatten());
        }
        self.open_diagrams.close_unused();
    }

    /// A place for one more connection of the person to the diagram, or 429 `too_many_connections`.
    pub(super) fn take_connection_place(
        &self,
        user_id: &str,
        diagram_id: &str,
    ) -> Result<ConnectionPlace, AppError> {
        self.open_diagrams
            .connections
            .take_place(user_id, diagram_id)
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
