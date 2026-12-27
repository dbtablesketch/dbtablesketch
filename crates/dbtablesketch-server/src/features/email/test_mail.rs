//! The test mail (SV-11.4): the instance admin sends one to their own address with the saved
//! settings, and learns what is wrong when it does not go out.

use std::sync::Arc;

use axum::extract::FromRef;

use super::mail_sender::{Mail, MailSender};
use super::mail_text::TestMail;
use super::service::EmailSettingsService;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::state::AppState;

/// Sends the test mail, with the settings and the port it needs.
#[derive(Clone)]
pub struct TestMailService {
    email_settings: EmailSettingsService,
    mail_sender: Arc<dyn MailSender>,
}

impl FromRef<AppState> for TestMailService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            email_settings: EmailSettingsService::from_ref(state),
            mail_sender: state.mail_sender.clone(),
        }
    }
}

impl TestMailService {
    /// Sends the test mail to the instance admin and answers the address it went to.
    pub async fn send_to_admin(&self, admin: &User) -> Result<String, AppError> {
        let settings = self.email_settings.settings_for_test(admin).await?;
        let mail = Mail::new(admin.email.clone(), &TestMail);
        self.mail_sender
            .send(&settings, &mail)
            .await
            .map_err(|failure| AppError::EmailFailed {
                step: failure.step.name(),
                message: failure.message(),
                reply: failure.reply,
            })?;
        Ok(mail.recipient_address)
    }
}
