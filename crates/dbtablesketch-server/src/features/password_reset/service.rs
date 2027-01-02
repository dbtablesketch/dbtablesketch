//! The rules of a new password by mail (AC-05): the same answer for every address, a link that works
//! once and for an hour, and the operator's reset (`accounts::reset_password`) for the password itself.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::Duration;

use super::repository::{NewPasswordReset, PasswordResetRepository};
use super::requests::PasswordResetRequests;
use crate::error::AppError;
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::accounts::email_field_error;
use crate::features::accounts::reset_password::{PasswordResetError, PasswordResetService};
use crate::features::accounts::security_notices::SecurityNoticeService;
use crate::features::auth::clock::Clock;
use crate::features::auth::session_service::{
    random_token_text, seconds_until, session_token_hash,
};
use crate::features::email::mail_queue::MailQueueService;
use crate::features::email::mail_sender::Mail;
use crate::features::email::mail_text::{AccountChange, NoPasswordMail, PasswordResetMail};
use crate::features::email::service::EmailSettingsService;
use crate::features::single_sign_on::settings_service::SingleSignOnSettingsService;
use crate::state::AppState;

/// How long a link works (AC-05.4). The mail says it too.
pub const RESET_LINK_LIFETIME: Duration = Duration::hours(1);

/// The page a link opens (AC-05.1), signed out or in. The token stands after `#`, which a browser
/// sends to no server.
pub const RESET_PAGE_PATH: &str = "/reset-password";

/// Sends links and takes new passwords, with the ports it needs.
#[derive(Clone)]
pub struct ResetByMailService {
    password_resets: Arc<dyn PasswordResetRepository>,
    access_changes: Arc<dyn AccessChanges>,
    requests: Arc<PasswordResetRequests>,
    operator_reset: PasswordResetService,
    email_settings: EmailSettingsService,
    single_sign_on_settings: SingleSignOnSettingsService,
    mail_queue: MailQueueService,
    security_notices: SecurityNoticeService,
    clock: Arc<dyn Clock>,
    public_url: Option<String>,
}

impl FromRef<AppState> for ResetByMailService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            password_resets: state.password_resets.clone(),
            access_changes: state.access_changes.clone(),
            requests: state.password_reset_requests.clone(),
            operator_reset: PasswordResetService::from_ref(state),
            email_settings: EmailSettingsService::from_ref(state),
            single_sign_on_settings: SingleSignOnSettingsService::from_ref(state),
            mail_queue: MailQueueService::from_ref(state),
            security_notices: SecurityNoticeService::from_ref(state),
            clock: state.clock.clone(),
            public_url: state.public_url.clone(),
        }
    }
}

impl ResetByMailService {
    /// Refuses with `email_not_configured` while email is off or cannot work (AC-05.1), then counts
    /// the request for its client address or refuses it with `too_many_password_resets` (AC-05.6).
    pub async fn ensure_request_allowed(&self, client_address: IpAddr) -> Result<(), AppError> {
        if self.email_settings.working_settings().await?.is_none() {
            return Err(AppError::EmailNotConfigured);
        }
        let now = self.clock.now();
        self.requests
            .by_client_address
            .count(client_address, now)
            .map_err(|locked_until| AppError::TooManyPasswordResets {
                retry_after_seconds: seconds_until(now, locked_until),
            })
    }

    /// Takes a request for a link and returns at once: the account is looked up in the background
    /// (AC-05.2). Refused only for a text that is no address.
    pub fn request_link(&self, email: String) -> Result<(), AppError> {
        if let Some(field_error) = email_field_error(&email) {
            return Err(AppError::InvalidFields(vec![field_error]));
        }
        let service = self.clone();
        self.requests.run_after_answer(async move {
            if let Err(error) = service.send_link(&email).await {
                tracing::error!(%error, "a password reset link could not be made");
            }
        });
        Ok(())
    }

    /// Stores a new link and puts its mail into the queue, unless the address has no account that may
    /// get one or got enough mails (AC-05.3, AC-05.6). An account without a password, and one the
    /// admin lets nobody sign in to with one (TM-08.8), gets a mail that names the provider instead, and
    /// no link.
    async fn send_link(&self, email: &str) -> Result<(), AppError> {
        let Some(public_url) = &self.public_url else {
            return Ok(());
        };
        let Some(account) = self.password_resets.find_resettable_account(email).await? else {
            return Ok(());
        };
        let now = self.clock.now();
        let counted = self
            .requests
            .mails_by_address
            .count(account.email.to_lowercase(), now);
        if counted.is_err() {
            return Ok(());
        }
        let settings = self.single_sign_on_settings.current_settings().await?;
        let takes_password = settings.takes_password_of(&account.role);
        if !account.has_password || !takes_password {
            let mail = NoPasswordMail {
                provider_name: settings.provider_name().to_owned(),
                takes_password,
            };
            self.mail_queue.enqueue(Mail::new(account.email, &mail));
            return Ok(());
        }
        let token = random_token_text()?;
        self.password_resets
            .store_reset(NewPasswordReset {
                user_id: account.user_id,
                token_hash: session_token_hash(&token),
                email: account.email.clone(),
                expires_at: now + RESET_LINK_LIFETIME,
            })
            .await?;
        let mail = PasswordResetMail {
            reset_link: format!(
                "{}{RESET_PAGE_PATH}#{token}",
                public_url.trim_end_matches('/')
            ),
        };
        self.mail_queue.enqueue(Mail::new(account.email, &mail));
        Ok(())
    }

    /// Sets the password with a link's token and ends every session of the person (AC-05.4,
    /// AC-05.5). A password that breaks its rule leaves the link working. Every token that does not
    /// work, and one of an account that no password signs in to (TM-08.8), gets `reset_link_not_found`,
    /// before the slow hashing. The account gets a notice (AC-06.7).
    pub async fn set_new_password(
        &self,
        token: &str,
        new_password: String,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        PasswordResetService::check_password(&new_password).map_err(app_error)?;
        let token_hash = session_token_hash(token);
        let account = self
            .password_resets
            .find_account_of_reset(&token_hash, self.clock.now())
            .await?
            .ok_or(AppError::ResetLinkNotFound)?;
        let settings = self.single_sign_on_settings.current_settings().await?;
        if !settings.takes_password_of(&account.role) {
            return Err(AppError::ResetLinkNotFound);
        }
        let password_hash = self
            .operator_reset
            .hash_password(new_password)
            .await
            .map_err(app_error)?;
        // Decides again, since another request can have used the link meanwhile.
        let email = self
            .password_resets
            .use_reset(
                &token_hash,
                &password_hash,
                self.clock.now(),
                client_address,
            )
            .await?
            .ok_or(AppError::ResetLinkNotFound)?;
        // The link says only the address, and this is rare.
        self.access_changes.tell(AccessChange::OfEverybody);
        self.security_notices
            .notify(email, AccountChange::PasswordReset)
            .await;
        Ok(())
    }
}

fn app_error(error: PasswordResetError) -> AppError {
    match error {
        PasswordResetError::InvalidPassword(field_error) => {
            AppError::InvalidFields(vec![field_error])
        }
        PasswordResetError::UnknownEmail(_) => AppError::ResetLinkNotFound,
        PasswordResetError::Failed(error) => error,
    }
}
