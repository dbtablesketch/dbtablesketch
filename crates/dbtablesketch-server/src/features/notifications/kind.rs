//! The registry of notifications. A new kind is a type that implements [`Notification`], with its entry
//! in [`NOTIFICATION_KINDS`] and its mail in `mail_text.rs`.

use async_trait::async_trait;

use super::diagram_shared::DIAGRAM_SHARED;
use super::discussion_mention::DISCUSSION_MENTION;
use super::discussion_reply::DISCUSSION_REPLY;
use super::invitation_accepted::INVITATION_ACCEPTED;
use super::mail_at_its_turn::NotificationFacts;
use crate::error::AppError;
use crate::features::email::mail_text::{MailKind, UnsubscribeLinks};

/// A kind of notification, which each person turns on and off.
#[derive(Debug, PartialEq, Eq)]
pub struct NotificationKind {
    /// Its name in the API, the database and an unsubscribe token, and that of its mail in log lines.
    /// It has no `.`, which ends it in a token.
    pub name: &'static str,
    /// Whether somebody who never chose gets it.
    pub is_on_by_default: bool,
}

/// Every kind.
pub static NOTIFICATION_KINDS: [&NotificationKind; 4] = [
    &DIAGRAM_SHARED,
    &INVITATION_ACCEPTED,
    &DISCUSSION_MENTION,
    &DISCUSSION_REPLY,
];

impl NotificationKind {
    /// The kind with this name.
    pub fn named(name: &str) -> Option<&'static Self> {
        NOTIFICATION_KINDS
            .iter()
            .copied()
            .find(|kind| kind.name == name)
    }
}

/// Something one person did that another one hears of. It holds ids only, so that its mail says what is
/// true when it is sent.
#[async_trait]
pub trait Notification: Send + Sync {
    /// Its kind.
    fn kind(&self) -> &'static NotificationKind;

    /// The person who hears of it.
    fn recipient_user_id(&self) -> &str;

    /// The person who did it.
    fn actor_user_id(&self) -> &str;

    /// What its mail says now, `None` when it is no longer true or no longer the recipient's to know
    /// (AC-06.4).
    async fn mail_text(
        &self,
        facts: &NotificationFacts,
        actor_name: String,
        unsubscribe_links: UnsubscribeLinks,
    ) -> Result<Option<Box<dyn MailKind>>, AppError>;

    /// Takes back what [`Notification::mail_text`] stored, when no mail was sent in the end. Only one
    /// that waited ([`super::service::NotificationService::notify_after`]) is asked.
    async fn take_back(&self, _facts: &NotificationFacts) -> Result<(), AppError> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::email::mail_text::example_of_every_kind;

    // AC: AC-06.3
    #[test]
    fn ac_06_3_every_kind_has_a_mail_and_a_name_of_its_own_and_is_on_by_default() {
        let mail_names: Vec<_> = example_of_every_kind("Ada")
            .iter()
            .map(|mail_kind| mail_kind.name())
            .collect();
        for kind in NOTIFICATION_KINDS {
            assert!(mail_names.contains(&kind.name), "{} has no mail", kind.name);
            assert!(!kind.name.contains('.'), "{}", kind.name);
            assert!(kind.is_on_by_default, "{}", kind.name);
            let same_name_count = NOTIFICATION_KINDS
                .iter()
                .filter(|other| other.name == kind.name)
                .count();
            assert_eq!(same_name_count, 1, "{}", kind.name);
        }
    }
}
