//! The mail server's password stays secret (SV-11.2): it is saved, kept, refused, read and sent with
//! over the real router and a real database, with every log line at `trace` captured from every
//! thread. No answer, log line or stored row may hold it or the instance key, and no log line or
//! table a mail's text or its token (SV-11.6), nor a reset link's token and the password set with it
//! (AC-05.4). No assertion message prints them.

mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::email::mail_sender::Mail;
use dbtablesketch_server::features::email::mail_text::PasswordResetMail;
use dbtablesketch_server::features::email::settings::SmtpSecurity;
use dbtablesketch_server::infrastructure::instance_key::InstanceKey;
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::json;

use common::email_server::{EMAIL_PATH, EmailServer, mail_password, working_email_settings};
use common::fake_smtp_server::{FakeSmtpServer, FakeSmtpServerPlan, SmtpMoment};
use common::sharing_server::MEMBER_EMAIL;
use common::test_password;

/// Every log line written while the test runs, from any thread.
#[derive(Clone, Default)]
struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let mut captured = self.0.lock().expect("the log buffer is not poisoned");
        captured.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

async fn wait_for_mails(server: &EmailServer) {
    let started_at = Instant::now();
    while server.password_reset_requests.lookup_count() + server.mail_queue.mail_count() > 0 {
        assert!(started_at.elapsed() < Duration::from_secs(30));
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

/// Has the member confirm their address and answers the token of the mail, the server's first.
async fn confirmed_with_token(server: &EmailServer, mail_server: &FakeSmtpServer) -> String {
    let path = "/api/account/email-confirmation";
    let member = Some(server.people.member_token.as_str());
    let asked = server.send(Method::POST, path, None, member).await;
    assert_eq!(asked.status, StatusCode::ACCEPTED);
    wait_for_mails(server).await;
    let mail_text = mail_server.received().mails[0].part("text/plain");
    let token = mail_text
        .split_once("/confirm-email#")
        .and_then(|(_, rest)| rest.split_whitespace().next())
        .expect("the mail has a link")
        .to_owned();
    let body = json!({ "token": token }).to_string();
    let confirmed = server.send(Method::PUT, path, Some(&body), member).await;
    assert_eq!(confirmed.status, StatusCode::NO_CONTENT);
    token
}

// AC: AC-06.1, SV-11.2, SV-11.6
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn sv_11_2_no_answer_log_line_or_row_holds_the_password() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let mut server = EmailServer::start("secrets").await;
    let key_text = "0123456789abcdef".repeat(4);
    server.instance_key = InstanceKey::from_hex(&key_text).expect("64 characters are a key");
    let password = mail_password();
    let refused_password = test_password("rusty anchor ", 2);

    server.save_accepted(working_email_settings()).await;
    server.read().await;
    server.save_accepted(json!({ "sender_name": "Shop" })).await;
    let refused = server
        .save(json!({ "password": refused_password, "port": "wrong" }))
        .await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    let broken_json = format!(r#"{{"password":"{password}""#);
    let admin = Some(server.people.owner_token.as_str());
    let refused = server
        .send(Method::PUT, EMAIL_PATH, Some(&broken_json), admin)
        .await;
    assert_eq!(refused.status, StatusCode::BAD_REQUEST);
    let settings = server
        .send(Method::GET, "/api/instance/settings", None, admin)
        .await;
    assert_eq!(settings.status, StatusCode::OK);
    assert!(settings.json().get("email").is_none());
    assert!(server.sends_with_the_mail_password().await);

    // One mail is sent, and one is refused with a reply that repeats the password.
    let repeating_reply = format!("535 {password} is wrong");
    for (plan, status) in [
        (
            FakeSmtpServerPlan::new(SmtpSecurity::Starttls),
            StatusCode::OK,
        ),
        (
            FakeSmtpServerPlan::new(SmtpSecurity::Tls)
                .replying(SmtpMoment::SignIn, &repeating_reply),
            StatusCode::BAD_GATEWAY,
        ),
    ] {
        let mail_server = plan.start().await;
        server.mail_sender = Arc::new(mail_server.trusting_sender());
        server.save_accepted(mail_server.email_settings()).await;
        assert_eq!(server.send_test_mail().await.status, status);
        assert_eq!(mail_server.received().sign_ins.len(), 1);
    }

    // A mail with a token goes through the queue: one is sent, and one is refused with a reply that
    // repeats the token.
    let reset_token = "token-of-a-reset-".repeat(3);
    let repeating_reply = format!("550 No links to {reset_token}");
    for plan in [
        FakeSmtpServerPlan::new(SmtpSecurity::Tls),
        FakeSmtpServerPlan::new(SmtpSecurity::Tls).replying(SmtpMoment::Content, &repeating_reply),
    ] {
        let mail_server = plan.start().await;
        server.mail_sender = Arc::new(mail_server.trusting_sender());
        server.save_accepted(mail_server.email_settings()).await;
        let mail = PasswordResetMail {
            reset_link: format!("https://diagrams.example.com/reset-password#{reset_token}"),
        };
        server.enqueue(Mail::new("queued@example.com".to_owned(), &mail));
        wait_for_mails(&server).await;
        assert_eq!(mail_server.received().mails.len(), 1);
    }

    // Somebody asks for a reset link and sets a password with the token of its mail.
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Tls).start().await;
    server.mail_sender = Arc::new(mail_server.trusting_sender());
    server.save_accepted(mail_server.email_settings()).await;
    let confirmation_token = confirmed_with_token(&server, &mail_server).await;
    let path = "/api/auth/password-reset";
    let request = json!({ "email": MEMBER_EMAIL }).to_string();
    let asked = server.send(Method::POST, path, Some(&request), None).await;
    assert_eq!(asked.status, StatusCode::ACCEPTED);
    wait_for_mails(&server).await;
    let mail_text = mail_server.received().mails[1].part("text/plain");
    let mailed_token = mail_text
        .split_once("/reset-password#")
        .and_then(|(_, rest)| rest.split_whitespace().next())
        .expect("the mail has a link")
        .to_owned();
    let tables_with_link = format!("{:?}", server.people.database.contents().await);
    let reset_password = test_password("copper kettle ", 2);
    let request = json!({ "token": mailed_token, "password": reset_password }).to_string();
    let changed = server.send(Method::PUT, path, Some(&request), None).await;
    assert_eq!(changed.status, StatusCode::OK);

    let captured = captured_logs
        .0
        .lock()
        .expect("the log buffer is not poisoned")
        .clone();
    let logs = String::from_utf8_lossy(&captured).into_owned();
    assert!(logs.contains(REQUEST_LOG_TARGET), "requests are captured");
    assert!(
        logs.contains("TRACE") || logs.contains("DEBUG"),
        "the capture runs below info"
    );
    let rows = server.stored_rows().await;
    assert_eq!(rows.len(), 1);
    assert!(rows[0][1].contains("encrypted_password"));
    let bodies = server
        .bodies
        .lock()
        .expect("the bodies lock is not poisoned")
        .join("\n");
    let tables = format!("{:?}", server.people.database.contents().await);
    assert!(logs.contains("a mail was not sent"), "the queue logs");
    for (place, text) in [
        ("an answer", &bodies),
        ("a log line", &logs),
        ("a table", &tables),
        ("a table with a link", &tables_with_link),
    ] {
        for (text_name, secret) in [
            ("the mailed token", &mailed_token),
            ("the token of a confirmation", &confirmation_token),
            ("the reset password", &reset_password),
        ] {
            assert!(!text.contains(secret), "{place} holds {text_name}");
        }
    }
    for (place, text) in [("a log line", &logs), ("a table", &tables)] {
        for mail_part in [
            "Sending email works",
            "To set a new password",
            "queued@example.com",
            reset_token.as_str(),
        ] {
            assert!(!text.contains(mail_part), "{place} holds a part of a mail");
        }
    }
    for (place, text) in [
        ("an answer", &bodies),
        ("a log line", &logs),
        ("the table", &rows[0][1]),
    ] {
        for (text_name, secret) in [
            ("the password", &password),
            ("the refused password", &refused_password),
            ("the instance key", &key_text),
        ] {
            assert!(!text.contains(secret), "{place} holds {text_name}");
        }
    }
}
