//! The statements of the photos, the same on both databases.

/// Stores the photo `$3` with the id `$2` for the person `$1` in place of the one before.
pub(super) const SAVE_AVATAR: &str = "INSERT INTO user_avatars (user_id, avatar_id, image) \
     VALUES ($1, $2, $3) ON CONFLICT (user_id) DO UPDATE SET \
     avatar_id = excluded.avatar_id, image = excluded.image";

/// Deletes the photo of the person `$1`.
pub(super) const DELETE_AVATAR: &str = "DELETE FROM user_avatars WHERE user_id = $1";

/// Selects the bytes of the photo with the id `$1`.
pub(super) const SELECT_AVATAR: &str = "SELECT image FROM user_avatars WHERE avatar_id = $1";
