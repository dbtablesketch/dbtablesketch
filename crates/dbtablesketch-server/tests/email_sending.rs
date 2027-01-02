//! Sending a mail (SV-11.4, SV-11.5, SV-11.8): the test mail over the real router, a real database and
//! a real SMTP connection to the fake mail server of `common/fake_smtp_server.rs`. No assertion
//! message prints a password.

mod common;

use std::net::Ipv4Addr;
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::SecretSetting;
use dbtablesketch_server::features::email::mail_sender::{Mail, MailSender, SendProblem, SendStep};
use dbtablesketch_server::features::email::mail_text::TestMail;
use dbtablesketch_server::features::email::settings::{
    EmailSettings, GivenEmailSettings, SmtpSecurity, SmtpServer,
};
use dbtablesketch_server::infrastructure::smtp_sender::{SEND_TIME_LIMIT, SmtpSender};
use serde_json::{Value, json};
use tokio::net::TcpSocket;

use common::email_server::{EmailServer, TEST_MAIL_PATH, mail_password};
use common::fake_smtp_server::{FakeSmtpServer, FakeSmtpServerPlan, MAIL_USERNAME, SmtpMoment};
use common::sharing_server::{Answer, MEMBER_EMAIL, OWNER_EMAIL};

const ENCRYPTED: [SmtpSecurity; 2] = [SmtpSecurity::Starttls, SmtpSecurity::Tls];

/// A server that is set up to send through the fake one and trusts its authority.
async fn server_sending_to(test_name: &str, mail_server: &FakeSmtpServer) -> EmailServer {
    let mut server = EmailServer::start(test_name).await;
    server.mail_sender = Arc::new(mail_server.trusting_sender());
    server.save_accepted(mail_server.email_settings()).await;
    server
}

/// Checks a 502 `email_failed` and its step, and gives its reply.
fn failed_reply(answer: &Answer, step: &str, case: &str) -> Value {
    assert_eq!(answer.status, StatusCode::BAD_GATEWAY, "{case}");
    assert_eq!(answer.error_code(), "email_failed", "{case}");
    let error = &answer.json()["error"];
    assert_eq!(error["step"], step, "{case}");
    error["reply"].clone()
}

/// Checks that the fake server got neither the username nor a mail.
fn assert_nothing_sent(mail_server: &FakeSmtpServer, case: &str) {
    let received = mail_server.received();
    assert!(received.sign_ins.is_empty(), "{case}: a sign-in");
    assert!(received.mails.is_empty(), "{case}: a mail");
    for command in &received.commands {
        assert!(
            ["EHLO", "STARTTLS", "QUIT"].contains(&command.as_str()),
            "{case}: the command {command}"
        );
    }
}

// AC: SV-11.4, SV-11.8
#[tokio::test]
async fn sv_11_4_the_test_mail_goes_to_the_admin_over_every_kind_of_connection() {
    for security in SmtpSecurity::ALL {
        let case = security.name();
        let mail_server = FakeSmtpServerPlan::new(security).start().await;
        let server = server_sending_to(&format!("sent-{case}"), &mail_server).await;

        let answer = server.send_test_mail().await;
        assert_eq!(answer.status, StatusCode::OK, "{case}");
        assert_eq!(answer.json(), json!({ "recipient": OWNER_EMAIL }), "{case}");

        let received = mail_server.received();
        let is_encrypted = security != SmtpSecurity::Unprotected;
        assert_eq!(received.mails.len(), 1, "{case}");
        let mail = &received.mails[0];
        assert_eq!(mail.recipients, [OWNER_EMAIL], "{case}");
        assert_eq!(mail.sender, "diagrams@example.com", "{case}");
        assert_eq!(mail.is_encrypted, is_encrypted, "{case}");
        for part in [
            "From: Diagrams <diagrams@example.com>\n",
            "Subject: Test email from DBTableSketch\n",
            "Content-Type: text/plain",
            "Content-Type: text/html",
        ] {
            assert!(mail.content.contains(part), "{case}: {part}");
        }
        let expected_sign_ins = if is_encrypted {
            vec![(MAIL_USERNAME.to_owned(), mail_password())]
        } else {
            Vec::new()
        };
        assert!(received.sign_ins == expected_sign_ins, "{case}: sign-ins");
    }
}

// AC: SV-11.4
#[tokio::test]
async fn sv_11_4_the_test_takes_no_other_address_and_nobody_but_the_admin() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Tls).start().await;
    let server = server_sending_to("other-address", &mail_server).await;
    let body = json!({
        "recipient": MEMBER_EMAIL,
        "email": MEMBER_EMAIL,
        "to": MEMBER_EMAIL,
        "host": "smtp.example.com",
    })
    .to_string();

    let member = Some(server.people.member_token.as_str());
    for (session_token, status, code) in [
        (member, StatusCode::FORBIDDEN, "forbidden"),
        (None, StatusCode::UNAUTHORIZED, "unauthenticated"),
    ] {
        let refused = server
            .send(Method::POST, TEST_MAIL_PATH, Some(&body), session_token)
            .await;
        assert_eq!(refused.status, status);
        assert_eq!(refused.error_code(), code);
    }
    assert_eq!(mail_server.received().connection_count, 0);

    let admin = Some(server.people.owner_token.as_str());
    let answer = server
        .send(Method::POST, TEST_MAIL_PATH, Some(&body), admin)
        .await;
    assert_eq!(answer.status, StatusCode::OK);
    let received = mail_server.received();
    assert_eq!(received.mails.len(), 1);
    assert_eq!(received.mails[0].recipients, [OWNER_EMAIL]);
}

