//! One open diagram: the document with every batch in it, the people who receive its batches, and the
//! one order in which batches are taken (D26, The order).
//!
//! Everything that changes it goes through its own lock, one after the other. Reading, running and
//! writing a document takes many milliseconds and happens on the threads for blocking work.
//!
//! While a batch runs and is stored, the document is taken out of the state and put back only once
//! the database has the batch. So whatever goes wrong in between, the next one who needs the document
//! reads it from the database, and nobody works on a change that is not stored.

use std::sync::Arc;
use std::time::Duration;

use dbtablesketch_core::live::LiveDocument;
use dbtablesketch_core::model::Diagram;
use time::OffsetDateTime;
use tokio::sync::Mutex;
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};

use super::code_readings::CodeReadingPlaces;
use super::discussion_listeners::DiscussionListeners;
use super::messages::{ServerMessage, ToldBatch, ToldText};
use super::present_people::PresentPeople;
use super::recent_batches::RecentBatches;
use super::repository::{
    AppendOutcome, AppliedProposal, BatchRepository, BatchesAfter, MOST_BATCH_BYTES, NewBatch,
    StoredBatch,
};
use super::sent_batch::{RefusedBatch, SentBatch, SentChange, run_sent_batch};
use super::shared_drawings::SharedDrawings;
use super::stored_document::{run_stored_batch, run_stored_batches};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::features::diagrams::repository::DiagramRepository;
use crate::features::diagrams::service::{SavedDiagram, diagram_not_found};
use crate::features::discussions::repository::DiscussionRepository;
use crate::features::proposals::applying::{
    AppliedRevision, ApplyOrder, batch_id_taken, review_before_applying, version_name_before,
};
use crate::features::proposals::repository::{ProposalRepository, proposal_not_found};
use crate::features::proposals::service::require_open;
use crate::features::proposals::told_event::{ProposalNews, ToldProposalEvent};
use crate::features::proposals::tried_patch::shortened;
use crate::features::sharing::repository::DiagramAccess;
use crate::features::versions::repository::NewVersion;

/// How often a batch runs when batches of another server come before it each time.
pub const APPEND_TRIES: usize = 5;

/// How long a change may wait until it is in the stored document.
pub const WRITE_DELAY: Duration = Duration::from_secs(10);

/// How often an open diagram looks for changes that another server took.
pub const LOOK_INTERVAL: Duration = Duration::from_secs(30);

/// How many bytes of batches come in, about, until the stored ones are held to
/// [`MOST_BATCH_BYTES`] again. So a diagram with usual changes is not measured each time it is written.
const MEASURE_STEP: usize = 4 * 1024 * 1024;

/// Where diagrams and their batches are stored, how large a diagram may be, and the time.
#[derive(Clone)]
pub(super) struct LiveStorage {
    pub(super) batches: Arc<dyn BatchRepository>,
    pub(super) diagrams: Arc<dyn DiagramRepository>,
    pub(super) discussions: Arc<dyn DiscussionRepository>,
    pub(super) proposals: Arc<dyn ProposalRepository>,
    pub(super) clock: Arc<dyn Clock>,
    /// `DBTABLESKETCH_MAX_DIAGRAM_BYTES`, for a batch and for the document after it.
    pub(super) max_diagram_bytes: usize,
    pub(super) code_readings: Arc<CodeReadingPlaces>,
}

/// What somebody who has a diagram open is told.
#[derive(Clone, Debug)]
pub enum LiveEvent {
    /// The next batch in the order, whoever made it.
    Batch(ToldBatch),
    /// The message about something in the discussions or a proposal, which are beside the order of the
    /// batches.
    BesideBatches(ToldText),
    /// The diagram changed in a way that no batch tells. Nothing follows this: the editor loads the
    /// diagram and joins again.
    ReloadNeeded,
}

/// What a sent batch came to.
#[derive(Clone, Debug)]
pub enum BatchAnswer {
    /// It is stored, and everybody who has joined was told, the sender too.
    Confirmed(Arc<StoredBatch>),
    /// It was stored before. Only the sender is to be told, as the first time (RT-04.7). Everybody
    /// who has joined was told of it, also when another server took it.
    AlreadyConfirmed(Arc<StoredBatch>),
    /// It changed nothing. Only the sender is to be told.
    Refused(RefusedBatch),
    /// The batches after its base revision are gone, or the diagram never had that revision, so
    /// nobody can say what it would change. The sender has to load the diagram again.
    ReloadNeeded,
}

