//! The rules of notifications: who hears of what (AC-06.3), and how somebody turns a kind on and off
//! (AC-06.5, AC-06.6).

use std::borrow::Cow;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;
use serde_json::Value;

use super::dto::{NotificationChanges, NotificationsBody};
use super::kind::{NOTIFICATION_KINDS, Notification, NotificationKind};
use super::mail_at_its_turn::{NotificationFacts, NotificationMail, UNSUBSCRIBE_PAGE_PATH};
use super::repository::NotificationRepository;
use super::unsubscribe_token::Unsubscription;
use crate::error::{AppError, FieldError};
use crate::features::access::repository::AccessRepository;
use crate::features::discussions::repository::DiscussionRepository;
use crate::features::email::mail_queue::MailQueueService;
use crate::features::email::service::EmailSettingsService;
use crate::features::teams::repository::TeamRepository;
use crate::infrastructure::instance_key::InstanceKey;
use crate::state::AppState;

/// Sends notifications and keeps the choices about them, with the ports it needs.
#[derive(Clone)]
pub struct NotificationService {
    notifications: Arc<dyn NotificationRepository>,
    access: Arc<dyn AccessRepository>,
    teams: Arc<dyn TeamRepository>,
    discussions: Arc<dyn DiscussionRepository>,
    email_settings: EmailSettingsService,
    mail_queue: MailQueueService,
    instance_key: InstanceKey,
    public_url: Option<String>,
}

impl FromRef<AppState> for NotificationService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            notifications: state.notifications.clone(),
            access: state.access.clone(),
            teams: state.teams.clone(),
            discussions: state.discussions.clone(),
            email_settings: EmailSettingsService::from_ref(state),
            mail_queue: MailQueueService::from_ref(state),
            instance_key: state.instance_key.clone(),
            public_url: state.public_url.clone(),
        }
    }
}

impl NotificationService {
    /// Puts the notification into the queue, which makes its mail when its turn comes. Call it after
    /// the transaction of what it tells about: it never changes what that did. Nobody hears of what
    /// they did themself, and without email it does nothing; when that cannot be read the queue finds
    /// out.
    pub async fn notify(&self, notification: impl Notification + 'static) {
        if !self.is_sending().await {
            return;
        }
        if let Some(mail) = self.mail_of(Box::new(notification)) {
            self.mail_queue.enqueue_at_its_turn(Box::new(mail));
        }
    }

    /// The same for a mail that is made only after this wait, among those that have places of their own
    /// in the queue. Ask [`NotificationService::is_sending`] first, once for everybody who hears of the
    /// same thing.
    pub fn notify_after(&self, first_wait: Duration, notification: Box<dyn Notification>) {
        if let Some(mail) = self.mail_of(notification) {
            self.mail_queue
                .enqueue_after(first_wait, Box::new(Arc::clone(&mail)), mail);
        }
    }

    /// Whether a notification can become a mail now. True when that cannot be read, since the queue
    /// finds out.
    pub async fn is_sending(&self) -> bool {
        self.public_url.is_some()
            && !matches!(self.email_settings.working_settings().await, Ok(None))
    }

    /// `None` for what the person did themself, and without a public URL.
    fn mail_of(&self, notification: Box<dyn Notification>) -> Option<Arc<NotificationMail>> {
        if notification.recipient_user_id() == notification.actor_user_id() {
            return None;
        }
        let app_url = self.public_url.as_ref()?.trim_end_matches('/').to_owned();
        Some(Arc::new(NotificationMail {
            notification,
            facts: NotificationFacts {
                notifications: self.notifications.clone(),
                access: self.access.clone(),
                teams: self.teams.clone(),
                discussions: self.discussions.clone(),
                app_url,
            },
            instance_key: self.instance_key.clone(),
        }))
    }

    /// Every kind with whether the person gets it.
    pub async fn read_switches(&self, user_id: &str) -> Result<NotificationsBody, AppError> {
        let choices = self.notifications.read_choices(user_id).await?;
        Ok(NOTIFICATION_KINDS
            .iter()
            .map(|kind| (kind.name.to_owned(), Value::Bool(is_on(kind, &choices))))
            .collect())
    }

    /// Turns the named kinds on or off and answers every kind. A name that is no kind, or a value that
    /// is not `true` or `false`, refuses the whole change. Only what really changes is stored.
    pub async fn change_switches(
        &self,
        user_id: &str,
        changes: &NotificationChanges,
    ) -> Result<NotificationsBody, AppError> {
        let mut asked_choices = Vec::new();
        let mut field_errors = Vec::new();
        for (name, value) in changes {
            match (NotificationKind::named(name), value.as_bool()) {
                (Some(kind), Some(is_on)) => asked_choices.push((kind, is_on)),
                (Some(kind), None) => field_errors.push(FieldError {
                    field: Cow::Borrowed(kind.name),
                    code: "setting_boolean_required",
                    message: "Give true or false.",
                }),
                (None, _) => field_errors.push(FieldError {
                    field: Cow::Owned(name.clone()),
                    code: "unknown_notification_kind",
                    message: "There is no email of this kind.",
                }),
            }
        }
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }
        let stored_choices = self.notifications.read_choices(user_id).await?;
        let new_choices: Vec<_> = asked_choices
            .into_iter()
            .filter(|(kind, asked)| is_on(kind, &stored_choices) != *asked)
            .map(|(kind, asked)| (kind.name, asked))
            .collect();
        if !new_choices.is_empty() {
            self.notifications
                .store_choices(user_id, &new_choices)
                .await?;
        }
        self.read_switches(user_id).await
    }

    /// Turns the token's kind off for its account and answers the kind. Every token that does not work
    /// gets `unsubscribe_link_not_found`, and so does that of a deleted account.
    pub async fn unsubscribe(&self, token: &str) -> Result<&'static NotificationKind, AppError> {
        let unsubscription = self.read_token(token)?;
        let kind = unsubscription.kind;
        let is_stored = self
            .notifications
            .store_choices(&unsubscription.user_id, &[(kind.name, false)])
            .await?;
        if is_stored {
            Ok(kind)
        } else {
            Err(AppError::UnsubscribeLinkNotFound)
        }
    }

    /// The path of the page for a token that this server signed.
    pub fn unsubscribe_page_location(&self, token: &str) -> Result<String, AppError> {
        self.read_token(token)?;
        Ok(format!("{UNSUBSCRIBE_PAGE_PATH}#{token}"))
    }

    fn read_token(&self, token: &str) -> Result<Unsubscription, AppError> {
        Unsubscription::from_token(token, &self.instance_key)
            .ok_or(AppError::UnsubscribeLinkNotFound)
    }
}

/// Whether the kind is on for somebody with these choices.
fn is_on(kind: &NotificationKind, choices: &[(String, bool)]) -> bool {
    choices
        .iter()
        .find(|(name, _)| name == kind.name)
        .map_or(kind.is_on_by_default, |(_, is_on)| *is_on)
}
