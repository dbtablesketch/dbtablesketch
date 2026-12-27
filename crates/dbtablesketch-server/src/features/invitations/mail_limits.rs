//! How many invitations are sent as mails (TM-09.5), counted in memory. Beyond the limits an
//! invitation is still made, with its link to copy.

use time::{Duration, OffsetDateTime};

use crate::features::rate_limit::RateLimit;

/// How many mails one person's invitations send within [`INVITER_LIMIT_WINDOW`].
pub const MAILS_PER_INVITER: usize = 20;

/// How long a mail counts for the person who invited.
pub const INVITER_LIMIT_WINDOW: Duration = Duration::hours(1);

/// How many mails one person's invitations send to one address within [`ADDRESS_LIMIT_WINDOW`].
pub const MAILS_PER_INVITED_ADDRESS: usize = 3;

/// How long a mail counts for the address it went to.
pub const ADDRESS_LIMIT_WINDOW: Duration = Duration::days(1);

/// The mails each person's invitations sent, shared by every request.
pub struct InvitationMailLimits {
    by_inviter: RateLimit<String>,
    /// By the person who invited and the address in lowercase.
    by_inviter_and_address: RateLimit<(String, String)>,
}

impl Default for InvitationMailLimits {
    fn default() -> Self {
        Self {
            by_inviter: RateLimit::new(MAILS_PER_INVITER, INVITER_LIMIT_WINDOW),
            by_inviter_and_address: RateLimit::new(MAILS_PER_INVITED_ADDRESS, ADDRESS_LIMIT_WINDOW),
        }
    }
}

impl InvitationMailLimits {
    /// Counts a mail and answers whether it may be sent. A mail that one limit refuses does not count
    /// for the other.
    pub(super) fn count(&self, inviter_user_id: &str, address: &str, now: OffsetDateTime) -> bool {
        let inviter_key = inviter_user_id.to_owned();
        let address_key = (inviter_key.clone(), address.to_lowercase());
        let is_locked = self.by_inviter.locked_until(&inviter_key, now).is_some()
            || self
                .by_inviter_and_address
                .locked_until(&address_key, now)
                .is_some();
        !is_locked
            && self.by_inviter.count(inviter_key, now).is_ok()
            && self.by_inviter_and_address.count(address_key, now).is_ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: OffsetDateTime = OffsetDateTime::UNIX_EPOCH;

    // AC: TM-09.5
    #[test]
    fn tm_09_5_a_mail_one_limit_refuses_does_not_count_for_the_other() {
        let mail_limits = InvitationMailLimits::default();
        for _ in 0..MAILS_PER_INVITED_ADDRESS {
            assert!(mail_limits.count("ada", "new@example.com", NOW));
        }
        for _ in 0..MAILS_PER_INVITER {
            assert!(!mail_limits.count("ada", "New@Example.com", NOW));
        }
        for number in MAILS_PER_INVITED_ADDRESS..MAILS_PER_INVITER {
            assert!(mail_limits.count("ada", &format!("person-{number}@example.com"), NOW));
        }
        assert!(!mail_limits.count("ada", "one-too-many@example.com", NOW));
        assert!(mail_limits.count("grace", "new@example.com", NOW));
    }
}