/// What joining a diagram gives.
#[derive(Debug)]
pub enum JoinAnswer {
    /// The person receives every batch from now on.
    Joined(LiveSeat),
    /// The batches after the editor's revision are gone, or the diagram never had it.
    ReloadNeeded,
}

/// A place among those who receive a diagram's batches. Dropping it leaves the diagram.
#[derive(Debug)]
pub struct LiveSeat {
    /// The person's level when they joined.
    pub access: AccessLevel,
    /// The diagram's revision when the person joined.
    pub revision: i64,
    /// The batches between the editor's revision and that one, in order.
    pub missing_batches: Vec<Arc<StoredBatch>>,
    /// The diagram's `discussion_count`, read after the place was taken: an event with a count up to
    /// this one is no news.
    pub discussion_count: i64,
    /// What happens after them, in order.
    pub events: UnboundedReceiver<LiveEvent>,
}

/// A batch to run behind the newest one and to store.
struct BatchToStore<'a> {
    sent: &'a Arc<SentBatch>,
    /// The batches after its base revision.
    earlier: Vec<Arc<StoredBatch>>,
    /// When it is made.
    now: OffsetDateTime,
    /// What is stored together with it.
    applied_proposal: Option<AppliedProposal>,
}

/// What running a batch behind the newest one and storing it came to.
enum StoreAnswer {
    /// It is stored, and everybody was told.
    Stored {
        batch: Arc<StoredBatch>,
        access: DiagramAccess,
        stored_at: OffsetDateTime,
    },
    /// It was stored before, as this one.
    AlreadyStored(Box<StoredBatch>),
    /// It cannot run.
    Refused(RefusedBatch),
    /// Another server stored a change first.
    RevisionConflict,
}

/// The document while it is in memory, with what was read of its DBML text (RT-06): both are dropped
/// together, and a change of another server makes the next batch read the text again.
struct OpenDocument {
    live_document: LiveDocument,
    /// When the first change came that is not in the stored document; `None` when all are.
    unwritten_since: Option<OffsetDateTime>,
}

#[derive(Default)]
struct DiagramState {
    /// The document at `told_revision`; `None` until it is needed, and after anything that leaves
    /// open what the database has.
    open: Option<OpenDocument>,
    /// The revision up to which everybody was told; `None` before the diagram was read.
    told_revision: Option<i64>,
    /// The batches up to `told_revision`.
    recent: RecentBatches,
    receivers: Vec<UnboundedSender<LiveEvent>>,
    /// When the diagram had for certain no change of another server; `None` when that is to be
    /// looked up at once.
    looked_at: Option<OffsetDateTime>,
    /// When writing the document failed last; `None` once it is written.
    write_failed_at: Option<OffsetDateTime>,
    /// About how many bytes of batches came since the stored ones were measured.
    unmeasured_bytes: usize,
}

impl DiagramState {
    fn tell(&mut self, event: &LiveEvent) {
        self.receivers
            .retain(|receiver| receiver.send(event.clone()).is_ok());
    }

    /// Tells the batch that comes right after the last one.
    fn tell_batch(&mut self, batch: &Arc<StoredBatch>) {
        self.told_revision = Some(batch.revision);
        self.unmeasured_bytes += self.recent.add(batch.clone());
        self.tell(&LiveEvent::Batch(ToldBatch::new(batch.clone())));
    }

    /// Tells everybody to load the diagram again, which is at `revision` now.
    fn tell_reload(&mut self, revision: i64) {
        self.told_revision = Some(revision);
        self.recent.clear();
        self.tell(&LiveEvent::ReloadNeeded);
        self.receivers.clear();
    }

    fn has_receivers(&mut self) -> bool {
        self.receivers.retain(|receiver| !receiver.is_closed());
        !self.receivers.is_empty()
    }
}

/// A diagram that somebody uses. See the module.
pub struct LiveDiagram {
    diagram_id: String,
    state: Mutex<DiagramState>,
    /// Beside the state, whose lock a batch holds while the database writes.
    pub(super) present_people: Arc<PresentPeople>,
    /// Beside it for the same reason.
    pub(super) shared_drawings: Arc<SharedDrawings>,
    /// Beside it for the same reason.
    pub(super) discussion_listeners: DiscussionListeners,
    /// Held from counting the open proposals until everybody was told the number.
    proposal_order: Mutex<()>,
}

