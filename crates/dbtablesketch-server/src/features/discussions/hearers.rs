//! Who gets a mail about a message (DS-09.4): the people it newly mentions, and for a new message the
//! others who take part in its thread. Each hears of it as one thing only, and a mention goes first,
//! also for somebody who turned those mails off.

use std::sync::Arc;
use std::time::Duration;

use tokio::task::JoinHandle;

use super::repository::DiscussionRepository;
use crate::error::AppError;
use crate::features::notifications::discussion_mention::DiscussionMention;
use crate::features::notifications::discussion_reply::DiscussionReply;
use crate::features::notifications::kind::Notification;
use crate::features::notifications::service::NotificationService;

/// How long a mail waits, for whoever reads the message meanwhile (DS-09.6).
pub const DISCUSSION_MAIL_DELAY: Duration = Duration::from_secs(2 * 60);

/// A message that was stored or changed, by its ids only.
pub struct WrittenMessage {
    /// Its author, who wrote or changed it.
    pub author_user_id: String,
    /// The diagram.
    pub diagram_id: String,
    /// The thread.
    pub thread_id: String,
    /// The message.
    pub message_id: String,
    /// Its place in the thread.
    pub message_number: i64,
    /// The diagram's `discussion_count` of this write.
    pub stored_at_count: i64,
    /// Whether it is new. A changed one is heard of only by those it newly mentions.
    pub is_new: bool,
}

/// Why somebody hears of a message.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HearingReason {
    /// It mentions them.
    Mention,
    /// They take part in the thread.
    Participation,
}

/// Finds the people who hear of a message and puts their mails into the queue.
#[derive(Clone)]
pub struct Hearers {
    pub(super) discussions: Arc<dyn DiscussionRepository>,
    pub(super) notifications: NotificationService,
}

impl Hearers {
    /// Does it in a task of its own, which goes on when nobody waits for it, so that a browser that goes
    /// away loses no mail. Call it once the message is stored: it never changes what that did.
    pub fn tell(&self, message: WrittenMessage) -> JoinHandle<()> {
        let hearers = self.clone();
        tokio::spawn(async move {
            if let Err(error) = hearers.enqueue_mails(&message).await {
                tracing::warn!(%error, "nobody is mailed about a message: who hears of it could not be read");
            }
        })
    }

    async fn enqueue_mails(&self, message: &WrittenMessage) -> Result<(), AppError> {
        if !self.notifications.is_sending().await {
            return Ok(());
        }
        let mentioned_user_ids = self
            .discussions
            .find_new_mentions(&message.message_id, message.stored_at_count)
            .await?;
        let participant_user_ids = if message.is_new {
            self.discussions
                .find_participants(&message.thread_id)
                .await?
        } else {
            Vec::new()
        };
        let hearers = hearers_of(
            &message.author_user_id,
            mentioned_user_ids,
            participant_user_ids,
        );
        for (user_id, reason) in hearers {
            self.notifications.notify_after(
                DISCUSSION_MAIL_DELAY,
                notification(message, user_id, reason),
            );
        }
        Ok(())
    }
}

/// Everybody who hears of the message, each once and never its author.
fn hearers_of(
    author_user_id: &str,
    mentioned_user_ids: Vec<String>,
    participant_user_ids: Vec<String>,
) -> Vec<(String, HearingReason)> {
    let mut hearers: Vec<_> = mentioned_user_ids
        .into_iter()
        .map(|user_id| (user_id, HearingReason::Mention))
        .collect();
    for user_id in participant_user_ids {
        if !hearers.iter().any(|(known_id, _)| *known_id == user_id) {
            hearers.push((user_id, HearingReason::Participation));
        }
    }
    hearers.retain(|(user_id, _)| user_id != author_user_id);
    hearers
}

fn notification(
    message: &WrittenMessage,
    user_id: String,
    reason: HearingReason,
) -> Box<dyn Notification> {
    let author_user_id = message.author_user_id.clone();
    let diagram_id = message.diagram_id.clone();
    let thread_id = message.thread_id.clone();
    let message_id = message.message_id.clone();
    match reason {
        HearingReason::Mention => Box::new(DiscussionMention {
            mentioned_user_id: user_id,
            author_user_id,
            diagram_id,
            thread_id,
            message_id,
            stored_at_count: message.stored_at_count,
        }),
        HearingReason::Participation => Box::new(DiscussionReply {
            hearer_user_id: user_id,
            author_user_id,
            diagram_id,
            thread_id,
            message_id,
            message_number: message.message_number,
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ids(names: &[&str]) -> Vec<String> {
        names.iter().map(|name| (*name).to_owned()).collect()
    }

    // AC: DS-09.4
    #[test]
    fn ds_09_4_each_person_hears_of_a_message_once_and_its_author_never() {
        let hearers = hearers_of(
            "author",
            ids(&["mentioned", "both"]),
            ids(&["author", "both", "participant"]),
        );
        assert_eq!(
            hearers,
            [
                ("mentioned".to_owned(), HearingReason::Mention),
                ("both".to_owned(), HearingReason::Mention),
                ("participant".to_owned(), HearingReason::Participation),
            ]
        );
        assert!(hearers_of("author", Vec::new(), ids(&["author"])).is_empty());
    }
}
