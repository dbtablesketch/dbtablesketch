//! What the photo endpoints answer.

use serde::Serialize;

use super::avatar_id::AvatarId;

/// The answer to a stored photo.
#[derive(Debug, Serialize)]
pub struct AvatarBody {
    /// The new photo's id, for `GET /api/avatars/{avatar_id}`.
    pub avatar_id: String,
}

impl From<AvatarId> for AvatarBody {
    fn from(avatar_id: AvatarId) -> Self {
        Self {
            avatar_id: avatar_id.as_str().to_owned(),
        }
    }
}