impl LiveDiagram {
    pub(super) fn new(diagram_id: &str) -> Self {
        Self {
            diagram_id: diagram_id.to_owned(),
            state: Mutex::default(),
            present_people: Arc::default(),
            shared_drawings: Arc::default(),
            discussion_listeners: DiscussionListeners::default(),
            proposal_order: Mutex::default(),
        }
    }

    /// Whether somebody has joined, or a change is not in the stored document. Only the list of open
    /// diagrams asks, when nobody else holds the diagram.
    pub(super) fn is_needed(&self) -> bool {
        let Ok(mut state) = self.state.try_lock() else {
            return true;
        };
        let has_unwritten_changes = state
            .open
            .as_ref()
            .is_some_and(|open| open.unwritten_since.is_some());
        has_unwritten_changes || state.has_receivers()
    }

    /// Takes a place among those who receive the batches. Between the missing batches and the first
    /// event no batch is left out and none comes twice.
    pub(super) async fn join(
        &self,
        storage: &LiveStorage,
        user_id: &str,
        access: AccessLevel,
        revision: i64,
    ) -> Result<JoinAnswer, AppError> {
        let mut state = self.state.lock().await;
        let Some(told_revision) = self.told_after(&mut state, storage, revision).await? else {
            return Ok(JoinAnswer::ReloadNeeded);
        };
        // Not those in memory: since they were told somebody may have another name, or no account.
        let missing_batches = self
            .stored_batches_after(storage, revision, told_revision)
            .await?;
        let Some(missing_batches) = missing_batches else {
            return Ok(JoinAnswer::ReloadNeeded);
        };
        let (sender, events) = unbounded_channel();
        self.discussion_listeners.add(user_id, sender.clone());
        state.receivers.push(sender);
        // No batch waits for the rest.
        drop(state);
        let discussion_count = storage
            .discussions
            .find_discussion_count(&self.diagram_id)
            .await?;
        self.discussion_listeners
            .note_read_count(discussion_count, storage.clock.now());
        Ok(JoinAnswer::Joined(LiveSeat {
            access,
            revision: told_revision,
            missing_batches,
            discussion_count,
            events,
        }))
    }

    /// Takes the batch of a person with this level, and tells everybody once it is stored. Must run to
    /// its end even when the sender is gone, so that a stored batch is always told.
    ///
    /// An error says nothing about whether the batch is stored: the sender sends it again.
    pub(super) async fn accept(
        &self,
        storage: &LiveStorage,
        user_id: &str,
        level: AccessLevel,
        sent: Arc<SentBatch>,
    ) -> Result<BatchAnswer, AppError> {
        let mut state = self.state.lock().await;
        if let Some(known_batch) = state.recent.find(&sent.batch_id) {
            return Ok(BatchAnswer::AlreadyConfirmed(known_batch.clone()));
        }
        // Before anything can refuse it: run behind itself, a stored batch can fail.
        let known_batch = storage
            .batches
            .find_batch(&self.diagram_id, &sent.batch_id)
            .await?;
        if let Some(known_batch) = known_batch {
            self.tell_up_to(&mut state, storage, known_batch.revision)
                .await?;
            return Ok(BatchAnswer::AlreadyConfirmed(Arc::new(known_batch)));
        }
        if level < AccessLevel::Edit {
            let refused = RefusedBatch::level_too_low(&sent.batch_id);
            return Ok(BatchAnswer::Refused(refused));
        }
        if sent.change.bytes() > storage.max_diagram_bytes {
            let refused = RefusedBatch::diagram_too_large(&sent.batch_id);
            return Ok(BatchAnswer::Refused(refused));
        }
        for _ in 0..APPEND_TRIES {
            let answer = self.try_batch(&mut state, storage, user_id, &sent).await?;
            if let Some(answer) = answer {
                return Ok(answer);
            }
        }
        let refused = RefusedBatch::too_many_changes(&sent.batch_id);
        Ok(BatchAnswer::Refused(refused))
    }

