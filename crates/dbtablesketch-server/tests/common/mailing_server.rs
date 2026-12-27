//! A server that sends its mails to a fake mail server, for the tests that read them.

use std::sync::Arc;
use std::time::Instant;

use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::email::settings::SmtpSecurity;
use serde_json::{Value, json};
use time::Duration;

use super::email_server::EmailServer;
use super::fake_smtp_server::{FakeSmtpServer, FakeSmtpServerPlan, ReceivedMail};
use super::sharing_server::Answer;

/// Where somebody asks for a reset link and sets the new password.
pub const PASSWORD_RESET_PATH: &str = "/api/auth/password-reset";

/// How long a test waits for the background before it fails.
const PATIENCE: std::time::Duration = std::time::Duration::from_secs(30);

pub struct MailingServer {
    pub server: EmailServer,
    pub mail_server: FakeSmtpServer,
}

impl MailingServer {
    pub async fn start(test_name: &str) -> Self {
        let plan = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected);
        Self::start_with(test_name, plan).await
    }

    pub async fn start_with(test_name: &str, plan: FakeSmtpServerPlan) -> Self {
        let mail_server = plan.start().await;
        let mut server = EmailServer::start(test_name).await;
        server.mail_sender = Arc::new(mail_server.trusting_sender());
        server.save_accepted(mail_server.email_settings()).await;
        Self {
            server,
            mail_server,
        }
    }

    /// Sends the request, then waits until every mail it caused is sent or not going to be.
    pub async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<Value>,
        session_token: Option<&str>,
    ) -> Answer {
        let body = body.map(|body| body.to_string());
        let answer = self
            .server
            .send(method, path, body.as_deref(), session_token)
            .await;
        self.settle().await;
        answer
    }

    /// Waits until no lookup and no mail is left.
    pub async fn settle(&self) {
        let started_at = Instant::now();
        while self.server.password_reset_requests.lookup_count()
            + self.server.mail_queue.mail_count()
            > 0
        {
            assert!(started_at.elapsed() < PATIENCE, "the mails never ended");
            tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        }
    }

    /// The mails that arrived, oldest first.
    pub fn mails(&self) -> Vec<ReceivedMail> {
        self.mail_server.received().mails
    }

    /// The link of the newest mail.
    pub fn last_link(&self) -> String {
        let text = self
            .mails()
            .last()
            .expect("a mail arrived")
            .part("text/plain");
        text.lines()
            .find(|line| line.contains("://"))
            .expect("the mail has a link")
            .to_owned()
    }

    /// The token of the newest mail's link.
    pub fn last_token(&self) -> String {
        let link = self.last_link();
        let (_, token) = link.split_once('#').expect("the token is after the #");
        token.to_owned()
    }

    /// Asks for a reset link and answers the token of its mail.
    pub async fn reset_token_for(&self, email: &str) -> String {
        let count_before = self.mails().len();
        let body = Some(json!({ "email": email }));
        let answer = self
            .send(Method::POST, PASSWORD_RESET_PATH, body, None)
            .await;
        assert_eq!(answer.status, StatusCode::ACCEPTED);
        assert_eq!(self.mails().len(), count_before + 1);
        self.last_token()
    }

    pub fn advance(&self, length: Duration) {
        let clock = &self.server.people.clock;
        let now = *clock.now.lock().expect("the clock lock is not poisoned");
        clock.set(now + length);
    }
}
