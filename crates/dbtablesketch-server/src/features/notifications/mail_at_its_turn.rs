//! How a notification becomes a mail: at its turn to be sent, and again before each later try, from what
//! is stored by then (AC-06.3, AC-06.4).

use std::sync::Arc;

use async_trait::async_trait;

use super::kind::Notification;
use super::repository::NotificationRepository;
use super::unsubscribe_token::Unsubscription;
use crate::error::AppError;
use crate::features::access::level::AccessLevel;
use crate::features::access::repository::AccessRepository;
use crate::features::auth::guards::percent_encoded;
use crate::features::discussions::repository::DiscussionRepository;
use crate::features::email::mail_queue::{MailMaker, MailOutcome, MailOutcomeReceiver};
use crate::features::email::mail_sender::Mail;
use crate::features::email::mail_text::UnsubscribeLinks;
use crate::features::teams::repository::{Team, TeamRepository};
use crate::infrastructure::instance_key::InstanceKey;

/// The page an unsubscribe link opens. The token stands after `#`, which a browser sends to no server.
pub const UNSUBSCRIBE_PAGE_PATH: &str = "/unsubscribe";

/// What the address mail services send their one-click request to starts with, before the token
/// (RFC 8058). The log hides what follows it.
pub const ONE_CLICK_PATH_PREFIX: &str = "/api/unsubscribe/";

/// What a notification reads to say what is true now.
#[derive(Clone)]
pub struct NotificationFacts {
    pub(super) notifications: Arc<dyn NotificationRepository>,
    pub(super) access: Arc<dyn AccessRepository>,
    pub(super) teams: Arc<dyn TeamRepository>,
    pub(super) discussions: Arc<dyn DiscussionRepository>,
    /// The server's public URL without a trailing `/`.
    pub(super) app_url: String,
}

impl NotificationFacts {
    /// The person's level on the diagram, from any source.
    pub async fn find_level(
        &self,
        user_id: &str,
        diagram_id: &str,
    ) -> Result<Option<AccessLevel>, AppError> {
        self.access.find_level(user_id, diagram_id).await
    }

    /// The diagram's name.
    pub async fn find_diagram_name(&self, diagram_id: &str) -> Result<Option<String>, AppError> {
        self.notifications.find_diagram_name(diagram_id).await
    }

    /// The team as this member sees it, `None` for anybody else.
    pub async fn find_team(&self, user_id: &str, team_id: &str) -> Result<Option<Team>, AppError> {
        self.teams.find(user_id, team_id).await
    }

    /// Where the diagram opens.
    pub fn diagram_link(&self, diagram_id: &str) -> String {
        format!("{}/d/{}", self.app_url, percent_encoded(diagram_id))
    }

    /// Where the diagram opens with this discussion (DS-02.5).
    pub fn discussion_link(&self, diagram_id: &str, thread_id: &str) -> String {
        format!("{}?discussion={thread_id}", self.diagram_link(diagram_id))
    }

    /// Where the team's page opens.
    pub fn team_link(&self, team_id: &str) -> String {
        format!("{}/settings/teams/{team_id}", self.app_url)
    }

    /// The links that turn a kind off. A mail service only takes one over HTTPS.
    fn unsubscribe_links(&self, token: &str) -> UnsubscribeLinks {
        UnsubscribeLinks {
            page_link: format!("{}{UNSUBSCRIBE_PAGE_PATH}#{token}", self.app_url),
            one_click_address: self
                .app_url
                .to_ascii_lowercase()
                .starts_with("https://")
                .then(|| format!("{}{ONE_CLICK_PATH_PREFIX}{token}", self.app_url)),
        }
    }
}

/// A notification that waits in the queue. It holds no queue, which would keep itself alive.
pub(super) struct NotificationMail {
    pub(super) notification: Box<dyn Notification>,
    pub(super) facts: NotificationFacts,
    pub(super) instance_key: InstanceKey,
}

#[async_trait]
impl MailMaker for Arc<NotificationMail> {
    fn kind_name(&self) -> &'static str {
        self.notification.kind().name
    }

    /// `None` for somebody with an unconfirmed address, a suspended account or the kind turned off,
    /// when the person who did it has no account any more, and when there is nothing left to say.
    async fn make(&self) -> Result<Option<Mail>, AppError> {
        let kind = self.notification.kind();
        let notifications = &self.facts.notifications;
        let recipient_user_id = self.notification.recipient_user_id();
        let recipient = notifications
            .find_recipient(recipient_user_id, kind.name)
            .await?
            .filter(|recipient| recipient.choice.unwrap_or(kind.is_on_by_default));
        let Some(recipient) = recipient else {
            return Ok(None);
        };
        let actor_name = notifications
            .find_user_name(self.notification.actor_user_id())
            .await?;
        let Some(actor_name) = actor_name else {
            return Ok(None);
        };
        let token = Unsubscription {
            user_id: recipient_user_id.to_owned(),
            kind,
        }
        .token(&self.instance_key);
        let mail_text = self
            .notification
            .mail_text(
                &self.facts,
                actor_name,
                self.facts.unsubscribe_links(&token),
            )
            .await?;
        Ok(mail_text.map(|mail_text| Mail::new(recipient.email, mail_text.as_ref())))
    }
}

#[async_trait]
impl MailOutcomeReceiver for NotificationMail {
    async fn receive(&self, outcome: MailOutcome) {
        if outcome == MailOutcome::Sent {
            return;
        }
        if let Err(error) = self.notification.take_back(&self.facts).await {
            let kind = self.notification.kind().name;
            tracing::warn!(kind, %error, "what a mail that was not sent had stored is still there");
        }
    }
}
