//! The queue of waiting mails (SV-11.6) over a real database: a clock the test moves for the next
//! tries, a sender that fails as told, and the fake mail server for one that never answers.

mod common;

use std::collections::VecDeque;
use std::io::{self, Write};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use async_trait::async_trait;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::features::auth::clock::{Clock, Timer};
use dbtablesketch_server::features::email::mail_queue::{
    MAIL_QUEUE_CAPACITY, MailQueue, RETRY_DELAYS,
};
use dbtablesketch_server::features::email::mail_sender::{
    Mail, MailSender, SendFailure, SendProblem, SendStep,
};
use dbtablesketch_server::features::email::mail_text::TestMail;
use dbtablesketch_server::features::email::settings::{EmailSettings, SmtpSecurity};
use dbtablesketch_server::logging::log_subscriber;
use serde_json::json;
use tokio::sync::{Semaphore, watch};

use common::FixedClock;
use common::email_server::{EmailServer, mail_password, working_email_settings};
use common::fake_smtp_server::{FakeSmtpServerPlan, SmtpMoment};

const MINUTE: Duration = Duration::from_secs(60);

/// How long a test waits for the background before it fails.
const PATIENCE: Duration = Duration::from_secs(30);

/// Long enough for a task that is wrongly ready to send its mail.
const A_MOMENT: Duration = Duration::from_millis(100);

/// A timer on a clock the test moves. It keeps the length of each wait.
struct ClockTimer {
    clock: FixedClock,
    clock_moved: watch::Sender<()>,
    waits: Mutex<Vec<Duration>>,
}

impl ClockTimer {
    fn new() -> Arc<Self> {
        Arc::new(Self {
            clock: FixedClock::default(),
            clock_moved: watch::Sender::new(()),
            waits: Mutex::new(Vec::new()),
        })
    }

    fn advance(&self, length: Duration) {
        self.clock.set(self.clock.now() + length);
        self.clock_moved.send_replace(());
    }

    fn waits(&self) -> Vec<Duration> {
        self.waits
            .lock()
            .expect("the waits are not poisoned")
            .clone()
    }
}

#[async_trait]
impl Timer for ClockTimer {
    async fn wait(&self, length: Duration) {
        let mut clock_moved = self.clock_moved.subscribe();
        let end = self.clock.now() + length;
        self.waits
            .lock()
            .expect("the waits are not poisoned")
            .push(length);
        while self.clock.now() < end {
            clock_moved
                .changed()
                .await
                .expect("the timer outlives its waits");
        }
    }
}

/// A try to send a mail: to whom, and through which mail server.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Try {
    recipient: String,
    host: String,
}

/// A sender that fails as told, one failure for each try, and then takes every mail.
struct ScriptedSender {
    failures: Mutex<VecDeque<SendFailure>>,
    tries: Mutex<Vec<Try>>,
    /// A try waits here first, for the tests that keep the mails in the queue.
    gate: Semaphore,
}

impl ScriptedSender {
    fn failing_with(failures: Vec<SendFailure>) -> Arc<Self> {
        Arc::new(Self {
            failures: Mutex::new(failures.into()),
            tries: Mutex::new(Vec::new()),
            gate: Semaphore::new(Semaphore::MAX_PERMITS),
        })
    }

    /// Keeps every mail until [`Self::open`].
    fn closed() -> Arc<Self> {
        Arc::new(Self {
            failures: Mutex::default(),
            tries: Mutex::default(),
            gate: Semaphore::new(0),
        })
    }

    fn open(&self) {
        self.gate.add_permits(MAIL_QUEUE_CAPACITY * 2);
    }

    fn tries(&self) -> Vec<Try> {
        self.tries
            .lock()
            .expect("the tries are not poisoned")
            .clone()
    }
}

#[async_trait]
impl MailSender for ScriptedSender {
    async fn send(&self, settings: &EmailSettings, mail: &Mail) -> Result<(), SendFailure> {
        self.gate
            .acquire()
            .await
            .expect("the gate is never closed")
            .forget();
        self.tries
            .lock()
            .expect("the tries are not poisoned")
            .push(Try {
                recipient: mail.recipient_address.clone(),
                host: settings.server.host.clone(),
            });
        let failure = self
            .failures
            .lock()
            .expect("the failures are not poisoned")
            .pop_front();
        match failure {
            Some(failure) => Err(failure),
            None => Ok(()),
        }
    }
}

/// Every log line of the test's own thread, which also runs its tasks.
#[derive(Clone, Default)]
struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl CapturedLogs {
    fn lines_with(&self, part: &str) -> Vec<String> {
        let captured = self.0.lock().expect("the log buffer is not poisoned");
        String::from_utf8_lossy(&captured)
            .lines()
            .filter(|line| line.contains(part))
            .map(str::to_owned)
            .collect()
    }
}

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

