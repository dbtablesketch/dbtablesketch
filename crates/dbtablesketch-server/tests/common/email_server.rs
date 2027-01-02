//! A server for the email tests: the instance admin, a member, an instance key, the email settings
//! of the environment, a public URL and a mail sender, each of which a test can change between two requests.

use std::sync::{Arc, Mutex};

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::email::mail_queue::{MailQueue, MailQueueService};
use dbtablesketch_server::features::email::mail_sender::{Mail, MailSender};
use dbtablesketch_server::features::email::service::EmailSettingsService;
use dbtablesketch_server::features::email::settings::{EmailSettings, GivenEmailSettings};
use dbtablesketch_server::features::email_confirmation::mail_limit::ConfirmationMailLimit;
use dbtablesketch_server::features::invitations::mail_limits::InvitationMailLimits;
use dbtablesketch_server::features::password_reset::requests::PasswordResetRequests;
use dbtablesketch_server::features::single_sign_on::provider::OpenIdProvider;
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use dbtablesketch_server::infrastructure::smtp_sender::SmtpSender;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};

use super::fake_openid_provider::ReadableOpenIdProvider;
use super::sharing_server::{Answer, SharingServer, send_to};
use super::word_reading_provider::WordReadingProvider;
use super::{fixture_assets, test_password};

/// The email settings' path.
pub const EMAIL_PATH: &str = "/api/instance/email";

/// Where the admin asks for a test mail.
pub const TEST_MAIL_PATH: &str = "/api/instance/email/test";

/// The password the tests give the mail server.
pub fn mail_password() -> String {
    test_password("tin whistle ", 3).trim_end().to_owned()
}

/// Settings that work, with [`mail_password`].
pub fn working_email_settings() -> Value {
    json!({
        "enabled": true,
        "host": "smtp.example.com",
        "port": 587,
        "security": "starttls",
        "username": "diagrams",
        "password": mail_password(),
        "sender_address": "diagrams@example.com",
        "sender_name": "Diagrams",
    })
}

pub struct EmailServer {
    /// The database and the two people.
    pub people: SharingServer,
    pub instance_key: InstanceKey,
    pub given: GivenEmailSettings,
    pub public_url: Option<String>,
    pub mail_sender: Arc<dyn MailSender>,
    pub openid_provider: Arc<dyn OpenIdProvider>,
    pub mail_queue: Arc<MailQueue>,
    pub password_reset_requests: Arc<PasswordResetRequests>,
    pub invitation_mail_limits: Arc<InvitationMailLimits>,
    pub confirmation_mail_limit: Arc<ConfirmationMailLimit>,
    /// Every answer's body, for the tests that look for a secret in them.
    pub bodies: Mutex<Vec<String>>,
}

impl EmailServer {
    pub async fn start(test_name: &str) -> Self {
        Self {
            people: SharingServer::start(&format!("email-{test_name}")).await,
            instance_key: InstanceKey::generate().expect("the system gives random bytes"),
            given: GivenEmailSettings::default(),
            public_url: Some("https://diagrams.example.com".to_owned()),
            mail_sender: Arc::new(SmtpSender::default()),
            openid_provider: Arc::new(ReadableOpenIdProvider),
            mail_queue: Arc::new(MailQueue::default()),
            password_reset_requests: Arc::new(PasswordResetRequests::default()),
            invitation_mail_limits: Arc::new(InvitationMailLimits::default()),
            confirmation_mail_limit: Arc::new(ConfirmationMailLimit::default()),
            bodies: Mutex::new(Vec::new()),
        }
    }

    /// A new state over the database, as a start of the server builds.
    pub fn state(&self) -> AppState {
        let state = AppState {
            assets: fixture_assets(),
            clock: self.people.clock.clone(),
            password_hasher: self.people.password_hasher.clone(),
            mail_sender: Arc::clone(&self.mail_sender),
            assistant_provider: Arc::new(WordReadingProvider),
            openid_provider: Arc::clone(&self.openid_provider),
            mail_queue: Arc::clone(&self.mail_queue),
            password_reset_requests: Arc::clone(&self.password_reset_requests),
            invitation_mail_limits: Arc::clone(&self.invitation_mail_limits),
            confirmation_mail_limit: Arc::clone(&self.confirmation_mail_limit),
            sign_in_limiter: Arc::clone(&self.people.sign_in_limiter),
            failed_sign_in_events: Arc::clone(&self.people.failed_sign_in_events),
            api_token_uses: Arc::clone(&self.people.api_token_uses),
            access_changes: self.people.access_changes.clone(),
            ..self.people.database.state()
        };
        state
            .with_instance_key(self.instance_key.clone())
            .with_given_email_settings(self.given.clone())
            .with_public_url(self.public_url.clone())
    }

    pub async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<&str>,
        session_token: Option<&str>,
    ) -> Answer {
        let answer = send_to(self.state(), method, path, body, session_token).await;
        self.bodies
            .lock()
            .expect("the bodies lock is not poisoned")
            .push(String::from_utf8_lossy(&answer.body).into_owned());
        answer
    }

    /// The admin's `PUT` of the email settings.
    pub async fn save(&self, changes: Value) -> Answer {
        let body = changes.to_string();
        let token = Some(self.people.owner_token.as_str());
        self.send(Method::PUT, EMAIL_PATH, Some(&body), token).await
    }

    /// The admin's `PUT`, checked to answer 200.
    pub async fn save_accepted(&self, changes: Value) -> Value {
        let answer = self.save(changes).await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }

    /// The admin's request for a test mail.
    pub async fn send_test_mail(&self) -> Answer {
        let token = Some(self.people.owner_token.as_str());
        self.send(Method::POST, TEST_MAIL_PATH, None, token).await
    }

    /// Puts a mail into the queue, as a request does.
    pub fn enqueue(&self, mail: Mail) {
        MailQueueService::from_ref(&self.state()).enqueue(mail);
    }

    /// The email settings as the admin reads them.
    pub async fn read(&self) -> Value {
        let token = Some(self.people.owner_token.as_str());
        let answer = self.send(Method::GET, EMAIL_PATH, None, token).await;
        assert_eq!(answer.status, StatusCode::OK);
        answer.json()
    }

    /// The settings a mail would be sent with.
    pub async fn working_settings(&self) -> Option<EmailSettings> {
        EmailSettingsService::from_ref(&self.state())
            .working_settings()
            .await
            .expect("the settings are read")
    }

    /// Whether a mail would be sent with [`mail_password`]. Never prints another password.
    pub async fn sends_with_the_mail_password(&self) -> bool {
        self.working_settings()
            .await
            .and_then(|settings| settings.password)
            .is_some_and(|password| password.value() == mail_password())
    }

    /// The stored rows of the instance settings, as key and value.
    pub async fn stored_rows(&self) -> Vec<Vec<String>> {
        self.people
            .database
            .text_rows("SELECT key, value FROM instance_settings ORDER BY key", &[])
            .await
    }
}
