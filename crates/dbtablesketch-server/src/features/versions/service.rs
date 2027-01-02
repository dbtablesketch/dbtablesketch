//! The rules of tagged versions (VH-01.3, VH-01.5, VH-02.2, VH-02.3, VH-03.3): a version has a
//! name and may have a note, is a copy of the revision stored now, and is there for everybody
//! who can open the diagram.

use std::borrow::Cow;
use std::sync::Arc;

use axum::extract::FromRef;

use super::repository::{
    NewVersion, StoredVersion, TagOutcome, VersionListEntry, VersionRepository,
};
use crate::error::{AppError, FieldError};
use crate::features::access::level::{AccessLevel, LevelCheck};
use crate::features::access::service::AccessService;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::{Clock, uuid_v7_at};
use crate::state::AppState;

/// The message a missing version answers with; a version of another diagram answers the
/// same.
pub const VERSION_NOT_FOUND_MESSAGE: &str = "No version has this id.";

/// The most characters a version's name may have, after trimming (VH-01.1).
pub const VERSION_NAME_MAX_CHARACTERS: usize = 100;

/// The most characters a version's note may have (VH-01.1).
pub const VERSION_NOTE_MAX_CHARACTERS: usize = 2_000;

/// What the user gives to tag a version.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VersionInput {
    /// The name, trimmed before it is stored.
    pub name: String,
    /// The note, kept as written; empty for none.
    pub note: String,
    /// The revision to copy, the one just saved; `None` for the newest.
    pub revision: Option<i64>,
}

/// Tags, lists, reads and deletes versions of diagrams for the signed-in user, with the ports it
/// needs.
#[derive(Clone)]
pub struct VersionService {
    versions: Arc<dyn VersionRepository>,
    access: AccessService,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for VersionService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            versions: state.versions.clone(),
            access: AccessService::from_ref(state),
            clock: state.clock.clone(),
        }
    }
}

impl VersionService {
    /// Tags the stored document as a version by the user (VH-01.3), which needs edit. The name and
    /// note are checked before the storage is asked (`invalid_version`); a revision other than the
    /// stored one answers `revision_conflict`. Nothing is stored on either. Without a revision the
    /// newest one is tagged, with everything confirmed before (RT-07.5).
    pub async fn tag(
        &self,
        user: &User,
        diagram_id: &str,
        input: VersionInput,
    ) -> Result<VersionListEntry, AppError> {
        let name = input.name.trim();
        let field_errors: Vec<_> = [name_field_error(name), note_field_error(&input.note)]
            .into_iter()
            .flatten()
            .collect();
        if !field_errors.is_empty() {
            return Err(AppError::InvalidVersion(field_errors));
        }

        let created_at = self.clock.now();
        let new_version = NewVersion {
            id: uuid_v7_at(created_at),
            diagram_id: diagram_id.to_owned(),
            revision: input.revision,
            name: name.to_owned(),
            note: input.note,
            created_at,
        };
        let outcome = self
            .versions
            .tag(
                LevelCheck::new(&user.id, AccessLevel::Edit),
                new_version.clone(),
            )
            .await?;
        match outcome {
            TagOutcome::Tagged { revision } => Ok(VersionListEntry {
                id: new_version.id,
                name: new_version.name,
                note: new_version.note,
                revision,
                created_at,
                author_name: Some(user.name.clone()),
            }),
            TagOutcome::RevisionConflict { stored_revision } => {
                Err(AppError::RevisionConflict { stored_revision })
            }
        }
    }

    /// The diagram's versions, newest first, without their documents (VH-02.2), which needs view.
    pub async fn list(
        &self,
        user: &User,
        diagram_id: &str,
    ) -> Result<Vec<VersionListEntry>, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::View)
            .await?;
        self.versions.list(diagram_id).await
    }

    /// One version with its document as it was tagged (VH-03.3), which needs view.
    pub async fn find(
        &self,
        user: &User,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<StoredVersion, AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::View)
            .await?;
        self.versions
            .find(diagram_id, version_id)
            .await?
            .ok_or_else(version_not_found)
    }

    /// Deletes one version (VH-02.3); the diagram and its other versions stay. One's own needs
    /// edit, another person's admin (rows A3 and A4 of decision D24), and so does one whose
    /// author's account is gone. A version never gets another author, so reading them before the
    /// write is safe.
    pub async fn delete(
        &self,
        user: &User,
        diagram_id: &str,
        version_id: &str,
    ) -> Result<(), AppError> {
        self.access
            .require_level(user, diagram_id, AccessLevel::Edit)
            .await?;
        let author = self
            .versions
            .find_author(diagram_id, version_id)
            .await?
            .ok_or_else(version_not_found)?;
        let needed_level = if author.user_id.as_ref() == Some(&user.id) {
            AccessLevel::Edit
        } else {
            AccessLevel::Admin
        };
        let is_deleted = self
            .versions
            .delete(
                LevelCheck::new(&user.id, needed_level),
                diagram_id,
                version_id,
                AuditSource::by_user(&user.id, self.clock.now()),
            )
            .await?;
        if is_deleted {
            Ok(())
        } else {
            Err(version_not_found())
        }
    }
}

/// The name rule, for a name already trimmed: 1 to 100 characters.
fn name_field_error(trimmed_name: &str) -> Option<FieldError> {
    if trimmed_name.is_empty() {
        return Some(FieldError {
            field: Cow::Borrowed("name"),
            code: "name_required",
            message: "Enter a name.",
        });
    }
    if trimmed_name.chars().count() > VERSION_NAME_MAX_CHARACTERS {
        return Some(FieldError {
            field: Cow::Borrowed("name"),
            code: "name_too_long",
            message: "Use at most 100 characters.",
        });
    }
    None
}

/// The note rule: at most 2,000 characters.
fn note_field_error(note: &str) -> Option<FieldError> {
    (note.chars().count() > VERSION_NOTE_MAX_CHARACTERS).then_some(FieldError {
        field: Cow::Borrowed("note"),
        code: "note_too_long",
        message: "Use at most 2,000 characters.",
    })
}

/// The 404 a missing version answers with.
fn version_not_found() -> AppError {
    AppError::NotFound {
        message: VERSION_NOT_FOUND_MESSAGE.to_owned(),
    }
}
