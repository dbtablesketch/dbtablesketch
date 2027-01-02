//! The port the confirmed batches of the diagrams are stored behind.

use async_trait::async_trait;
use dbtablesketch_core::live::{ReplacedValue, TypedChange, WrittenFields};
use dbtablesketch_core::model::Id;
use dbtablesketch_core::protocol::TextChange;
use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use time::{Duration, OffsetDateTime};

use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::diagrams::repository::DiagramListFields;
use crate::features::discussions::anchor::NamedObject;
use crate::features::sharing::repository::DiagramAccess;
use crate::features::versions::repository::NewVersion;

/// How long a batch stays once it is in the stored document, for editors that come back.
pub const BATCH_LIFETIME: Duration = Duration::hours(24);

/// The most bytes that the batches after one may take before it goes too, though it is younger than
/// [`BATCH_LIFETIME`]. An editor without a connection saves the whole document every few seconds,
/// 5.9 MB on 2,000 tables, and each one is a batch while others are connected (RT-07.4): this leaves
/// the newest five of those, and a day of any usual change.
pub const MOST_BATCH_BYTES: i64 = 24 * 1024 * 1024;

/// A batch with what running it made: enough to run it again with the same result and without reading
/// any code, and to answer its sender as the first time (RT-04.7). It has either `operations` or a
/// `schema_change`.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BatchContent {
    /// The list of operations, as the sender wrote it, so that every number stays as it is.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub operations: Option<Box<RawValue>>,
    /// What typed code changed in the diagram beside its text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub schema_change: Option<TypedChange>,
    /// The edits of the DBML text; `None` when the diagram has none, and in a batch of a version that
    /// did not take code.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub code_changes: Option<Vec<TextChange>>,
    /// Whether the whole text was written again, without its comments (CM-03.7).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub is_code_written_again: bool,
    /// For the first code of a diagram without a text, the one that `code_changes` are placed in, since
    /// a later version of the server may write it in another way. No editor is told.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub first_text: Option<String>,
    /// The ids the batch used, in order.
    pub created_ids: Vec<Id>,
    /// The time of the change, which is the document's `meta.updated_at` after it.
    pub updated_at: String,
    /// The connection it came from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connection_id: Option<String>,
    /// The values of others that it took the place of.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub replaced: Vec<ReplacedValue>,
}

/// A batch that ran on the newest document and is to be stored.
#[derive(Clone, Debug)]
pub struct NewBatch {
    /// The diagram it changes.
    pub diagram_id: String,
    /// The revision the diagram has after it, one more than before.
    pub revision: i64,
    /// The id its sender gave it, unique in the diagram.
    pub batch_id: String,
    /// What it does and what running it made.
    pub content: BatchContent,
    /// Which fields it wrote.
    pub written: WrittenFields,
    /// The fields the list shows, read from the document after it.
    pub list_fields: DiagramListFields,
    /// The tables, groups and notes it took out of the document, with the names they had before it.
    /// Their threads keep these (DS-05.1).
    pub removed_objects: Vec<NamedObject>,
    /// When it was confirmed, the diagram's `updated_at` from then on.
    pub created_at: OffsetDateTime,
    /// The proposal whose operations these are, for a batch that applies one.
    pub applied_proposal: Option<AppliedProposal>,
}

/// What is stored together with the batch that applies a proposal: the version from just before it, and
/// who closed the proposal and when, which are the batch's own person and time (PR-04.1).
#[derive(Clone)]
pub struct AppliedProposal {
    /// The proposal, of the batch's diagram.
    pub proposal_id: String,
    /// The version to tag, of the revision before the batch (VH-07.1).
    pub version: NewVersion,
    /// The document of that revision with every batch in it.
    pub document_before: String,
}

/// The version's name holds the proposal's title, and no text of a proposal belongs in a log line.
impl std::fmt::Debug for AppliedProposal {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("AppliedProposal")
            .field("proposal_id", &self.proposal_id)
            .finish_non_exhaustive()
    }
}

