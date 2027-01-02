//! The port diagrams are stored behind.

use std::collections::HashSet;

use async_trait::async_trait;
use time::OffsetDateTime;

use super::place::{MoveCheck, MoveOutlook};
use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::api::idempotency::KeyedRequest;
use crate::features::audit::event::AuditSource;
use crate::features::discussions::anchor::Anchor;
use crate::features::sharing::repository::DiagramAccess;

/// The fields the list shows, read from the document at each save (decision D6).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramListFields {
    /// The diagram's name.
    pub name: String,
    /// The diagram's description, empty when it has none.
    pub description: String,
    /// The diagram's SQL dialect, `postgresql` for example.
    pub dialect: String,
    /// How many tables the diagram has.
    pub table_count: i64,
    /// Whether the diagram is locked against changes (DM-12), not one of its tables (TB-14).
    pub is_locked: bool,
}

/// A diagram to store for the first time, its document already read and checked.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewDiagram {
    /// The document's `id`, a UUID v7 the editor made; the key across every user.
    pub id: String,
    /// The user who makes the diagram, and whom it belongs to outside a team.
    pub creator_user_id: String,
    /// The team the diagram is made in, `None` for the creator's own diagrams.
    pub team_id: Option<String>,
    /// The document as text, exactly as the editor sent it.
    pub document: String,
    /// The fields the list shows, read from the document.
    pub list_fields: DiagramListFields,
    /// When the diagram was created; also its first `updated_at`.
    pub created_at: OffsetDateTime,
}

/// A new version of a stored diagram, its document already read and checked.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramChange {
    /// The document as text, exactly as the editor sent it.
    pub document: String,
    /// The fields the list shows, read from the document.
    pub list_fields: DiagramListFields,
    /// The tables, groups and notes the document has. The threads of those that the stored one has
    /// beside them keep their names (DS-05.1).
    pub objects: HashSet<Anchor>,
    /// Whether the document of the base revision is the same but for the lock, which is all that a
    /// locked diagram takes (DM-12.6). With `false` a locked diagram is not saved.
    pub is_same_but_for_lock: bool,
    /// When the diagram was saved.
    pub updated_at: OffsetDateTime,
}

/// A stored diagram with its document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredDiagram {
    /// The document's `id`.
    pub id: String,
    /// 1 when created, one more at each save and each confirmed batch.
    pub revision: i64,
    /// The revision of the document in the database, older than `revision` while the batches after
    /// it are not written into it.
    pub document_revision: i64,
    /// The document as text, exactly as it was saved, or with the batches after it in it.
    pub document: String,
    /// When the diagram was last saved.
    pub updated_at: OffsetDateTime,
    /// Whether the diagram is public, and its share id then (SH-01).
    pub access: DiagramAccess,
}

/// A stored diagram as the list shows it, without its document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramListEntry {
    /// The document's `id`.
    pub id: String,
    /// 1 when created, one more at each save.
    pub revision: i64,
    /// The fields the list shows.
    pub list_fields: DiagramListFields,
    /// When the diagram was created.
    pub created_at: OffsetDateTime,
    /// When the diagram was last saved.
    pub updated_at: OffsetDateTime,
    /// The revision the stored thumbnail was made from; `None` without a thumbnail.
    pub thumbnail_revision: Option<i64>,
    /// Whether the user asking marked the diagram as a favorite (decision D3).
    pub is_favorite: bool,
    /// Whether the diagram is public, and its share id then (SH-01).
    pub access: DiagramAccess,
    /// What the user asking may do with the diagram (TM-03.3).
    pub level: AccessLevel,
    /// The folder the diagram is in, `None` for none (DM-02).
    pub folder_id: Option<String>,
}

/// Which diagrams a list shows (DM-06.2). Each is one the person has a level on.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DiagramPlace<'a> {
    /// The person's own, outside every team.
    Personal,
    /// The ones of the team with this id.
    Team(&'a str),
    /// The ones the person is a guest on: neither their own nor in a team they are in.
    Shared,
}

/// Where a diagram stands among those of its place, the newest made first and of two made at the same
/// time the one with the higher id. Neither ever changes, so a list that is read from one position to
/// the next meets no diagram twice.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramPosition {
    /// When the diagram was created, in UTC.
    pub created_at: OffsetDateTime,
    /// Its id.
    pub id: String,
}

/// What storing a new diagram did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CreateOutcome {
    /// The diagram is stored at revision 1.
    Created {
        /// The stored revision, 1.
        revision: i64,
        /// The diagram's first `updated_at`, its `created_at`.
        updated_at: OffsetDateTime,
    },
    /// A diagram with this id exists already, for this user or another one (decision D2); the
    /// stored one is kept as it was.
    AlreadyExists,
}

/// What saving a stored diagram did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SaveOutcome {
    /// The change is stored with the next revision.
    Saved {
        /// The new revision, the base revision plus one.
        revision: i64,
        /// When the diagram was saved.
        updated_at: OffsetDateTime,
        /// Whether the diagram is public, and its share id then (SH-01).
        access: DiagramAccess,
    },
    /// The stored revision is not the base revision the save started from, so another save came
    /// first (decision D5); nothing changed.
    RevisionConflict {
        /// The revision stored now.
        stored_revision: i64,
    },
    /// The diagram is locked at the base revision, and the change is not known to be the same but for
    /// the lock (DM-12.6); nothing changed.
    Locked,
}