    /// Runs the batch behind the newest one, compared with those after its base revision, and stores
    /// it; `None` when another server stored one first.
    async fn try_batch(
        &self,
        state: &mut DiagramState,
        storage: &LiveStorage,
        user_id: &str,
        sent: &Arc<SentBatch>,
    ) -> Result<Option<BatchAnswer>, AppError> {
        let earlier = self
            .batches_after(state, storage, sent.base_revision)
            .await?;
        let Some(earlier) = earlier else {
            return Ok(Some(BatchAnswer::ReloadNeeded));
        };
        let to_store = BatchToStore {
            sent,
            earlier,
            now: storage.clock.now(),
            applied_proposal: None,
        };
        match self.store_batch(state, storage, user_id, to_store).await {
            Ok(StoreAnswer::Stored { batch, .. }) => Ok(Some(BatchAnswer::Confirmed(batch))),
            Ok(StoreAnswer::AlreadyStored(known_batch)) => {
                self.tell_up_to(state, storage, known_batch.revision)
                    .await?;
                Ok(Some(BatchAnswer::AlreadyConfirmed(Arc::new(*known_batch))))
            }
            Ok(StoreAnswer::Refused(refused)) => Ok(Some(BatchAnswer::Refused(refused))),
            Ok(StoreAnswer::RevisionConflict) => Ok(None),
            // The level ended after the service asked for it.
            Err(AppError::Forbidden { .. }) => {
                let refused = RefusedBatch::level_too_low(&sent.batch_id);
                Ok(Some(BatchAnswer::Refused(refused)))
            }
            Err(error) => Err(error),
        }
    }

    /// Runs the batch on the open document, stores it and tells everybody.
    async fn store_batch(
        &self,
        state: &mut DiagramState,
        storage: &LiveStorage,
        user_id: &str,
        to_store: BatchToStore<'_>,
    ) -> Result<StoreAnswer, AppError> {
        let BatchToStore {
            sent,
            earlier,
            now,
            applied_proposal,
        } = to_store;
        // From here until the batch is stored nobody knows what the database has.
        let looked_at = state.looked_at.take();
        let mut open = state.open.take().ok_or_else(document_not_open)?;
        let reading = sent.change.code_reading(&open.live_document);
        let place = storage.code_readings.take(reading).await?;
        let run = {
            let (diagram_id, user_id) = (self.diagram_id.clone(), user_id.to_owned());
            let sent = sent.clone();
            let most_bytes = storage.max_diagram_bytes;
            run_blocking(move || {
                let document = &mut open.live_document;
                let ran = run_sent_batch(
                    document,
                    &diagram_id,
                    &user_id,
                    &sent,
                    &earlier,
                    now,
                    most_bytes,
                )?;
                drop(place);
                Ok((open, ran))
            })
        };
        let (mut open, ran) = run.await?;
        let mut new_batch = match ran {
            Ok(new_batch) => new_batch,
            Err(refused) => {
                state.open = Some(open);
                state.looked_at = looked_at;
                return Ok(StoreAnswer::Refused(refused));
            }
        };
        new_batch.applied_proposal = applied_proposal;
        let mut batch = as_stored(&new_batch, user_id);
        let level_check = LevelCheck::new(user_id, AccessLevel::Edit);
        let appended = storage.batches.append_batch(level_check, new_batch).await?;
        Ok(match appended {
            AppendOutcome::Stored { access, user_name } => {
                batch.user_name = user_name;
                let batch = Arc::new(batch);
                open.unwritten_since.get_or_insert(now);
                state.open = Some(open);
                state.looked_at = Some(now);
                state.tell_batch(&batch);
                StoreAnswer::Stored {
                    batch,
                    access,
                    stored_at: now,
                }
            }
            AppendOutcome::RevisionConflict { .. } => StoreAnswer::RevisionConflict,
            AppendOutcome::AlreadyStored(known_batch) => StoreAnswer::AlreadyStored(known_batch),
        })
    }

    /// Whether somebody on this server receives the diagram's batches.
    pub(super) async fn has_receivers(&self) -> bool {
        self.state.lock().await.has_receivers()
    }

