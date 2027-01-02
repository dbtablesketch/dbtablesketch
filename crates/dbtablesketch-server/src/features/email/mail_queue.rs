//! The mails that wait to be sent (SV-11.6), so that no request waits for a mail server. They are
//! kept in memory only, since a mail can hold a token of which the database keeps just the hash
//! (D25): a restart loses them, and the person asks again.
//!
//! Each mail is a task of its own that sends, waits and sends again, so one that waits for its next
//! try holds up no other. A log line names a mail's kind and never its recipient, its text or the
//! mail server's reply, which can repeat the text.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use async_trait::async_trait;
use axum::extract::FromRef;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};
use tokio::task::JoinSet;

use super::mail_sender::{Mail, MailSender};
use super::service::EmailSettingsService;
use crate::error::AppError;
use crate::features::auth::clock::Timer;
use crate::infrastructure::system_clock::TokioTimer;
use crate::state::AppState;

/// The most mails the queue holds, with those that are being sent or wait for another try.
pub const MAIL_QUEUE_CAPACITY: usize = 1000;

/// The most mails the queue holds beside those, of the ones that wait before their first try
/// ([`MailQueueService::enqueue_after`]). They have places of their own until they are sent, so a busy
/// diagram never takes the place of a password reset.
pub const DELAYED_MAIL_CAPACITY: usize = 1000;

/// How long a mail waits after its first, second and third failure. After the fourth it is dropped.
pub const RETRY_DELAYS: [Duration; 3] = [
    Duration::from_secs(60),
    Duration::from_secs(5 * 60),
    Duration::from_secs(15 * 60),
];

/// How many mails are sent at the same time: one slow delivery does not hold up the others, and a
/// mail server does not get a connection for each waiting mail.
const SENDING_AT_ONCE: usize = 4;

/// What became of a mail in the end.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MailOutcome {
    /// The mail server took it.
    Sent,
    /// It was dropped: refused, after its last try, since the queue was full, with email off, or since
    /// it was not to be sent any more.
    NotSent,
}

/// Is told once what became of a mail, unless the server stops before.
#[async_trait]
pub trait MailOutcomeReceiver: Send + Sync {
    /// Takes the outcome. The mail keeps its place in the queue meanwhile.
    async fn receive(&self, outcome: MailOutcome);
}

/// Makes a mail when its turn to be sent comes, and again before each later try, so that it says what is
/// true by then and one that is not to be sent any more is dropped. It holds no queue, which would keep
/// itself alive.
#[async_trait]
pub trait MailMaker: Send + Sync {
    /// The name of the mail's kind, the only thing of it that a log line may say.
    fn kind_name(&self) -> &'static str;

    /// The mail, `None` when it is not to be sent any more.
    async fn make(&self) -> Result<Option<Mail>, AppError>;
}

/// A mail in the queue.
enum WaitingMail {
    /// One that is ready.
    Made(Mail),
    /// One that is made at its turn.
    AtItsTurn(Box<dyn MailMaker>),
}

impl WaitingMail {
    fn kind_name(&self) -> &'static str {
        match self {
            Self::Made(mail) => mail.kind_name,
            Self::AtItsTurn(mail_maker) => mail_maker.kind_name(),
        }
    }
}

/// The waiting mails. Dropping it drops them.
pub struct MailQueue {
    free_places: Arc<Semaphore>,
    free_delayed_places: Arc<Semaphore>,
    sending_slots: Arc<Semaphore>,
    deliveries: Mutex<JoinSet<()>>,
    timer: Arc<dyn Timer>,
}

impl Default for MailQueue {
    fn default() -> Self {
        Self::with_timer(Arc::new(TokioTimer))
    }
}

impl MailQueue {
    /// An empty queue whose mails wait for their next try on this timer.
    pub fn with_timer(timer: Arc<dyn Timer>) -> Self {
        Self {
            free_places: Arc::new(Semaphore::new(MAIL_QUEUE_CAPACITY)),
            free_delayed_places: Arc::new(Semaphore::new(DELAYED_MAIL_CAPACITY)),
            sending_slots: Arc::new(Semaphore::new(SENDING_AT_ONCE)),
            deliveries: Mutex::new(JoinSet::new()),
            timer,
        }
    }

    /// How many mails the queue holds, with those that wait before their first try.
    pub fn mail_count(&self) -> usize {
        MAIL_QUEUE_CAPACITY - self.free_places.available_permits() + DELAYED_MAIL_CAPACITY
            - self.free_delayed_places.available_permits()
    }

    /// Drops every mail without waiting for the mail server, takes no more, and answers how many
    /// were dropped.
    pub fn stop(&self) -> usize {
        let mail_count = self.mail_count();
        self.free_places.close();
        self.free_delayed_places.close();
        self.deliveries().abort_all();
        mail_count
    }

    fn deliveries(&self) -> MutexGuard<'_, JoinSet<()>> {
        self.deliveries
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

/// Puts mails into the queue, with what sending them needs.
#[derive(Clone)]
pub struct MailQueueService {
    mail_queue: Arc<MailQueue>,
    email_settings: EmailSettingsService,
    mail_sender: Arc<dyn MailSender>,
}

impl FromRef<AppState> for MailQueueService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            mail_queue: state.mail_queue.clone(),
            email_settings: EmailSettingsService::from_ref(state),
            mail_sender: state.mail_sender.clone(),
        }
    }
}

impl MailQueueService {
    /// Takes the mail and returns at once; it is sent in the background. A full queue drops it with
    /// a warning. Call it inside the server's runtime.
    pub fn enqueue(&self, mail: Mail) {
        self.take(WaitingMail::Made(mail), None, None);
    }

