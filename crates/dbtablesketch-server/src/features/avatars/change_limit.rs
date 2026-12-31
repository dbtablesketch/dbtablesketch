//! How often a person may set or remove their photo (AC-07.4), counted in memory.

use time::{Duration, OffsetDateTime};

use crate::features::rate_limit::RateLimit;

/// How many changes one account may make within [`AVATAR_CHANGE_WINDOW`].
pub const AVATAR_CHANGES_PER_ACCOUNT: usize = 30;

/// How long a change counts.
pub const AVATAR_CHANGE_WINDOW: Duration = Duration::hours(1);

/// The changes each account made within the window, shared by every request.
pub struct AvatarChangeLimit {
    by_user_id: RateLimit<String>,
}

impl Default for AvatarChangeLimit {
    fn default() -> Self {
        Self {
            by_user_id: RateLimit::new(AVATAR_CHANGES_PER_ACCOUNT, AVATAR_CHANGE_WINDOW),
        }
    }
}

impl AvatarChangeLimit {
    /// Counts a change of the account, or answers when it may make the next one and counts nothing.
    pub(super) fn count(&self, user_id: &str, now: OffsetDateTime) -> Result<(), OffsetDateTime> {
        self.by_user_id.count(user_id.to_owned(), now)
    }
}
