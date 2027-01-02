//! The rules of stored diagrams (SV-06.1 to SV-06.7, SV-06.12 to SV-06.14, DM-10.1): each document
//! is read with the core before it is stored, a user does with a diagram what their level allows
//! (TM-03), a save moves the revision on only from the revision stored now, a thumbnail never goes
//! back to an older revision, and a favorite is each user's own.

use std::borrow::Cow;
use std::collections::HashSet;
use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::FromRef;
use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::model::{Diagram, Dialect};
use time::OffsetDateTime;

use super::diagram_lock::is_same_but_for_lock;
use super::place::{MoveCheck, MoveOutlook};
use super::repository::{
    CreateOutcome, DiagramChange, DiagramListEntry, DiagramListFields, DiagramPlace,
    DiagramPosition, DiagramRepository, NewDiagram, SaveOutcome, StoredDiagram, ThumbnailOutcome,
};
use super::thumbnail_format::ThumbnailFormat;
use crate::error::{AppError, FieldError};
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::service::AccessService;
use crate::features::accounts::repository::User;
use crate::features::api::idempotency::KeyedRequest;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::Clock;
use crate::features::discussions::anchor::{Anchor, objects_of};
use crate::features::live::service::LiveService;
use crate::features::sharing::repository::DiagramAccess;
use crate::features::teams::service::TeamService;
use crate::state::AppState;

/// The message a missing diagram answers with; one the user has no level on answers the same
/// (SV-06.6).
pub const DIAGRAM_NOT_FOUND_MESSAGE: &str = "No diagram has this id.";

/// The field error a thumbnail's missing, non-integer or unknown `revision` answers with.
const THUMBNAIL_REVISION_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("revision"),
    code: "thumbnail_revision_invalid",
    message: "Give the revision the thumbnail was made from, one the diagram has had.",
};

/// A leading byte order mark, which the core reads past and the stored text leaves out.
const BYTE_ORDER_MARK: char = '\u{feff}';

/// A diagram just created.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CreatedDiagram {
    /// The document's `id`.
    pub id: String,
    /// The stored revision, 1.
    pub revision: i64,
    /// When the diagram was created.
    pub updated_at: OffsetDateTime,
}

/// A diagram just saved.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SavedDiagram {
    /// The new revision.
    pub revision: i64,
    /// When the diagram was saved.
    pub updated_at: OffsetDateTime,
    /// Whether the diagram is public, and its share id then (SH-01).
    pub access: DiagramAccess,
}

/// A diagram as a user opens it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OpenedDiagram {
    /// The diagram with its document.
    pub stored: StoredDiagram,
    /// What the user may do with it.
    pub level: AccessLevel,
}

/// One page of the diagrams of a place.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiagramPage {
    /// The diagrams, the newest made first.
    pub entries: Vec<DiagramListEntry>,
    /// The position the next page comes after, `None` on the last page.
    pub next_after: Option<DiagramPosition>,
}

/// A document read with the core and ready to store.
pub(crate) struct CheckedDocument {
    /// The document's `id`.
    pub(crate) id: String,
    /// The document as text, exactly as received but for a leading byte order mark.
    pub(crate) text: String,
    /// The fields the list shows.
    pub(crate) list_fields: DiagramListFields,
    /// The tables, groups and notes it has.
    pub(crate) objects: HashSet<Anchor>,
    /// The diagram as the core read it.
    pub(crate) diagram: Diagram,
}

/// Creates, reads, saves, deletes, lists and stars diagrams for the signed-in user, with the ports
/// it needs.
#[derive(Clone)]
pub struct DiagramService {
    diagrams: Arc<dyn DiagramRepository>,
    access: AccessService,
    access_changes: Arc<dyn AccessChanges>,
    teams: TeamService,
    live: LiveService,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for DiagramService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            diagrams: state.diagrams.clone(),
            access: AccessService::from_ref(state),
            access_changes: state.access_changes.clone(),
            teams: TeamService::from_ref(state),
            live: LiveService::from_ref(state),
            clock: state.clock.clone(),
        }
    }
}

impl DiagramService {
    /// Stores a new diagram under its document's `id` at revision 1 (SV-06.1); an id any user's
    /// diagram has answers `diagram_exists` and changes nothing (decision D2). With a team it goes
    /// there (row B2), and a team the user is not in answers as one that does not exist (DM-06.3).
    pub async fn create(
        &self,
        creator: &User,
        team_id: Option<String>,
        document: Bytes,
    ) -> Result<CreatedDiagram, AppError> {
        self.create_for_request(creator, team_id, document, None)
            .await
    }