/// Waits until the background has done what the condition looks for.
async fn wait_until(what: &str, is_done: impl Fn() -> bool) {
    let started_at = Instant::now();
    while !is_done() {
        assert!(started_at.elapsed() < PATIENCE, "never happened: {what}");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

/// A server with working settings, this sender and a queue on this timer.
async fn server_with(
    test_name: &str,
    mail_sender: Arc<dyn MailSender>,
    timer: &Arc<ClockTimer>,
) -> EmailServer {
    let mut server = EmailServer::start(test_name).await;
    server.save_accepted(working_email_settings()).await;
    server.mail_sender = mail_sender;
    let timer: Arc<dyn Timer> = timer.clone();
    server.mail_queue = Arc::new(MailQueue::with_timer(timer));
    server
}

fn mail_to(recipient: &str) -> Mail {
    Mail::new(recipient.to_owned(), &TestMail)
}

fn refused_for_now() -> SendFailure {
    SendFailure::new(SendStep::Send, SendProblem::RefusedForNow)
}

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_a_temporary_failure_is_tried_again_after_1_5_and_15_minutes() {
    assert_eq!(RETRY_DELAYS, [MINUTE, 5 * MINUTE, 15 * MINUTE]);
    for (index, failure) in [
        refused_for_now(),
        SendFailure::new(SendStep::Connect, SendProblem::Unreachable),
        SendFailure::new(SendStep::SignIn, SendProblem::TimedOut),
    ]
    .into_iter()
    .enumerate()
    {
        let case = format!("{:?}", failure.problem);
        let timer = ClockTimer::new();
        let sender = ScriptedSender::failing_with(vec![failure; 10]);
        let server = server_with(&format!("retries-{index}"), sender.clone(), &timer).await;
        server.enqueue(mail_to("ada@example.com"));

        for (earlier_tries, delay) in RETRY_DELAYS.into_iter().enumerate() {
            wait_until(&format!("{case}: waiting for another try"), || {
                timer.waits().len() == earlier_tries + 1
            })
            .await;
            timer.advance(delay - Duration::from_secs(1));
            tokio::time::sleep(A_MOMENT).await;
            assert_eq!(sender.tries().len(), earlier_tries + 1, "{case}: too early");
            timer.advance(Duration::from_secs(1));
            wait_until(&format!("{case}: another try"), || {
                sender.tries().len() == earlier_tries + 2
            })
            .await;
        }
        wait_until(&format!("{case}: given up"), || {
            server.mail_queue.mail_count() == 0
        })
        .await;
        assert_eq!(timer.waits(), RETRY_DELAYS, "{case}");
    }
}

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_a_refusal_for_good_is_not_tried_again() {
    for (index, problem) in [SendProblem::RefusedForGood, SendProblem::UnusableAddress]
        .into_iter()
        .enumerate()
    {
        let timer = ClockTimer::new();
        let sender =
            ScriptedSender::failing_with(vec![SendFailure::new(SendStep::Send, problem); 2]);
        let server = server_with(&format!("for-good-{index}"), sender.clone(), &timer).await;
        server.enqueue(mail_to("ada@example.com"));
        wait_until("the mail is dropped", || {
            server.mail_queue.mail_count() == 0
        })
        .await;
        assert_eq!(sender.tries().len(), 1, "{problem:?}");
        assert!(timer.waits().is_empty(), "{problem:?}");
    }
}

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_a_waiting_mail_holds_up_no_other_and_is_sent_once() {
    let timer = ClockTimer::new();
    let sender = ScriptedSender::failing_with(vec![refused_for_now()]);
    let server = server_with("others", sender.clone(), &timer).await;
    server.enqueue(mail_to("first@example.com"));
    wait_until("the first mail waits", || timer.waits().len() == 1).await;

    server.enqueue(mail_to("second@example.com"));
    wait_until("the second mail is sent", || {
        server.mail_queue.mail_count() == 1
    })
    .await;
    timer.advance(MINUTE);
    wait_until("the first mail is sent", || {
        server.mail_queue.mail_count() == 0
    })
    .await;
    let recipients: Vec<_> = sender
        .tries()
        .into_iter()
        .map(|one_try| one_try.recipient)
        .collect();
    assert_eq!(
        recipients,
        [
            "first@example.com",
            "second@example.com",
            "first@example.com"
        ]
    );
}

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_the_settings_are_read_when_a_mail_is_sent() {
    let timer = ClockTimer::new();
    let sender = ScriptedSender::failing_with(vec![refused_for_now(); 2]);
    let server = server_with("settings", sender.clone(), &timer).await;
    server.enqueue(mail_to("ada@example.com"));
    wait_until("the mail waits", || timer.waits().len() == 1).await;

    let other_server = json!({ "host": "mail.example.com", "password": mail_password() });
    server.save_accepted(other_server).await;
    timer.advance(MINUTE);
    wait_until("the mail waits again", || timer.waits().len() == 2).await;
    let hosts: Vec<_> = sender
        .tries()
        .into_iter()
        .map(|one_try| one_try.host)
        .collect();
    assert_eq!(hosts, ["smtp.example.com", "mail.example.com"]);

    // With email turned off the waiting mail is dropped, and so is a new one.
    server.save_accepted(json!({ "enabled": false })).await;
    server.enqueue(mail_to("grace@example.com"));
    timer.advance(5 * MINUTE);
    wait_until("both mails are dropped", || {
        server.mail_queue.mail_count() == 0
    })
    .await;
    assert_eq!(sender.tries().len(), 2);
}

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_the_queue_holds_1000_mails_and_drops_the_newest_with_a_warning() {
    assert_eq!(MAIL_QUEUE_CAPACITY, 1000);
    let sender = ScriptedSender::closed();
    let server = server_with("full", sender.clone(), &ClockTimer::new()).await;
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    let _subscriber = tracing::subscriber::set_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Info,
        move || log_writer.clone(),
    ));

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

    sender.open();
    wait_until("every mail is sent", || server.mail_queue.mail_count() == 0).await;
    let tries = sender.tries();
    assert_eq!(tries.len(), MAIL_QUEUE_CAPACITY);
    assert!(
        tries
            .iter()
            .all(|one_try| one_try.recipient != "one-too-many@example.com")
    );

    // There is room again.
    server.enqueue(mail_to("later@example.com"));
    wait_until("the later mail is sent", || {
        sender.tries().len() == MAIL_QUEUE_CAPACITY + 1
    })
    .await;
}