// AC: SV-11.4
#[tokio::test]
async fn sv_11_4_a_refusal_names_its_step_and_the_mail_servers_reply() {
    for (moment, reply, step) in [
        (SmtpMoment::Greeting, "554 No service here", "connect"),
        (SmtpMoment::Starttls, "454 TLS is not ready", "tls"),
        (SmtpMoment::SignIn, "535 5.7.8 Wrong password", "sign_in"),
        (SmtpMoment::Sender, "550 5.7.1 Not your address", "send"),
        (SmtpMoment::Recipient, "550 5.1.1 No such user", "send"),
        (SmtpMoment::Data, "451 Try later", "send"),
        (SmtpMoment::Content, "552 Too large", "send"),
    ] {
        let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Starttls)
            .replying(moment, reply)
            .start()
            .await;
        let server = server_sending_to(&format!("refused-{moment:?}"), &mail_server).await;
        let answer = server.send_test_mail().await;
        assert_eq!(failed_reply(&answer, step, reply), reply);
    }
}

// AC: SV-11.4
#[tokio::test]
async fn sv_11_4_a_failure_without_a_reply_names_its_step() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Tls)
        .without_sign_in()
        .start()
        .await;
    let server = server_sending_to("no-reply", &mail_server).await;
    let answer = server.send_test_mail().await;
    let case = "no way to sign in";
    assert_eq!(failed_reply(&answer, "sign_in", case), Value::Null);
    assert!(mail_server.received().mails.is_empty(), "{case}");

    // A server that speaks plain SMTP where TLS is expected.
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected)
        .start()
        .await;
    let mut settings = mail_server.email_settings();
    settings["security"] = json!("tls");
    settings["username"] = json!(MAIL_USERNAME);
    settings["password"] = json!(mail_password());
    server.save_accepted(settings).await;
    let answer = server.send_test_mail().await;
    let case = "TLS to a plain server";
    assert_eq!(failed_reply(&answer, "tls", case), Value::Null);
    assert!(mail_server.received().sign_ins.is_empty(), "{case}");

    // A port nothing listens on. The socket keeps it, or another test could get it and answer.
    let silent_socket = TcpSocket::new_v4().expect("a socket");
    silent_socket
        .bind((Ipv4Addr::LOCALHOST, 0).into())
        .expect("a free port");
    let closed_port = silent_socket.local_addr().expect("its address").port();
    server
        .save_accepted(json!({ "port": closed_port, "password": mail_password() }))
        .await;
    let answer = server.send_test_mail().await;
    assert_eq!(
        failed_reply(&answer, "connect", "a closed port"),
        Value::Null
    );
}

// AC: SV-11.4
#[tokio::test]
async fn sv_11_4_a_reply_that_repeats_the_password_is_not_shown() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Tls)
        .replying(
            SmtpMoment::SignIn,
            &format!("535 The password {} is wrong", mail_password()),
        )
        .start()
        .await;
    let server = server_sending_to("repeated-password", &mail_server).await;
    let answer = server.send_test_mail().await;
    let is_hidden = !String::from_utf8_lossy(&answer.body).contains(&mail_password());
    assert!(is_hidden, "the answer holds the password");
    assert_eq!(failed_reply(&answer, "sign_in", "a wrong password"), "535");
}

// AC: SV-11.4
#[tokio::test]
async fn sv_11_4_the_test_gives_up_after_10_seconds_at_every_step() {
    assert_eq!(SEND_TIME_LIMIT, Duration::from_secs(10));
    assert_eq!(SmtpSender::default().time_limit(), SEND_TIME_LIMIT);

    tokio::join!(
        assert_gives_up_at(SmtpMoment::Greeting, "connect"),
        assert_gives_up_at(SmtpMoment::Starttls, "tls"),
        assert_gives_up_at(SmtpMoment::SignIn, "sign_in"),
        assert_gives_up_at(SmtpMoment::Content, "send"),
    );
}

/// Checks that a mail server that goes silent at the moment ends the test mail at this step.
async fn assert_gives_up_at(moment: SmtpMoment, step: &str) {
    // Shorter than the real limit, with room for Windows: it tries `localhost` as `::1` first, where
    // the fake server does not listen, and takes about 2 seconds to see that.
    let short_limit = Duration::from_secs(4);
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Starttls)
        .silent_at(moment)
        .start()
        .await;
    let mut server = server_sending_to(&format!("silent-{moment:?}"), &mail_server).await;
    let sender = mail_server.trusting_sender().with_time_limit(short_limit);
    server.mail_sender = Arc::new(sender);
    let started_at = Instant::now();
    let answer = server.send_test_mail().await;
    let case = format!("{moment:?}");
    assert_eq!(failed_reply(&answer, step, &case), Value::Null);
    assert!(started_at.elapsed() < SEND_TIME_LIMIT, "{case}");
}