    /// As [`DiagramService::create`], for a request that may have taken a key (AP-06.6), which then gets
    /// the diagram as it is stored.
    pub async fn create_for_request(
        &self,
        creator: &User,
        team_id: Option<String>,
        document: Bytes,
        keyed_request: Option<&KeyedRequest>,
    ) -> Result<CreatedDiagram, AppError> {
        let checked_document = read_diagram_document(&document)?;
        let new_diagram = NewDiagram {
            id: checked_document.id.clone(),
            creator_user_id: creator.id.clone(),
            team_id,
            document: checked_document.text,
            list_fields: checked_document.list_fields,
            created_at: self.clock.now(),
        };
        let outcome = match keyed_request {
            Some(keyed_request) => {
                self.diagrams
                    .create_for_key(new_diagram, keyed_request)
                    .await?
            }
            None => self.diagrams.create(new_diagram).await?,
        };
        match outcome {
            CreateOutcome::Created {
                revision,
                updated_at,
            } => Ok(CreatedDiagram {
                id: checked_document.id,
                revision,
                updated_at,
            }),
            CreateOutcome::AlreadyExists => Err(AppError::DiagramExists),
        }
    }

    /// The diagram with its document as it was last saved (SV-06.2), and the user's level on it
    /// (TM-03.3), which is view at least; without one it answers as a missing diagram.
    pub async fn find(&self, user: &User, diagram_id: &str) -> Result<OpenedDiagram, AppError> {
        let level = self
            .access
            .require_level(user, diagram_id, AccessLevel::View)
            .await?;
        let stored = self.find_stored(diagram_id).await?;
        Ok(OpenedDiagram { stored, level })
    }

    /// The stored diagram, for a user whose level was asked for before.
    async fn find_stored(&self, diagram_id: &str) -> Result<StoredDiagram, AppError> {
        self.diagrams
            .find(diagram_id)
            .await?
            .ok_or_else(diagram_not_found)
    }

    /// Saves a new version from `base_revision` (SV-06.3), which needs edit; an older base revision
    /// answers `revision_conflict` with the stored one and changes nothing (SV-06.4, decision D5).
    /// A document whose `id` is not `diagram_id` is not this diagram's document (decision D7). While
    /// people edit the diagram live it reaches them as one change (RT-07.4). A locked diagram takes only a
    /// document that is the same but for the lock, else it answers `diagram_locked` (DM-12.6).
    pub async fn save(
        &self,
        user: &User,
        diagram_id: &str,
        base_revision: i64,
        document: Bytes,
    ) -> Result<SavedDiagram, AppError> {
        let checked_document = read_diagram_document(&document)?;
        if checked_document.id != diagram_id {
            return Err(AppError::InvalidDocument);
        }
        if self.live.has_receivers(diagram_id).await {
            return self
                .live
                .save_document(
                    &user.id,
                    diagram_id,
                    base_revision,
                    checked_document.text,
                    checked_document.diagram,
                )
                .await;
        }
        let level_check = LevelCheck::new(&user.id, AccessLevel::Edit);
        let mut change = DiagramChange {
            document: checked_document.text,
            list_fields: checked_document.list_fields,
            objects: checked_document.objects,
            is_same_but_for_lock: false,
            updated_at: self.clock.now(),
        };
        let mut outcome = self
            .diagrams
            .save(level_check, diagram_id, base_revision, &change)
            .await?;
        if outcome == SaveOutcome::Locked {
            // Only now, so that no other save reads the stored document.
            let stored = self.find_stored(diagram_id).await?;
            if stored.revision != base_revision {
                return Err(AppError::RevisionConflict {
                    stored_revision: stored.revision,
                });
            }
            let locked = read_document(stored.document.as_bytes())
                .map_err(|_| AppError::internal("a stored document is not readable"))?;
            change.is_same_but_for_lock =
                is_same_but_for_lock(&locked.diagram, &checked_document.diagram);
            if change.is_same_but_for_lock {
                outcome = self
                    .diagrams
                    .save(level_check, diagram_id, base_revision, &change)
                    .await?;
            }
        }
        match outcome {
            SaveOutcome::Saved {
                revision,
                updated_at,
                access,
            } => {
                self.live.take_in_saved(diagram_id, revision).await;
                Ok(SavedDiagram {
                    revision,
                    updated_at,
                    access,
                })
            }
            SaveOutcome::RevisionConflict { stored_revision } => {
                Err(AppError::RevisionConflict { stored_revision })
            }
            SaveOutcome::Locked => Err(AppError::DiagramLocked),
        }
    }