    /// The same for a mail that is made when its turn comes.
    pub fn enqueue_at_its_turn(&self, mail_maker: Box<dyn MailMaker>) {
        self.take(WaitingMail::AtItsTurn(mail_maker), None, None);
    }

    /// The same, and tells the receiver what became of the mail. False when the queue dropped it,
    /// which the receiver knows by then.
    pub async fn enqueue_and_tell(
        &self,
        mail_maker: Box<dyn MailMaker>,
        outcome_receiver: Arc<dyn MailOutcomeReceiver>,
    ) -> bool {
        let is_taken = self.take(
            WaitingMail::AtItsTurn(mail_maker),
            Some(Arc::clone(&outcome_receiver)),
            None,
        );
        if !is_taken {
            outcome_receiver.receive(MailOutcome::NotSent).await;
        }
        is_taken
    }

    /// Takes a mail whose turn comes only after this wait, and tells the receiver what became of it.
    /// It has one of the [`DELAYED_MAIL_CAPACITY`] places; without a free one it is dropped with a
    /// warning, and the receiver hears nothing, since nothing was begun.
    pub fn enqueue_after(
        &self,
        first_wait: Duration,
        mail_maker: Box<dyn MailMaker>,
        outcome_receiver: Arc<dyn MailOutcomeReceiver>,
    ) {
        self.take(
            WaitingMail::AtItsTurn(mail_maker),
            Some(outcome_receiver),
            Some(first_wait),
        );
    }

    fn take(
        &self,
        mail: WaitingMail,
        outcome_receiver: Option<Arc<dyn MailOutcomeReceiver>>,
        first_wait: Option<Duration>,
    ) -> bool {
        let free_places = if first_wait.is_some() {
            &self.mail_queue.free_delayed_places
        } else {
            &self.mail_queue.free_places
        };
        let Ok(place) = Arc::clone(free_places).try_acquire_owned() else {
            tracing::warn!(
                kind = mail.kind_name(),
                "too many mails are waiting, so a new one was dropped"
            );
            return false;
        };
        let delivery = Delivery {
            mail,
            outcome_receiver,
            first_wait,
            email_settings: self.email_settings.clone(),
            mail_sender: Arc::clone(&self.mail_sender),
            sending_slots: Arc::clone(&self.mail_queue.sending_slots),
            timer: Arc::clone(&self.mail_queue.timer),
            _place: place,
        };
        let mut deliveries = self.mail_queue.deliveries();
        // Forgets the finished ones, which the set keeps until they are asked for.
        while deliveries.try_join_next().is_some() {}
        deliveries.spawn(delivery.run());
        true
    }
}

/// One mail on its way. It does not hold the queue, so that dropping the queue ends it.
struct Delivery {
    mail: WaitingMail,
    outcome_receiver: Option<Arc<dyn MailOutcomeReceiver>>,
    /// How long it waits before its first try, `None` for not at all.
    first_wait: Option<Duration>,
    email_settings: EmailSettingsService,
    mail_sender: Arc<dyn MailSender>,
    sending_slots: Arc<Semaphore>,
    timer: Arc<dyn Timer>,
    /// Its place in the queue, free again when the delivery ends.
    _place: OwnedSemaphorePermit,
}

impl Delivery {
    async fn run(self) {
        let outcome = self.deliver().await;
        if let Some(outcome_receiver) = &self.outcome_receiver {
            outcome_receiver.receive(outcome).await;
        }
    }

    async fn deliver(&self) -> MailOutcome {
        if let Some(first_wait) = self.first_wait {
            self.timer.wait(first_wait).await;
        }
        for retry_delay in RETRY_DELAYS {
            if let Some(outcome) = self.try_to_send().await {
                return outcome;
            }
            self.timer.wait(retry_delay).await;
        }
        if let Some(outcome) = self.try_to_send().await {
            return outcome;
        }
        tracing::warn!(
            kind = self.mail.kind_name(),
            "a mail was dropped after its last try"
        );
        MailOutcome::NotSent
    }

    /// Sends the mail with the settings of this moment. `None` when it needs another try: otherwise
    /// it was sent, trying again does not help, it is not to be sent any more, or email is off by now.
    async fn try_to_send(&self) -> Option<MailOutcome> {
        // The slots are never closed; without one there is nothing to do either.
        let Ok(_slot) = self.sending_slots.acquire().await else {
            return Some(MailOutcome::NotSent);
        };
        let kind = self.mail.kind_name();
        let settings = match self.email_settings.working_settings().await {
            Ok(Some(settings)) => settings,
            Ok(None) => {
                tracing::info!(kind, "a mail was dropped, since email is off");
                return Some(MailOutcome::NotSent);
            }
            Err(error) => {
                tracing::warn!(kind, %error, "a mail was not sent: the settings could not be read");
                return None;
            }
        };
        let mail_made_now;
        let mail = match &self.mail {
            WaitingMail::Made(mail) => mail,
            WaitingMail::AtItsTurn(mail_maker) => match mail_maker.make().await {
                Ok(Some(mail)) => {
                    mail_made_now = mail;
                    &mail_made_now
                }
                Ok(None) => {
                    tracing::info!(
                        kind,
                        "a mail was dropped, since it is not to be sent any more"
                    );
                    return Some(MailOutcome::NotSent);
                }
                Err(error) => {
                    tracing::warn!(kind, %error, "a mail was not sent: it could not be made");
                    return None;
                }
            },
        };
        let Err(failure) = self.mail_sender.send(&settings, mail).await else {
            return Some(MailOutcome::Sent);
        };
        let is_permanent = failure.is_permanent();
        tracing::warn!(
            kind,
            step = failure.step.name(),
            is_permanent,
            "a mail was not sent: {}",
            failure.message()
        );
        is_permanent.then_some(MailOutcome::NotSent)
    }
}
