//! The rules of confirming an address (AC-06.1): a link that works once and for a day, only for the
//! address it went to and only in a session of the same account.

use std::sync::Arc;

use axum::extract::FromRef;
use time::Duration;

use super::mail_limit::ConfirmationMailLimit;
use super::repository::{EmailConfirmationRepository, NewEmailConfirmation};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::auth::clock::Clock;
use crate::features::auth::session_service::{
    random_token_text, seconds_until, session_token_hash,
};
use crate::features::email::mail_queue::MailQueueService;
use crate::features::email::mail_sender::Mail;
use crate::features::email::mail_text::EmailConfirmationMail;
use crate::features::email::service::EmailSettingsService;
use crate::state::AppState;

/// How long a link works (AC-06.1). The mail says it too.
pub const CONFIRMATION_LINK_LIFETIME: Duration = Duration::hours(24);

/// The page a link opens. The token stands after `#`, which a browser sends to no server.
pub const CONFIRMATION_PAGE_PATH: &str = "/confirm-email";

/// Sends links and confirms addresses, with the ports it needs.
#[derive(Clone)]
pub struct EmailConfirmationService {
    email_confirmations: Arc<dyn EmailConfirmationRepository>,
    mail_limit: Arc<ConfirmationMailLimit>,
    email_settings: EmailSettingsService,
    mail_queue: MailQueueService,
    clock: Arc<dyn Clock>,
    public_url: Option<String>,
}

impl FromRef<AppState> for EmailConfirmationService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            email_confirmations: state.email_confirmations.clone(),
            mail_limit: state.confirmation_mail_limit.clone(),
            email_settings: EmailSettingsService::from_ref(state),
            mail_queue: MailQueueService::from_ref(state),
            clock: state.clock.clone(),
            public_url: state.public_url.clone(),
        }
    }
}

impl EmailConfirmationService {
    /// Stores a new link in place of the person's earlier one and puts its mail into the queue.
    /// Refused while email is off (`email_not_configured`), when the address is confirmed already
    /// (`email_already_confirmed`) and beyond the limit (`too_many_email_confirmations`), in this
    /// order; only a mail that goes out counts for the limit.
    pub async fn send_link(&self, user: User) -> Result<(), AppError> {
        let is_email_on = self.email_settings.working_settings().await?.is_some();
        let Some(public_url) = self.public_url.as_deref().filter(|_| is_email_on) else {
            return Err(AppError::EmailNotConfigured);
        };
        if self
            .email_confirmations
            .is_email_confirmed(&user.id)
            .await?
        {
            return Err(AppError::EmailAlreadyConfirmed);
        }
        let now = self.clock.now();
        self.mail_limit
            .count(&user.id, now)
            .map_err(|locked_until| AppError::TooManyEmailConfirmations {
                retry_after_seconds: seconds_until(now, locked_until),
            })?;
        let token = random_token_text()?;
        self.email_confirmations
            .store_confirmation(NewEmailConfirmation {
                user_id: user.id,
                token_hash: session_token_hash(&token),
                email: user.email.clone(),
                expires_at: now + CONFIRMATION_LINK_LIFETIME,
            })
            .await?;
        let mail = EmailConfirmationMail {
            confirmation_link: format!(
                "{}{CONFIRMATION_PAGE_PATH}#{token}",
                public_url.trim_end_matches('/')
            ),
        };
        self.mail_queue.enqueue(Mail::new(user.email, &mail));
        Ok(())
    }

    /// Confirms the address of the signed-in person with a link's token. Every token that does not
    /// work for them gets `confirmation_not_found`.
    pub async fn confirm(&self, user_id: &str, token: &str) -> Result<(), AppError> {
        let is_confirmed = self
            .email_confirmations
            .use_confirmation(user_id, &session_token_hash(token), self.clock.now())
            .await?;
        if is_confirmed {
            Ok(())
        } else {
            Err(AppError::ConfirmationNotFound)
        }
    }
}