    /// The diagrams of one place the user can open (DM-06.2), newest `updated_at` first, with the
    /// fields the list shows and never the documents (SV-06.6, SV-06.12). A team the user is not in
    /// answers as one that does not exist.
    pub async fn list(
        &self,
        user: &User,
        place: DiagramPlace<'_>,
    ) -> Result<Vec<DiagramListEntry>, AppError> {
        if let DiagramPlace::Team(team_id) = place {
            self.teams.find(user, team_id).await?;
        }
        self.diagrams.list(&user.id, place).await
    }

    /// Up to `entry_count` diagrams for a token that opens one place (AP-02): of the team, or without
    /// one the user's own, each with a level of the user at this moment. Nothing in it tells whether
    /// there are others.
    pub async fn list_page(
        &self,
        user: &User,
        team_id: Option<&str>,
        after: Option<&DiagramPosition>,
        entry_count: usize,
    ) -> Result<DiagramPage, AppError> {
        // One more than the page has shows whether another one follows.
        let most = i64::try_from(entry_count + 1).map_err(AppError::internal)?;
        let mut entries = self
            .diagrams
            .list_page(&user.id, team_id, after, most)
            .await?;
        let has_next_page = entries.len() > entry_count;
        entries.truncate(entry_count);
        let next_after = entries
            .last()
            .filter(|_| has_next_page)
            .map(|entry| DiagramPosition {
                created_at: entry.created_at,
                id: entry.id.clone(),
            });
        Ok(DiagramPage {
            entries,
            next_after,
        })
    }

    /// The diagram as the list shows it, for a token that opens one place (AP-03): the team, or without
    /// one the user's own diagrams. One of another place, one the user has no level on and one that does
    /// not exist answer the same. PostgreSQL takes no zero byte in a text, so an id with one never
    /// reaches the database.
    pub async fn find_in_place(
        &self,
        user: &User,
        team_id: Option<&str>,
        diagram_id: &str,
    ) -> Result<DiagramListEntry, AppError> {
        if diagram_id.contains('\0') {
            return Err(diagram_not_found());
        }
        self.diagrams
            .find_in_place(&user.id, team_id, diagram_id)
            .await?
            .ok_or_else(diagram_not_found)
    }

    /// The document, as it is now, of a diagram that [`DiagramService::find_in_place`] just answered
    /// (AP-04): that alone judges place and level.
    pub async fn open_found(&self, found: &DiagramListEntry) -> Result<StoredDiagram, AppError> {
        self.find_stored(&found.id).await
    }

    /// Stores `image` as the diagram's thumbnail at `revision` (SV-06.13). Checked in this order:
    /// the user has edit (else the refusal of [`LevelCheck::judge`]), the content type is
    /// `image/webp` or `image/png` (else 415), the body fits the route's limit (else the 413 in
    /// `image`) and begins as a file of that type does (else 415), and the revision is one the
    /// diagram has had, from 1 to its current one (else 422). An upload for an older revision than
    /// the stored thumbnail's answers `thumbnail_outdated` and keeps it.
    pub async fn save_thumbnail(
        &self,
        user: &User,
        diagram_id: &str,
        revision: Option<i64>,
        content_type: Option<&str>,
        image: Result<Bytes, AppError>,
    ) -> Result<(), AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Edit)
            .await?;
        let stored = self.find_stored(diagram_id).await?;
        let format =
            ThumbnailFormat::named_by(content_type).ok_or_else(thumbnail_format_invalid)?;
        let image = image?;
        if !format.begins(&image) {
            return Err(thumbnail_format_invalid());
        }
        let revision = revision
            .filter(|revision| (1..=stored.revision).contains(revision))
            .ok_or_else(|| AppError::InvalidFields(vec![THUMBNAIL_REVISION_INVALID]))?;
        let outcome = self
            .diagrams
            .save_thumbnail(
                LevelCheck::new(&user.id, AccessLevel::Edit),
                diagram_id,
                revision,
                image.to_vec(),
                self.clock.now(),
            )
            .await?;
        match outcome {
            ThumbnailOutcome::Saved => Ok(()),
            ThumbnailOutcome::Outdated { stored_revision } => {
                Err(AppError::ThumbnailOutdated { stored_revision })
            }
        }
    }

    /// The diagram's stored thumbnail (SV-06.14), which needs view; a diagram without one answers
    /// as a missing diagram.
    pub async fn find_thumbnail(&self, user: &User, diagram_id: &str) -> Result<Vec<u8>, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::View)
            .await?;
        self.diagrams
            .find_thumbnail(diagram_id)
            .await?
            .ok_or_else(diagram_not_found)
    }

    /// Marks or unmarks the diagram as one of the user's favorites (DM-10.1), which needs view;
    /// sending the same twice changes nothing more.
    pub async fn set_favorite(
        &self,
        user: &User,
        diagram_id: &str,
        is_favorite: bool,
    ) -> Result<(), AppError> {
        self.diagrams
            .set_favorite(
                LevelCheck::new(&user.id, AccessLevel::View),
                diagram_id,
                is_favorite,
                self.clock.now(),
            )
            .await
    }

    /// Moves the diagram into a team, or with `None` to the user's own diagrams (DM-06.4).
    pub async fn move_to_place(
        &self,
        user: &User,
        diagram_id: &str,
        target_team_id: Option<&str>,
    ) -> Result<(), AppError> {
        let move_check = MoveCheck {
            user_id: &user.id,
            target_team_id,
        };
        let audit_source = AuditSource::by_user(&user.id, self.clock.now());
        self.diagrams
            .move_to_place(move_check, diagram_id, audit_source)
            .await?;
        self.tell_change(diagram_id);
        Ok(())
    }

    /// What that move would do, for the user to read first (DM-06.5).
    pub async fn move_outlook(
        &self,
        user: &User,
        diagram_id: &str,
        target_team_id: Option<&str>,
    ) -> Result<MoveOutlook, AppError> {
        let move_check = MoveCheck {
            user_id: &user.id,
            target_team_id,
        };
        self.diagrams
            .read_move_outlook(move_check, diagram_id)
            .await
    }

    /// Deletes the diagram (SV-06.5), which needs admin.
    pub async fn delete(&self, user: &User, diagram_id: &str) -> Result<(), AppError> {
        self.diagrams
            .delete(
                LevelCheck::new(&user.id, AccessLevel::Admin),
                diagram_id,
                AuditSource::by_user(&user.id, self.clock.now()),
            )
            .await?;
        self.tell_change(diagram_id);
        Ok(())
    }

    fn tell_change(&self, diagram_id: &str) {
        self.access_changes
            .tell(AccessChange::OfDiagram(diagram_id.to_owned()));
    }
}