/// What storing a thumbnail did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ThumbnailOutcome {
    /// The image is stored as the diagram's thumbnail, replacing an older one or one of the same
    /// revision.
    Saved,
    /// A thumbnail of a newer revision is stored, so a slow upload never replaces it (SV-06.13);
    /// nothing changed.
    Outdated {
        /// The revision the stored thumbnail was made from.
        stored_revision: i64,
    },
}

/// Where diagrams are stored. A write takes who asks and the level it needs, and judges both in its
/// own transaction: a refusal is the error of [`LevelCheck::judge`], and nothing changed. A read by
/// a diagram's id takes no person, since the service asked for the level before.
#[async_trait]
pub trait DiagramRepository: Send + Sync {
    /// Stores a new diagram at revision 1, or answers `AlreadyExists` when its id is taken by any
    /// user's diagram (decision D2). In a team it also stores, in the same transaction, what each
    /// user group gets by default (TM-05.4) and admin for the creator (TM-02.5); a creator who is not
    /// in the team is refused as [`crate::features::teams::role::RoleCheck::judge`] does.
    async fn create(&self, new_diagram: NewDiagram) -> Result<CreateOutcome, AppError>;

    /// As [`DiagramRepository::create`], for the request that has taken this key (AP-06.6): the key gets
    /// the diagram in the same transaction. When the key is not the request's any more nothing is stored
    /// and it answers 409 `still_creating`.
    async fn create_for_key(
        &self,
        new_diagram: NewDiagram,
        keyed_request: &KeyedRequest,
    ) -> Result<CreateOutcome, AppError>;

    /// The diagram with this id and its document, which has every confirmed batch in it (RT-07.3).
    async fn find(&self, diagram_id: &str) -> Result<Option<StoredDiagram>, AppError>;

    /// Stores the change when the stored revision is still `base_revision`, in one statement, so
    /// of two saves from the same base revision one is saved and one conflicts (decision D5).
    async fn save(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        base_revision: i64,
        change: &DiagramChange,
    ) -> Result<SaveOutcome, AppError>;

    /// Deletes the diagram. A team's is in the team's log.
    async fn delete(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// Moves the diagram to another place, all or nothing (DM-06.6), refused as [`MoveCheck::judge`]
    /// does. It keeps its id, document, revision, versions and public link, loses its folder and
    /// everything that gave somebody access, and gets what a new diagram there gets, the mover as its
    /// creator (DM-06.5). Each team it leaves or enters has it in its log. A move to the place it is in
    /// changes nothing.
    async fn move_to_place(
        &self,
        move_check: MoveCheck<'_>,
        diagram_id: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<(), AppError>;

    /// What [`DiagramRepository::move_to_place`] would do now, with the same refusals.
    async fn read_move_outlook(
        &self,
        move_check: MoveCheck<'_>,
        diagram_id: &str,
    ) -> Result<MoveOutlook, AppError>;

    /// The diagrams of one place the person has a level on, newest `updated_at` first, without
    /// documents, each with that level, whether the person marked it as a favorite and its
    /// thumbnail's revision. Of a team the person is not in it has none.
    async fn list(
        &self,
        user_id: &str,
        place: DiagramPlace<'_>,
    ) -> Result<Vec<DiagramListEntry>, AppError>;

    /// The first `most` diagrams after a position, or from the start without one, of the team, or
    /// without one of the person's own, in the order of [`DiagramPosition`]. As
    /// [`DiagramRepository::list`] it has only those the person has a level on.
    async fn list_page(
        &self,
        user_id: &str,
        team_id: Option<&str>,
        after: Option<&DiagramPosition>,
        most: i64,
    ) -> Result<Vec<DiagramListEntry>, AppError>;

    /// The diagram as [`DiagramRepository::list`] has it, when it is in the team, or without one among
    /// the person's own, and the person has a level on it. Place and level are judged in one query, so
    /// `None` says nothing about which of them was missing.
    async fn find_in_place(
        &self,
        user_id: &str,
        team_id: Option<&str>,
        diagram_id: &str,
    ) -> Result<Option<DiagramListEntry>, AppError>;

    /// Marks or unmarks the diagram as one of the person's favorites (DM-10.1). Marking twice or
    /// unmarking an unmarked one changes nothing.
    async fn set_favorite(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        is_favorite: bool,
        now: OffsetDateTime,
    ) -> Result<(), AppError>;

    /// Stores the image as the thumbnail of `revision` unless a newer one is stored (one
    /// statement), so of two uploads the newer revision's stays (SV-06.13).
    async fn save_thumbnail(
        &self,
        level_check: LevelCheck<'_>,
        diagram_id: &str,
        revision: i64,
        image: Vec<u8>,
        updated_at: OffsetDateTime,
    ) -> Result<ThumbnailOutcome, AppError>;

    /// The diagram's stored image, whose first bytes say its format, `None` when it has none
    /// (SV-06.14).
    async fn find_thumbnail(&self, diagram_id: &str) -> Result<Option<Vec<u8>>, AppError>;
}