    /// Puts a document that was saved as a whole in the place of the diagram's, as one batch that
    /// everybody is told, when the diagram is still at `base_revision` (RT-07.4). Else it changes
    /// nothing and answers with the stored revision. On a locked diagram the core refuses it unless it is
    /// the same but for the lock (DM-12.6). Must run to its end, as [`LiveDiagram::accept`].
    pub(super) async fn save_document(
        &self,
        storage: &LiveStorage,
        user_id: &str,
        base_revision: i64,
        document: String,
        diagram: Diagram,
    ) -> Result<SavedDiagram, AppError> {
        let mut state = self.state.lock().await;
        self.open(&mut state, storage).await?;
        if state.told_revision != Some(base_revision) {
            // Another server may have taken the changes that the sender has.
            self.look_for_changes(&mut state, storage).await?;
        }
        if state.told_revision != Some(base_revision) {
            return Err(revision_conflict(&state));
        }
        let now = storage.clock.now();
        let open = state.open.take().ok_or_else(document_not_open)?;
        let (open, sent) = run_blocking(move || {
            let before = open.live_document.diagram();
            let sent =
                SentBatch::of_saved_document(base_revision, &document, &diagram, before, now)?;
            Ok((open, Arc::new(sent)))
        })
        .await?;
        state.open = Some(open);
        // The route has limited the document. As a batch it can be a little longer, and must not be
        // refused for that.
        let storage = &LiveStorage {
            max_diagram_bytes: usize::MAX,
            ..storage.clone()
        };
        let to_store = BatchToStore {
            sent: &sent,
            earlier: Vec::new(),
            now,
            applied_proposal: None,
        };
        let answer = self
            .store_batch(&mut state, storage, user_id, to_store)
            .await?;
        match answer {
            StoreAnswer::Stored {
                batch,
                access,
                stored_at,
            } => Ok(SavedDiagram {
                revision: batch.revision,
                updated_at: stored_at,
                access,
            }),
            StoreAnswer::RevisionConflict => {
                self.look_for_changes(&mut state, storage).await?;
                Err(revision_conflict(&state))
            }
            StoreAnswer::Refused(refused) => Err(refused
                .request_answer()
                .unwrap_or(AppError::InvalidDocument)),
            StoreAnswer::AlreadyStored(_) => {
                Err(AppError::internal("a new batch has the id of another one"))
            }
        }
    }

    /// Applies the proposal as one batch that everybody is told, together with its version and its new state
    /// (PR-04.1), when it does on the newest document exactly what the person saw. Else it changes nothing:
    /// see [`super::service::LiveService::apply_proposal`] for the refusals. Must run to its end, as
    /// [`LiveDiagram::accept`].
    pub(super) async fn apply_proposal(
        &self,
        storage: &LiveStorage,
        user_id: &str,
        order: &ApplyOrder,
    ) -> Result<AppliedRevision, AppError> {
        let mut state = self.state.lock().await;
        for _ in 0..APPEND_TRIES {
            let applied = self
                .try_proposal(&mut state, storage, user_id, order)
                .await?;
            if let Some(applied) = applied {
                return Ok(applied);
            }
        }
        // The diagram changes faster than it can be reviewed. The person looks at it again, as after any
        // other change.
        Err(AppError::ReviewOutdated)
    }

    /// Reviews the proposal on the newest document and stores it; `None` when another server stored a
    /// change first, so that both have to be done again.
    async fn try_proposal(
        &self,
        state: &mut DiagramState,
        storage: &LiveStorage,
        user_id: &str,
        order: &ApplyOrder,
    ) -> Result<Option<AppliedRevision>, AppError> {
        // The person may have seen the proposal on a change that another server took.
        self.look_for_changes(state, storage).await?;
        // One moment for the state it is judged by, the closing and the version.
        let now = storage.clock.now();
        // Read after the document: when that has the proposal already, this says so too.
        let proposal = storage
            .proposals
            .find_proposal(&self.diagram_id, &order.proposal_id)
            .await?
            .ok_or_else(proposal_not_found)?;
        let version_name = version_name_before(&proposal.entry.title);
        require_open(proposal.entry, now)?;
        // Before the review, which says how the proposal fits, and not that nothing may change.
        require_unlocked(state)?;
        let known_batch = storage
            .batches
            .find_batch(&self.diagram_id, &order.batch_id)
            .await?;
        if known_batch.is_some() {
            return Err(batch_id_taken());
        }
        let base_revision = state.told_revision.ok_or_else(document_not_open)?;
        let reviewed = review_before_applying(
            document_of(state).await?,
            proposal.patch,
            order.seen_digest.clone(),
            storage.clock.clone(),
            storage.max_diagram_bytes,
        )
        .await?;
        let version = NewVersion {
            id: uuid_v7_at(now),
            diagram_id: self.diagram_id.clone(),
            revision: Some(base_revision),
            name: version_name,
            note: String::new(),
            created_at: now,
        };
        let version_id = version.id.clone();
        let sent = Arc::new(SentBatch {
            batch_id: order.batch_id.clone(),
            connection_id: None,
            base_revision,
            change: SentChange::Operations {
                operations: reviewed.operations,
                // Every object has its id in the operations.
                created_ids: Vec::new(),
            },
        });
        let to_store = BatchToStore {
            sent: &sent,
            earlier: Vec::new(),
            now,
            applied_proposal: Some(AppliedProposal {
                proposal_id: order.proposal_id.clone(),
                version,
                document_before: reviewed.document,
            }),
        };
        match self.store_batch(state, storage, user_id, to_store).await? {
            StoreAnswer::Stored { batch, .. } => Ok(Some(AppliedRevision {
                revision: batch.revision,
                version_id,
            })),
            StoreAnswer::RevisionConflict => Ok(None),
            StoreAnswer::AlreadyStored(_) => Err(batch_id_taken()),
            StoreAnswer::Refused(refused) => Err(applying_refused(refused)),
        }
    }

