//! A full queue of waiting mails (SV-11.6) over a real database. The one test has a binary to itself: a
//! test beside it that logs without a subscriber, as one with a stopped queue does, can turn the
//! warning off for the whole process.

mod common;

use std::sync::Arc;

use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::email::mail_queue::{MAIL_QUEUE_CAPACITY, MailQueue};
use dbtablesketch_server::features::email::mail_sender::Mail;
use dbtablesketch_server::features::email::mail_text::TestMail;
use dbtablesketch_server::logging::log_subscriber;

use common::captured_logs::CapturedLogs;
use common::clock_timer::ClockTimer;
use common::email_server::{EmailServer, working_email_settings};
use common::keeping_sender::{KeepingSender, settle};

fn mail_to(recipient: &str) -> Mail {
    Mail::new(recipient.to_owned(), &TestMail)
}

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_the_queue_holds_1000_mails_and_drops_the_newest_with_a_warning() {
    assert_eq!(MAIL_QUEUE_CAPACITY, 1000);
    let sender = KeepingSender::closed();
    let mut server = EmailServer::start("full").await;
    server.save_accepted(working_email_settings()).await;
    server.mail_sender = sender.clone();
    server.mail_queue = Arc::new(MailQueue::with_timer(ClockTimer::new()));
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Info,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    for number in 1..=MAIL_QUEUE_CAPACITY {
        server.enqueue(mail_to(&format!("person-{number}@example.com")));
    }
    let warning = "too many mails are waiting";
    assert!(captured_logs.lines_with(warning).is_empty());
    server.enqueue(mail_to("one-too-many@example.com"));
    let warnings = captured_logs.lines_with(warning);
    assert_eq!(warnings.len(), 1);
    assert!(warnings[0].contains("WARN") && warnings[0].contains("test"));
    assert!(captured_logs.lines_with("example.com").is_empty());
    assert_eq!(server.mail_queue.mail_count(), MAIL_QUEUE_CAPACITY);

    sender.gate.add_permits(MAIL_QUEUE_CAPACITY * 2);
    settle(&server.mail_queue).await;
    let mails = sender.mails();
    assert_eq!(mails.len(), MAIL_QUEUE_CAPACITY);
    assert!(
        mails
            .iter()
            .all(|mail| mail.recipient != "one-too-many@example.com")
    );

    // There is room again.
    server.enqueue(mail_to("later@example.com"));
    settle(&server.mail_queue).await;
    assert_eq!(sender.mails().len(), MAIL_QUEUE_CAPACITY + 1);
}