// AC: SV-11.4
#[tokio::test]
async fn sv_11_4_a_mail_the_server_took_is_sent_even_when_its_goodbye_is_missing() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Tls)
        .silent_at(SmtpMoment::Goodbye)
        .start()
        .await;
    let server = server_sending_to("no-goodbye", &mail_server).await;
    assert_eq!(server.send_test_mail().await.status, StatusCode::OK);
    assert_eq!(mail_server.received().mails.len(), 1);
}

// AC: SV-11.4
#[tokio::test]
async fn sv_11_4_the_test_uses_the_saved_settings_only_while_email_is_on() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Tls).start().await;
    let mut server = server_sending_to("off", &mail_server).await;

    server.public_url = None;
    let refused = server.send_test_mail().await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(refused.error_code(), "public_url_required");

    server.save_accepted(json!({ "enabled": false })).await;
    let refused = server.send_test_mail().await;
    assert_eq!(refused.status, StatusCode::CONFLICT);
    assert_eq!(refused.error_code(), "email_off");
    assert_eq!(mail_server.received().connection_count, 0);
}

// AC: SV-11.5, SV-11.8
#[tokio::test]
async fn sv_11_5_with_a_wrong_certificate_neither_the_username_nor_a_mail_is_sent() {
    for security in ENCRYPTED {
        let case = format!("{} for another host", security.name());
        let mail_server = FakeSmtpServerPlan::new(security)
            .with_certificate_for("mail.example.com")
            .start()
            .await;
        let server =
            server_sending_to(&format!("other-host-{}", security.name()), &mail_server).await;
        let answer = server.send_test_mail().await;
        assert_eq!(failed_reply(&answer, "tls", &case), Value::Null);
        let message = answer.json()["error"]["message"].to_string();
        assert!(message.contains("another host name"), "{case}: {message}");
        assert_nothing_sent(&mail_server, &case);

        // The sender the binary runs with, which trusts the operating system's authorities.
        let case = format!("{} from an unknown authority", security.name());
        let mail_server = FakeSmtpServerPlan::new(security).start().await;
        let mut server =
            server_sending_to(&format!("authority-{}", security.name()), &mail_server).await;
        server.mail_sender = Arc::new(SmtpSender::default());
        let answer = server.send_test_mail().await;
        assert_eq!(failed_reply(&answer, "tls", &case), Value::Null);
        assert_eq!(mail_server.received().connection_count, 1, "{case}");
        assert_nothing_sent(&mail_server, &case);
    }
}

// AC: SV-11.5
#[tokio::test]
async fn sv_11_5_without_starttls_neither_the_username_nor_a_mail_is_sent() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Starttls)
        .without_starttls()
        .start()
        .await;
    let server = server_sending_to("no-starttls", &mail_server).await;
    let answer = server.send_test_mail().await;
    let case = "no STARTTLS";
    assert_eq!(failed_reply(&answer, "tls", case), Value::Null);
    assert_eq!(mail_server.received().connection_count, 1);
    assert_nothing_sent(&mail_server, case);
}

// AC: SV-11.5
#[tokio::test]
async fn sv_11_5_a_username_without_protection_is_refused_before_connecting() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected)
        .start()
        .await;
    let mut server = server_sending_to("insecure", &mail_server).await;

    let refused = server
        .save(json!({ "username": MAIL_USERNAME, "password": mail_password() }))
        .await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(refused.error_code(), "insecure_sign_in");

    // The environment is not checked by a `PUT`, so the test mail is refused.
    server.given = GivenEmailSettings {
        host: Some("localhost".to_owned()),
        port: Some(mail_server.port),
        security: Some(SmtpSecurity::Unprotected),
        username: Some(MAIL_USERNAME.to_owned()),
        password: Some(SecretSetting::new(mail_password())),
        ..GivenEmailSettings::default()
    };
    let refused = server.send_test_mail().await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(refused.error_code(), "insecure_sign_in");

    // The sender itself refuses such settings too.
    let settings = EmailSettings {
        enabled: true,
        server: SmtpServer {
            host: "localhost".to_owned(),
            port: mail_server.port,
            security: SmtpSecurity::Unprotected,
        },
        username: MAIL_USERNAME.to_owned(),
        password: Some(SecretSetting::new(mail_password())),
        sender_address: "diagrams@example.com".to_owned(),
        sender_name: String::new(),
    };
    let mail = Mail::new(OWNER_EMAIL.to_owned(), &TestMail);
    let failure = mail_server
        .trusting_sender()
        .send(&settings, &mail)
        .await
        .expect_err("the sender refuses");
    assert_eq!(failure.step, SendStep::SignIn);
    assert_eq!(failure.problem, SendProblem::InsecureSignIn);
    assert_eq!(mail_server.received().connection_count, 0);
}
