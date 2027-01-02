//! A mail sender that keeps what it is given, for the tests that look at mails without a mail server, and
//! a timer that lets a refused mail wait for its next try until the test says so.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use async_trait::async_trait;
use dbtablesketch_server::features::auth::clock::Timer;
use dbtablesketch_server::features::email::mail_queue::MailQueue;
use dbtablesketch_server::features::email::mail_sender::{
    Mail, MailSender, SendFailure, SendProblem, SendStep,
};
use dbtablesketch_server::features::email::settings::EmailSettings;
use tokio::sync::Semaphore;

/// How long a test waits for the background before it fails.
const PATIENCE: Duration = Duration::from_secs(30);

/// A mail as the sender got it.
#[derive(Clone)]
pub struct KeptMail {
    pub recipient: String,
    pub subject: String,
    pub text: String,
    pub html: String,
}

impl KeptMail {
    /// The address of its first link.
    pub fn link(&self) -> &str {
        self.text
            .lines()
            .find(|line| line.contains("://"))
            .expect("the mail has a link")
    }
}

/// A sender that keeps every mail, after the failures it is told.
pub struct KeepingSender {
    failures: Mutex<VecDeque<SendFailure>>,
    mails: Mutex<Vec<KeptMail>>,
    /// How many mails came to the gate.
    pub arrived_count: AtomicUsize,
    /// A mail waits here first, in the order they come.
    pub gate: Semaphore,
}

impl KeepingSender {
    pub fn new(failures: Vec<SendFailure>, open_places: usize) -> Arc<Self> {
        Arc::new(Self {
            failures: Mutex::new(failures.into()),
            mails: Mutex::default(),
            arrived_count: AtomicUsize::new(0),
            gate: Semaphore::new(open_places),
        })
    }

    pub fn open() -> Arc<Self> {
        Self::new(Vec::new(), Semaphore::MAX_PERMITS)
    }

    /// Lets no mail through before the test adds places to its gate.
    pub fn closed() -> Arc<Self> {
        Self::new(Vec::new(), 0)
    }

    pub fn mails(&self) -> Vec<KeptMail> {
        self.mails
            .lock()
            .expect("the mails are not poisoned")
            .clone()
    }
}

#[async_trait]
impl MailSender for KeepingSender {
    async fn send(&self, _settings: &EmailSettings, mail: &Mail) -> Result<(), SendFailure> {
        self.arrived_count.fetch_add(1, Ordering::SeqCst);
        self.gate
            .acquire()
            .await
            .expect("the gate is never closed")
            .forget();
        let failure = self
            .failures
            .lock()
            .expect("the failures are not poisoned")
            .pop_front();
        if let Some(failure) = failure {
            return Err(failure);
        }
        self.mails
            .lock()
            .expect("the mails are not poisoned")
            .push(KeptMail {
                recipient: mail.recipient_address.clone(),
                subject: mail.subject.clone(),
                text: mail.text.clone(),
                html: mail.html.clone(),
            });
        Ok(())
    }
}

pub fn refused_for_good() -> SendFailure {
    SendFailure::new(SendStep::Send, SendProblem::RefusedForGood)
}

pub fn refused_for_now() -> SendFailure {
    SendFailure::new(SendStep::Send, SendProblem::RefusedForNow)
}

/// A timer on which every wait lasts until the test ends it.
pub struct HeldTimer {
    wait_count: AtomicUsize,
    ended_waits: Semaphore,
}

impl HeldTimer {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            wait_count: AtomicUsize::new(0),
            ended_waits: Semaphore::new(0),
        })
    }

    /// Waits until this many mails in all have waited for another try.
    pub async fn until_waits(&self, wait_count: usize) {
        let started_at = Instant::now();
        while self.wait_count.load(Ordering::SeqCst) < wait_count {
            assert!(started_at.elapsed() < PATIENCE, "no mail waits for a try");
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    }

    /// Ends one wait.
    pub fn end_wait(&self) {
        self.ended_waits.add_permits(1);
    }
}

#[async_trait]
impl Timer for HeldTimer {
    async fn wait(&self, _length: Duration) {
        self.wait_count.fetch_add(1, Ordering::SeqCst);
        self.ended_waits
            .acquire()
            .await
            .expect("the timer is never closed")
            .forget();
    }
}

/// Waits until every mail of the queue is sent or dropped.
pub async fn settle(mail_queue: &MailQueue) {
    let started_at = Instant::now();
    while mail_queue.mail_count() > 0 {
        assert!(started_at.elapsed() < PATIENCE, "a mail still waits");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}