// AC: SV-11.6, SV-11.8
#[tokio::test]
async fn sv_11_6_no_request_and_no_stop_waits_for_a_mail_server_that_never_answers() {
    let mail_server = FakeSmtpServerPlan::new(SmtpSecurity::Starttls)
        .silent_at(SmtpMoment::Greeting)
        .start()
        .await;
    let mut server = EmailServer::start("never-answers").await;
    server.mail_sender = Arc::new(mail_server.trusting_sender());
    server.save_accepted(mail_server.email_settings()).await;
    let owner = Some(server.people.owner_token.as_str());
    let team_body = json!({ "name": "Shop" }).to_string();
    let team = server
        .send(Method::POST, "/api/teams", Some(&team_body), owner)
        .await;
    assert_eq!(team.status, StatusCode::CREATED);
    let team_id = team.json()["id"]
        .as_str()
        .expect("a team has an id")
        .to_owned();

    let started_at = Instant::now();
    for number in 1..=10 {
        server.enqueue(mail_to(&format!("person-{number}@example.com")));
    }
    assert!(started_at.elapsed() < Duration::from_secs(1));
    wait_until("the mail server is being waited for", || {
        mail_server.received().connection_count > 1
    })
    .await;

    let started_at = Instant::now();
    let invited = server
        .send(
            Method::POST,
            &format!("/api/teams/{team_id}/invitations"),
            Some(&json!({ "email": "grace@example.com", "role": "member" }).to_string()),
            owner,
        )
        .await;
    assert!(started_at.elapsed() < Duration::from_secs(1));
    assert_eq!(invited.status, StatusCode::CREATED);
    assert_eq!(invited.json()["email_status"], "queued");

    let started_at = Instant::now();
    // The invitation's mail waits with the 10.
    assert_eq!(server.mail_queue.stop(), 11);
    wait_until("every mail is dropped", || {
        server.mail_queue.mail_count() == 0
    })
    .await;
    assert!(started_at.elapsed() < Duration::from_secs(1));
    assert!(mail_server.received().mails.is_empty());

    // A stopped queue takes no more.
    server.enqueue(mail_to("ada@example.com"));
    assert_eq!(server.mail_queue.mail_count(), 0);
}

// AC: SV-11.6, SV-11.8
#[tokio::test]
async fn sv_11_6_a_mail_the_server_refuses_for_now_arrives_with_the_next_try() {
    let timer = ClockTimer::new();
    let refusing_server = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected)
        .replying(SmtpMoment::Recipient, "451 Try later")
        .start()
        .await;
    let taking_server = FakeSmtpServerPlan::new(SmtpSecurity::Unprotected)
        .start()
        .await;
    let mut server = EmailServer::start("next-try").await;
    let queue_timer: Arc<dyn Timer> = timer.clone();
    server.mail_queue = Arc::new(MailQueue::with_timer(queue_timer));
    server.save_accepted(refusing_server.email_settings()).await;

    server.enqueue(mail_to("ada@example.com"));
    wait_until("the mail waits", || timer.waits().len() == 1).await;
    assert_eq!(refusing_server.received().connection_count, 1);
    server.save_accepted(taking_server.email_settings()).await;
    timer.advance(MINUTE);
    wait_until("the mail is sent", || server.mail_queue.mail_count() == 0).await;
    let mails = taking_server.received().mails;
    assert_eq!(mails.len(), 1);
    assert_eq!(mails[0].recipients, ["ada@example.com"]);
}
