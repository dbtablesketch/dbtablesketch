//! The port tagged versions are stored behind.

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::error::AppError;
use crate::features::access::level::LevelCheck;
use crate::features::audit::event::AuditSource;

/// A version to tag, its name and note already checked. The document is not part of it: the
/// storage copies the one it has (decision D4 of the version-storage plan).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewVersion {
    /// The version's id, a UUID v7.
    pub id: String,
    /// The diagram the version is a copy of.
    pub diagram_id: String,
    /// The revision to copy, the one just saved; `None` for the newest.
    pub revision: Option<i64>,
    /// The version's name; two versions may have the same one.
    pub name: String,
    /// The version's note, empty when it has none.
    pub note: String,
    /// When the version was tagged.
    pub created_at: OffsetDateTime,
}

/// What tagging a version did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TagOutcome {
    /// The version is stored with the document of its revision.
    Tagged {
        /// The revision it is a copy of.
        revision: i64,
    },
    /// The stored revision is not the one to copy; no version is stored.
    RevisionConflict {
        /// The revision stored now.
        stored_revision: i64,
    },
}

/// A version as the list shows it, without its document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VersionListEntry {
    /// The version's id.
    pub id: String,
    /// The version's name.
    pub name: String,
    /// The version's note, empty when it has none.
    pub note: String,
    /// The diagram's revision the version was tagged from.
    pub revision: i64,
    /// When the version was tagged.
    pub created_at: OffsetDateTime,
    /// The name the author has now; `None` when their account was deleted.
    pub author_name: Option<String>,
}

/// One stored version with its document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredVersion {
    /// The version as the list shows it.
    pub entry: VersionListEntry,
    /// The document exactly as it was tagged.
    pub document: String,
}

/// Who tagged a version.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VersionAuthor {
    /// The author's user id; `None` when their account was deleted.
    pub user_id: Option<String>,
}

/// Where tagged versions are stored. A write takes who asks and the level it needs, and judges both
/// in its own transaction: a refusal is the error of [`LevelCheck::judge`], and nothing changed. A
/// read takes only ids, since the service asked for the level before. A stored version is never
/// changed.
#[async_trait]
pub trait VersionRepository: Send + Sync {
    /// Stores a copy of the diagram's document, with the person who asks as its author, when the
    /// stored revision is the one to copy. The copy is of exactly that revision, with every
    /// confirmed batch in it (RT-07.3). Without a revision to copy it is of the one the diagram has
    /// when it is read, and a change that comes meanwhile is no conflict (RT-07.5).
    async fn tag(
        &self,
        level_check: LevelCheck<'_>,
        new_version: NewVersion,
    ) -> Result<TagOutcome, AppError>;

    /// The diagram's versions, newest `created_at` first and the higher id first on a tie, without
    /// documents.
    async fn list(&self, diagram_id: &str) -> Result<Vec<VersionListEntry>, AppError>;

    /// The version with its document exactly as it was tagged; `None` when the diagram has no
    /// version with this id.
    async fn find(
        &self,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<Option<StoredVersion>, AppError>;

    /// Who tagged the version; `None` when the diagram has no version with this id.
    async fn find_author(
        &self,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<Option<VersionAuthor>, AppError>;

    /// Deletes one version; `false` when the diagram has no version with this id. One that somebody
    /// else tagged is in the log of the diagram's team.
    async fn delete(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        version_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<bool, AppError>;
}
