//! How many confirmations are sent as mails (AC-06.1), counted in memory.

use time::{Duration, OffsetDateTime};

use crate::features::rate_limit::RateLimit;

/// How many confirmation mails go out for one account within [`MAIL_LIMIT_WINDOW`].
pub const MAILS_PER_ACCOUNT: usize = 3;

/// How long a mail counts for its account.
pub const MAIL_LIMIT_WINDOW: Duration = Duration::hours(1);

/// The confirmation mails of each account, shared by every request.
pub struct ConfirmationMailLimit {
    by_user_id: RateLimit<String>,
}

impl Default for ConfirmationMailLimit {
    fn default() -> Self {
        Self {
            by_user_id: RateLimit::new(MAILS_PER_ACCOUNT, MAIL_LIMIT_WINDOW),
        }
    }
}

impl ConfirmationMailLimit {
    /// Counts a mail for the account, or answers when it may get the next one and counts nothing.
    pub(super) fn count(&self, user_id: &str, now: OffsetDateTime) -> Result<(), OffsetDateTime> {
        self.by_user_id.count(user_id.to_owned(), now)
    }
}
