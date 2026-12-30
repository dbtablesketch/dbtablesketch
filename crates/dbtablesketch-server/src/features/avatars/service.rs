//! The rules of a person's own photo (AC-07.4, AC-07.5).

use std::borrow::Cow;
use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::FromRef;

use super::avatar_id::AvatarId;
use super::change_limit::AvatarChangeLimit;
use super::jpeg_size::{JpegSize, jpeg_size};
use super::repository::AvatarRepository;
use crate::error::{AppError, FieldError};
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::accounts::repository::User;
use crate::features::auth::clock::Clock;
use crate::features::auth::session_service::seconds_until;
use crate::features::diagrams::service::is_content_type;
use crate::state::AppState;

/// The one content type a photo is sent and answered as.
pub const AVATAR_CONTENT_TYPE: &str = "image/jpeg";

/// The width and height of every photo in pixels: what the browser makes of any picture.
pub const AVATAR_SIDE_PIXELS: u16 = 256;

const AVATAR_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("image"),
    code: "avatar_invalid",
    message: "Send a JPEG image of 256 by 256 pixels.",
};

/// Stores, removes and reads photos, with the ports it needs.
#[derive(Clone)]
pub struct AvatarService {
    avatars: Arc<dyn AvatarRepository>,
    change_limit: Arc<AvatarChangeLimit>,
    access_changes: Arc<dyn AccessChanges>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for AvatarService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            avatars: state.avatars.clone(),
            change_limit: state.avatar_change_limit.clone(),
            access_changes: state.access_changes.clone(),
            clock: state.clock.clone(),
        }
    }
}

impl AvatarService {
    /// Stores the person's photo in place of the one before and answers its new id. Refused in this
    /// order: another content type (415), a body over the route's limit (the 413 in `image`), anything
    /// but a JPEG of the one size (422), and too many changes (429); only a photo that would be stored
    /// counts.
    pub async fn save_avatar(
        &self,
        user: &User,
        content_type: Option<&str>,
        image: Result<Bytes, AppError>,
    ) -> Result<AvatarId, AppError> {
        if !is_content_type(content_type, AVATAR_CONTENT_TYPE) {
            return Err(AppError::UnsupportedMediaType {
                message: "Photos must be JPEG images.",
            });
        }
        let image = image?;
        let expected_size = JpegSize {
            width: AVATAR_SIDE_PIXELS,
            height: AVATAR_SIDE_PIXELS,
        };
        if jpeg_size(&image) != Some(expected_size) {
            return Err(AppError::InvalidFields(vec![AVATAR_INVALID]));
        }
        self.count_change(user)?;
        let avatar_id = AvatarId::generate()?;
        self.avatars
            .save_avatar(&user.id, &avatar_id, image.to_vec())
            .await?;
        self.tell_connections(user);
        Ok(avatar_id)
    }

    /// Removes the person's photo, also when they have none.
    pub async fn delete_avatar(&self, user: &User) -> Result<(), AppError> {
        self.count_change(user)?;
        self.avatars.delete_avatar(&user.id).await?;
        self.tell_connections(user);
        Ok(())
    }

    /// The photo an id opens, for anybody who is signed in: whoever is told a name is told the id beside
    /// it (decision D40). The same 404 for an id that was replaced, removed or never there.
    pub async fn find_avatar(&self, avatar_id: Option<&str>) -> Result<Vec<u8>, AppError> {
        let Some(avatar_id) = avatar_id.and_then(AvatarId::parse) else {
            return Err(avatar_not_found());
        };
        self.avatars
            .find_avatar(&avatar_id)
            .await?
            .ok_or_else(avatar_not_found)
    }

    /// The person's live connections ask again what the others are told of them (AC-07.6).
    fn tell_connections(&self, user: &User) {
        self.access_changes
            .tell(AccessChange::OfPerson(user.id.clone()));
    }

    fn count_change(&self, user: &User) -> Result<(), AppError> {
        let now = self.clock.now();
        self.change_limit
            .count(&user.id, now)
            .map_err(|locked_until| AppError::TooManyAvatarChanges {
                retry_after_seconds: seconds_until(now, locked_until),
            })
    }
}

fn avatar_not_found() -> AppError {
    AppError::NotFound {
        message: "There is no such photo.".to_owned(),
    }
}
