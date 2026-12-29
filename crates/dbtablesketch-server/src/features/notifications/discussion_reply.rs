//! Somebody wrote in a discussion that a person takes part in, or in one of a personal diagram of
//! theirs (DS-09.4).

use async_trait::async_trait;

use super::kind::{Notification, NotificationKind};
use super::mail_at_its_turn::NotificationFacts;
use crate::error::AppError;
use crate::features::email::mail_text::{DiscussionReplyMail, MailKind, UnsubscribeLinks};

/// The kind.
pub static DISCUSSION_REPLY: NotificationKind = NotificationKind {
    name: "discussion_reply",
    is_on_by_default: true,
};

/// A new message in a thread, for one person.
pub struct DiscussionReply {
    /// The person who hears of it.
    pub hearer_user_id: String,
    /// The person who wrote the message.
    pub author_user_id: String,
    /// The diagram.
    pub diagram_id: String,
    /// The thread the message is in.
    pub thread_id: String,
    /// The message.
    pub message_id: String,
    /// Its place in the thread.
    pub message_number: i64,
}

#[async_trait]
impl Notification for DiscussionReply {
    fn kind(&self) -> &'static NotificationKind {
        &DISCUSSION_REPLY
    }

    fn recipient_user_id(&self) -> &str {
        &self.hearer_user_id
    }

    fn actor_user_id(&self) -> &str {
        &self.author_user_id
    }

    /// `None` when they have read the message by now, when it is deleted or mentions them, when they
    /// cannot open the diagram any more, and when an earlier mail about the thread is still unread
    /// (DS-09.6). Otherwise the thread is claimed for this mail, which is asked last, so that nothing
    /// holds a claim without sending.
    async fn mail_text(
        &self,
        facts: &NotificationFacts,
        actor_name: String,
        unsubscribe_links: UnsubscribeLinks,
    ) -> Result<Option<Box<dyn MailKind>>, AppError> {
        let user_id = &self.hearer_user_id;
        let level = facts.find_level(user_id, &self.diagram_id).await?;
        let diagram_name = facts.find_diagram_name(&self.diagram_id).await?;
        let (Some(_), Some(diagram_name)) = (level, diagram_name) else {
            return Ok(None);
        };
        let is_claimed = facts
            .discussions
            .claim_reply_mail(&self.message_id, user_id)
            .await?;
        if !is_claimed {
            return Ok(None);
        }
        Ok(Some(Box::new(DiscussionReplyMail {
            actor_name,
            diagram_name,
            discussion_link: facts.discussion_link(&self.diagram_id, &self.thread_id),
            unsubscribe_links,
        })))
    }

    /// Gives the thread back, so that the next message can mail.
    async fn take_back(&self, facts: &NotificationFacts) -> Result<(), AppError> {
        facts
            .discussions
            .give_back_reply_mail(&self.thread_id, &self.hearer_user_id, self.message_number)
            .await
    }
}