/// The 404 a missing diagram, and one the user has no level on, answers with.
pub(crate) fn diagram_not_found() -> AppError {
    AppError::NotFound {
        message: DIAGRAM_NOT_FOUND_MESSAGE.to_owned(),
    }
}

/// The 415 of a thumbnail that is neither WebP nor PNG, or not what it says (SV-06.13).
fn thumbnail_format_invalid() -> AppError {
    AppError::UnsupportedMediaType {
        message: "Thumbnails must be WebP or PNG images.",
    }
}

/// Whether a request's content type, if it has one, is the expected one, compared without its
/// parameters and case.
pub(crate) fn is_content_type(content_type: Option<&str>, expected_content_type: &str) -> bool {
    let media_type = content_type.and_then(|content_type| content_type.split(';').next());
    media_type.is_some_and(|media_type| {
        media_type
            .trim()
            .eq_ignore_ascii_case(expected_content_type)
    })
}

/// Reads a document with the core (decision D4): its id, text and list fields, or why it cannot
/// be stored (SV-06.7).
pub(crate) fn read_diagram_document(document: &[u8]) -> Result<CheckedDocument, AppError> {
    let read = read_document(document).map_err(|_| AppError::InvalidDocument)?;
    if read.is_read_only {
        return Err(AppError::FormatTooNew);
    }
    let text = std::str::from_utf8(document).map_err(|_| AppError::InvalidDocument)?;
    let diagram = read.diagram;
    Ok(CheckedDocument {
        text: text
            .strip_prefix(BYTE_ORDER_MARK)
            .unwrap_or(text)
            .to_owned(),
        list_fields: list_fields_of(&diagram)?,
        objects: objects_of(&diagram),
        id: diagram.id.clone(),
        diagram,
    })
}

/// The fields the list shows, read from the diagram.
pub fn list_fields_of(diagram: &Diagram) -> Result<DiagramListFields, AppError> {
    Ok(DiagramListFields {
        name: diagram.name.clone(),
        description: diagram.description.clone(),
        dialect: dialect_wire_name(diagram.dialect)?,
        table_count: i64::try_from(diagram.schema.tables.len()).map_err(AppError::internal)?,
        is_locked: diagram.settings.locked,
    })
}

/// The dialect as the file format writes it, `postgresql` for example.
fn dialect_wire_name(dialect: Dialect) -> Result<String, AppError> {
    match serde_json::to_value(dialect).map_err(AppError::internal)? {
        serde_json::Value::String(wire_name) => Ok(wire_name),
        _ => Err(AppError::internal("a dialect is written as a string")),
    }
}