/// A confirmed batch.
#[derive(Clone, Debug)]
pub struct StoredBatch {
    /// The revision the diagram had after it.
    pub revision: i64,
    /// The id its sender gave it.
    pub batch_id: String,
    /// Who made it; `None` once their account is deleted.
    pub user_id: Option<String>,
    /// Their name when the batch was read or stored, for the notices of others; `None` as `user_id`.
    pub user_name: Option<String>,
    /// What it does and what running it made.
    pub content: BatchContent,
    /// Which fields it wrote.
    pub written: WrittenFields,
}

/// What storing a batch did.
#[derive(Clone, Debug)]
pub enum AppendOutcome {
    /// The batch is stored, and the diagram has its revision.
    Stored {
        /// Whether the diagram is public, and its share id then (SH-01).
        access: DiagramAccess,
        /// The name of the person who made the batch.
        user_name: Option<String>,
    },
    /// The diagram's revision is not the one before the batch, so another change came first; nothing
    /// changed.
    RevisionConflict {
        /// The revision stored now.
        stored_revision: i64,
    },
    /// The diagram has a batch with this id already, this one; nothing changed (RT-04.7).
    AlreadyStored(Box<StoredBatch>),
}

/// The batches after a revision.
#[derive(Clone, Debug)]
pub enum BatchesAfter {
    /// Every batch up to the diagram's revision now, in order; none when it is that revision.
    Batches(Vec<StoredBatch>),
    /// Not every change after the revision is there as a batch: some are deleted, a whole document
    /// was saved since, or the diagram never had the revision or is gone.
    Gone,
}

/// Where confirmed batches are stored, and the documents they are written into. Every reader of a
/// diagram gets the document with every batch in it, whether it was written back or not
/// ([`crate::features::diagrams::repository::DiagramRepository::find`]).
#[async_trait]
pub trait BatchRepository: Send + Sync {
    /// Stores a batch of the person who asks and moves the diagram on to its revision, in one
    /// transaction: a refusal is the error of [`LevelCheck::judge`]. Of two batches for one revision
    /// one is stored. The threads of what it removed keep the names, in the same transaction.
    ///
    /// With an `applied_proposal` that transaction tags the version and closes the proposal too, or
    /// stores nothing: 409 `proposal_closed` when somebody decided first or it is expired, which is
    /// judged before anything else of the batch, and `NotFound` when it is deleted.
    async fn append_batch(
        &self,
        level_check: LevelCheck<'_>,
        new_batch: NewBatch,
    ) -> Result<AppendOutcome, AppError>;

    /// Stores the document as it is at `document_revision`, unless the stored one is as new, and
    /// deletes the diagram's batches that are in the stored document and older than
    /// [`BATCH_LIFETIME`]. `false` when the stored document stayed. The server does this by itself,
    /// so it asks for nobody's level.
    async fn write_document(
        &self,
        diagram_id: &str,
        document_revision: i64,
        document: &str,
        now: OffsetDateTime,
    ) -> Result<bool, AppError>;

    /// Deletes up to `most` batches of any diagrams that are in the stored document and older than
    /// [`BATCH_LIFETIME`], and tells how many. The server does this by itself.
    async fn delete_old_batches(&self, now: OffsetDateTime, most: i64) -> Result<u64, AppError>;

    /// Deletes the diagram's batches that are in the stored document and have `most_newer_bytes` or
    /// more in the batches after them, and tells how many. The newest always stays. The server does
    /// this by itself.
    async fn delete_batches_over(
        &self,
        diagram_id: &str,
        most_newer_bytes: i64,
    ) -> Result<u64, AppError>;

    /// The batch with this id in the diagram, unless it is deleted by now. The service asked for the
    /// level before.
    async fn find_batch(
        &self,
        diagram_id: &str,
        batch_id: &str,
    ) -> Result<Option<StoredBatch>, AppError>;

    /// The batches after `revision`. The service asked for the level before.
    async fn batches_after(
        &self,
        diagram_id: &str,
        revision: i64,
    ) -> Result<BatchesAfter, AppError>;
}