    /// Takes in a document that was saved as `revision` beside the order, when nobody received. Who
    /// joined in the meantime is told to load the diagram again.
    pub(super) async fn take_in_saved(
        &self,
        storage: &LiveStorage,
        revision: i64,
    ) -> Result<(), AppError> {
        let mut state = self.state.lock().await;
        if state.told_revision.is_none_or(|told| told >= revision) {
            return Ok(());
        }
        if state.has_receivers() {
            return self.look_for_changes(&mut state, storage).await;
        }
        // Its document is older than the stored one, and nobody needs it.
        *state = DiagramState::default();
        Ok(())
    }

    /// Does what is due: looks for changes of other servers while somebody receives, and writes the
    /// document when its first unwritten change is old enough or nobody receives any more.
    pub(super) async fn tend(&self, storage: &LiveStorage) -> Result<(), AppError> {
        let now = storage.clock.now();
        let mut state = self.state.lock().await;
        let has_receivers = state.has_receivers();
        let is_look_due = state
            .looked_at
            .is_none_or(|looked_at| now - looked_at >= LOOK_INTERVAL);
        if has_receivers && is_look_due {
            // Set first, so that one that fails is not tried again with every beat.
            state.looked_at = Some(now);
            self.look_for_changes(&mut state, storage).await?;
        }
        let has_failed_lately = state
            .write_failed_at
            .is_some_and(|failed_at| now - failed_at < WRITE_DELAY);
        let is_write_due = !has_failed_lately
            && state.open.as_ref().is_some_and(|open| {
                open.unwritten_since
                    .is_some_and(|since| !has_receivers || now - since >= WRITE_DELAY)
            });
        drop(state);
        if is_write_due {
            self.write_document(storage).await?;
        }
        Ok(())
    }

    /// Tells everybody who has joined of a stored write of a proposal. The open ones are counted after
    /// the write and one telling after the other, so the last number told is the newest.
    pub(super) async fn tell_proposal(
        &self,
        storage: &LiveStorage,
        news: ProposalNews,
    ) -> Result<(), AppError> {
        let _order = self.proposal_order.lock().await;
        let open_count = storage
            .proposals
            .count_open_proposals(&self.diagram_id, storage.clock.now())
            .await?;
        let event = ToldProposalEvent {
            proposal_id: news.proposal_id,
            change: news.change,
            user_name: news.user_name,
            open_count,
        };
        let text = ServerMessage::Proposal(&event).text()?;
        self.discussion_listeners
            .tell_everybody(&ToldText::new(text));
        Ok(())
    }

    /// Looks for what another server stored in the discussions, when that is due.
    pub(super) async fn look_for_discussions(&self, storage: &LiveStorage) -> Result<(), AppError> {
        self.discussion_listeners
            .look(&self.diagram_id, storage)
            .await
    }

