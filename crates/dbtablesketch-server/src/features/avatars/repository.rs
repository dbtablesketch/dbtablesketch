//! The port the photos are stored behind.

use async_trait::async_trait;

use super::avatar_id::AvatarId;
use crate::error::AppError;

/// Where the photos are stored, one for each account. An admin removes somebody's with
/// `InstanceUserRepository::remove_avatar`, and deleting an account deletes its photo.
#[async_trait]
pub trait AvatarRepository: Send + Sync {
    /// Stores the person's photo in place of the one before, whose id opens nothing from then on.
    async fn save_avatar(
        &self,
        user_id: &str,
        avatar_id: &AvatarId,
        image: Vec<u8>,
    ) -> Result<(), AppError>;

    /// Deletes the person's photo, if they have one.
    async fn delete_avatar(&self, user_id: &str) -> Result<(), AppError>;

    /// The bytes of the photo with this id.
    async fn find_avatar(&self, avatar_id: &AvatarId) -> Result<Option<Vec<u8>>, AppError>;
}
