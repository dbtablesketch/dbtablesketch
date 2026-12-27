//! The mails that tell a person about a change of their own account's security (AC-06.7). They go to
//! unconfirmed addresses too, and nobody turns them off: they are how somebody hears of a change they
//! did not make. A notice comes after the transaction of its change and never changes what that did.

use axum::extract::FromRef;

use crate::features::email::mail_queue::MailQueueService;
use crate::features::email::mail_sender::Mail;
use crate::features::email::mail_text::{AccountChange, SecurityNoticeMail};
use crate::features::email::service::EmailSettingsService;
use crate::state::AppState;

/// Sends the notices, with what it needs.
#[derive(Clone)]
pub struct SecurityNoticeService {
    email_settings: EmailSettingsService,
    mail_queue: MailQueueService,
    public_url: Option<String>,
}

impl FromRef<AppState> for SecurityNoticeService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            email_settings: EmailSettingsService::from_ref(state),
            mail_queue: MailQueueService::from_ref(state),
            public_url: state.public_url.clone(),
        }
    }
}

impl SecurityNoticeService {
    /// Puts the notice of a change that is stored by now into the queue. Without email it does
    /// nothing; when that cannot be read the queue finds out.
    pub async fn notify(&self, email: String, change: AccountChange) {
        let Some(public_url) = &self.public_url else {
            return;
        };
        if matches!(self.email_settings.working_settings().await, Ok(None)) {
            return;
        }
        let mail = SecurityNoticeMail {
            change,
            instance_address: public_url.clone(),
        };
        self.mail_queue.enqueue(Mail::new(email, &mail));
    }
}