    /// Writes the document as it is now over the stored one, when that lacks a change. Batches go on
    /// while the database writes. After a failure it is due again in [`WRITE_DELAY`].
    ///
    /// Only batches in the stored document may go, so this is also when those over
    /// [`MOST_BATCH_BYTES`] do.
    pub(super) async fn write_document(&self, storage: &LiveStorage) -> Result<(), AppError> {
        let now = storage.clock.now();
        let mut state = self.state.lock().await;
        let is_unwritten = (state.open.as_ref()).is_some_and(|open| open.unwritten_since.is_some());
        if !is_unwritten {
            return Ok(());
        }
        let mut open = state.open.take().ok_or_else(document_not_open)?;
        let (open, document, revision) = run_blocking(move || {
            let document = open.live_document.to_json();
            let revision = revision_of(&open.live_document)?;
            open.unwritten_since = None;
            Ok((open, document, revision))
        })
        .await?;
        state.open = Some(open);
        let unmeasured_bytes = state.unmeasured_bytes;
        // What was counted is forgotten with the diagram, once nobody receives.
        let is_measure_due = unmeasured_bytes >= MEASURE_STEP || !state.has_receivers();
        drop(state);
        let written = storage
            .batches
            .write_document(&self.diagram_id, revision, &document, now)
            .await;
        let measured = if written.is_ok() && is_measure_due {
            storage
                .batches
                .delete_batches_over(&self.diagram_id, MOST_BATCH_BYTES)
                .await
                .map(|_| unmeasured_bytes)
        } else {
            Ok(0)
        };
        let mut state = self.state.lock().await;
        if let Ok(measured_bytes) = measured {
            state.unmeasured_bytes = state.unmeasured_bytes.saturating_sub(measured_bytes);
        }
        state.write_failed_at = written.is_err().then_some(now);
        if written.is_err()
            && let Some(open) = &mut state.open
        {
            open.unwritten_since.get_or_insert(now);
        }
        written?;
        measured.map(|_| ())
    }

    /// Every batch after `revision` up to the open document, which is opened when it is not; `None`
    /// when they are gone or the diagram never had the revision.
    async fn batches_after(
        &self,
        state: &mut DiagramState,
        storage: &LiveStorage,
        revision: i64,
    ) -> Result<Option<Vec<Arc<StoredBatch>>>, AppError> {
        let Some(told_revision) = self.told_after(state, storage, revision).await? else {
            return Ok(None);
        };
        if revision < told_revision
            && let Some(batches) = state.recent.after(revision)
        {
            return Ok(Some(batches));
        }
        self.stored_batches_after(storage, revision, told_revision)
            .await
    }

    /// The revision up to which everybody was told, of the document, which is opened when it is not;
    /// `None` when the diagram never had `revision`.
    async fn told_after(
        &self,
        state: &mut DiagramState,
        storage: &LiveStorage,
        revision: i64,
    ) -> Result<Option<i64>, AppError> {
        self.open(state, storage).await?;
        if state.told_revision.is_some_and(|told| told < revision) {
            // The editor may have loaded the diagram from another server.
            self.look_for_changes(state, storage).await?;
        }
        let told_revision = state.told_revision.ok_or_else(document_not_open)?;
        Ok((1..=told_revision)
            .contains(&revision)
            .then_some(told_revision))
    }

    /// The batches after `revision` up to `told_revision` as the database has them, with the names of
    /// now; `None` when they are gone.
    async fn stored_batches_after(
        &self,
        storage: &LiveStorage,
        revision: i64,
        told_revision: i64,
    ) -> Result<Option<Vec<Arc<StoredBatch>>>, AppError> {
        if revision == told_revision {
            return Ok(Some(Vec::new()));
        }
        let after = storage
            .batches
            .batches_after(&self.diagram_id, revision)
            .await?;
        Ok(match after {
            BatchesAfter::Batches(batches) => Some(
                batches
                    .into_iter()
                    // Another server may have stored more, which come when they are told.
                    .filter(|batch| batch.revision <= told_revision)
                    .map(Arc::new)
                    .collect(),
            ),
            BatchesAfter::Gone => None,
        })
    }

    /// Tells the changes of another server up to this revision now, when they were not told yet. So a
    /// sender whose batch that server took gets the ones before it first.
    async fn tell_up_to(
        &self,
        state: &mut DiagramState,
        storage: &LiveStorage,
        revision: i64,
    ) -> Result<(), AppError> {
        if state.told_revision.is_some_and(|told| told < revision) {
            self.look_for_changes(state, storage).await?;
        }
        Ok(())
    }

    /// Reads the document from the database when it is not open, and tells what came after the last
    /// time.
    async fn open(&self, state: &mut DiagramState, storage: &LiveStorage) -> Result<(), AppError> {
        if state.open.is_some() {
            return Ok(());
        }
        let now = storage.clock.now();
        let stored = storage
            .diagrams
            .find(&self.diagram_id)
            .await?
            .ok_or_else(diagram_not_found)?;
        let revision = stored.revision;
        let live_document = run_blocking(move || {
            let mut live_document = run_stored_batches(&stored.document, revision, &[])?;
            live_document.measure();
            live_document.follow_code_when_needed();
            Ok(live_document)
        })
        .await?;
        match state.told_revision {
            None => state.told_revision = Some(revision),
            Some(told_revision) if told_revision != revision => {
                let after = storage
                    .batches
                    .batches_after(&self.diagram_id, told_revision)
                    .await?;
                match after {
                    BatchesAfter::Batches(batches) => {
                        for batch in batches {
                            if batch.revision <= revision {
                                state.tell_batch(&Arc::new(batch));
                            }
                        }
                    }
                    BatchesAfter::Gone => {
                        state.tell_reload(revision);
                        self.discussion_listeners.clear();
                    }
                }
            }
            Some(_) => {}
        }
        state.open = Some(OpenDocument {
            live_document,
            unwritten_since: (stored.document_revision < revision).then_some(now),
        });
        state.looked_at = Some(now);
        Ok(())
    }

