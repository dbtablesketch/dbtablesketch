//! Somebody mentioned a person in a discussion (DS-09.4).

use async_trait::async_trait;

use super::kind::{Notification, NotificationKind};
use super::mail_at_its_turn::NotificationFacts;
use crate::error::AppError;
use crate::features::email::mail_text::{DiscussionMentionMail, MailKind, UnsubscribeLinks};

/// The kind.
pub static DISCUSSION_MENTION: NotificationKind = NotificationKind {
    name: "discussion_mention",
    is_on_by_default: true,
};

/// A new mention of a person.
pub struct DiscussionMention {
    /// The person mentioned.
    pub mentioned_user_id: String,
    /// The person who wrote the message.
    pub author_user_id: String,
    /// The diagram.
    pub diagram_id: String,
    /// The thread the message is in.
    pub thread_id: String,
    /// The message.
    pub message_id: String,
    /// The diagram's `discussion_count` of the write that mentioned them. One that was taken out of the
    /// message and put in again is another mention, with a mail of its own in place of this one.
    pub stored_at_count: i64,
}

#[async_trait]
impl Notification for DiscussionMention {
    fn kind(&self) -> &'static NotificationKind {
        &DISCUSSION_MENTION
    }

    fn recipient_user_id(&self) -> &str {
        &self.mentioned_user_id
    }

    fn actor_user_id(&self) -> &str {
        &self.author_user_id
    }

    /// `None` when they have read it by now, when the message mentions them no more or is deleted, and
    /// when they cannot open the diagram any more (DS-09.6).
    async fn mail_text(
        &self,
        facts: &NotificationFacts,
        actor_name: String,
        unsubscribe_links: UnsubscribeLinks,
    ) -> Result<Option<Box<dyn MailKind>>, AppError> {
        let user_id = &self.mentioned_user_id;
        let level = facts.find_level(user_id, &self.diagram_id).await?;
        let diagram_name = facts.find_diagram_name(&self.diagram_id).await?;
        let (Some(_), Some(diagram_name)) = (level, diagram_name) else {
            return Ok(None);
        };
        let is_unread = facts
            .discussions
            .has_unread_mention(&self.message_id, user_id, self.stored_at_count)
            .await?;
        if !is_unread {
            return Ok(None);
        }
        Ok(Some(Box::new(DiscussionMentionMail {
            actor_name,
            diagram_name,
            discussion_link: facts.discussion_link(&self.diagram_id, &self.thread_id),
            unsubscribe_links,
        })))
    }
}