    /// Takes in the batches that another server stored, and tells them.
    async fn look_for_changes(
        &self,
        state: &mut DiagramState,
        storage: &LiveStorage,
    ) -> Result<(), AppError> {
        let (Some(told_revision), true) = (state.told_revision, state.open.is_some()) else {
            return self.open(state, storage).await;
        };
        let now = storage.clock.now();
        let after = storage
            .batches
            .batches_after(&self.diagram_id, told_revision)
            .await?;
        match after {
            BatchesAfter::Batches(batches) if batches.is_empty() => {}
            BatchesAfter::Batches(batches) => {
                let mut open = state.open.take().ok_or_else(document_not_open)?;
                let (mut open, batches) = run_blocking(move || {
                    for batch in &batches {
                        run_stored_batch(&mut open.live_document, &batch.content)?;
                    }
                    Ok((open, batches))
                })
                .await?;
                open.unwritten_since.get_or_insert(now);
                state.open = Some(open);
                for batch in batches {
                    state.tell_batch(&Arc::new(batch));
                }
            }
            BatchesAfter::Gone => {
                state.open = None;
                return self.open(state, storage).await;
            }
        }
        state.looked_at = Some(now);
        Ok(())
    }
}

/// The new batch as the database has it once it is stored, but for the name of who made it, which
/// storing it tells.
fn as_stored(new_batch: &NewBatch, user_id: &str) -> StoredBatch {
    StoredBatch {
        revision: new_batch.revision,
        batch_id: new_batch.batch_id.clone(),
        user_id: Some(user_id.to_owned()),
        user_name: None,
        content: new_batch.content.clone(),
        written: new_batch.written.clone(),
    }
}

/// The open document as it would be stored now.
async fn document_of(state: &mut DiagramState) -> Result<String, AppError> {
    let open = state.open.take().ok_or_else(document_not_open)?;
    let (open, document) = run_blocking(move || {
        let document = open.live_document.to_json();
        Ok((open, document))
    })
    .await?;
    state.open = Some(open);
    Ok(document)
}

/// Refuses what would change the open document while the diagram is locked (DM-12.7).
fn require_unlocked(state: &DiagramState) -> Result<(), AppError> {
    let open = state.open.as_ref().ok_or_else(document_not_open)?;
    if open.live_document.diagram().settings.locked {
        return Err(AppError::DiagramLocked);
    }
    Ok(())
}

/// Why a batch was refused whose operations have just run in a review: the diagram would be too large, or
/// its code cannot follow.
fn applying_refused(refused: RefusedBatch) -> AppError {
    if let Some(answer) = refused.request_answer() {
        return answer;
    }
    let operation_index = refused
        .details
        .as_ref()
        .and_then(|details| details.get("op_index")?.as_u64());
    AppError::ProposalDoesNotFit {
        message: shortened(&refused.message).into(),
        operation_index,
    }
}

fn revision_of(live_document: &LiveDocument) -> Result<i64, AppError> {
    i64::try_from(live_document.revision()).map_err(AppError::internal)
}

/// The refusal of a document that was not saved from the diagram's revision (SV-06.4).
fn revision_conflict(state: &DiagramState) -> AppError {
    match state.told_revision {
        Some(stored_revision) => AppError::RevisionConflict { stored_revision },
        None => document_not_open(),
    }
}

fn document_not_open() -> AppError {
    AppError::internal("an open diagram has no document")
}

/// Runs work on a document away from the threads that answer requests.
async fn run_blocking<Output: Send + 'static>(
    work: impl FnOnce() -> Result<Output, AppError> + Send + 'static,
) -> Result<Output, AppError> {
    tokio::task::spawn_blocking(work)
        .await
        .map_err(AppError::internal)?
}
