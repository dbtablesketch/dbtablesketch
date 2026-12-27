//! The requests for a link that the server keeps in memory: how many came from each client address,
//! how many mails went to each account's address (AC-05.6), and the lookups that wait. Looking an
//! account up happens after the answer, so that its time says nothing (AC-05.2).

use std::net::IpAddr;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use time::Duration;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;

use crate::features::rate_limit::RateLimit;

/// How many requests one client address may make within [`REQUEST_LIMIT_WINDOW`].
pub const REQUESTS_PER_CLIENT_ADDRESS: usize = 20;

/// How long a request counts for its client address.
pub const REQUEST_LIMIT_WINDOW: Duration = Duration::minutes(15);

/// How many reset mails go to one address within [`MAIL_LIMIT_WINDOW`].
pub const MAILS_PER_ADDRESS: usize = 3;

/// How long a mail counts for its address.
pub const MAIL_LIMIT_WINDOW: Duration = Duration::hours(1);

/// The most lookups that wait, with the one that runs. A request beyond them is answered as every
/// other and gets no mail.
pub const LOOKUP_CAPACITY: usize = 100;

/// What every request for a link shares.
pub struct PasswordResetRequests {
    /// The requests of each client address.
    pub(super) by_client_address: RateLimit<IpAddr>,
    /// The mails to each account's address, in lowercase.
    pub(super) mails_by_address: RateLimit<String>,
    free_places: Arc<Semaphore>,
    /// One lookup runs at a time, so a flood of requests takes one database connection.
    lookup_turn: Arc<Semaphore>,
    lookups: Mutex<JoinSet<()>>,
}

impl Default for PasswordResetRequests {
    fn default() -> Self {
        Self {
            by_client_address: RateLimit::new(REQUESTS_PER_CLIENT_ADDRESS, REQUEST_LIMIT_WINDOW),
            mails_by_address: RateLimit::new(MAILS_PER_ADDRESS, MAIL_LIMIT_WINDOW),
            free_places: Arc::new(Semaphore::new(LOOKUP_CAPACITY)),
            lookup_turn: Arc::new(Semaphore::new(1)),
            lookups: Mutex::new(JoinSet::new()),
        }
    }
}

impl PasswordResetRequests {
    /// How many lookups wait or run.
    pub fn lookup_count(&self) -> usize {
        LOOKUP_CAPACITY - self.free_places.available_permits()
    }

    /// Runs the lookup in the background, after those before it, and returns at once. When too many
    /// wait it is dropped with a warning. Call it inside the server's runtime.
    pub(super) fn run_after_answer(&self, lookup: impl Future<Output = ()> + Send + 'static) {
        let Ok(place) = Arc::clone(&self.free_places).try_acquire_owned() else {
            tracing::warn!("too many password resets are waiting, so a new one was dropped");
            return;
        };
        let lookup_turn = Arc::clone(&self.lookup_turn);
        let mut lookups = self.lock_lookups();
        // Forgets the finished ones, which the set keeps until they are asked for.
        while lookups.try_join_next().is_some() {}
        lookups.spawn(async move {
            let _place = place;
            // The turns are never closed.
            if let Ok(_turn) = lookup_turn.acquire().await {
                lookup.await;
            }
        });
    }

    /// Ends every lookup and takes no more. Afterwards none uses the database.
    pub async fn stop(&self) {
        self.free_places.close();
        let mut lookups = std::mem::take(&mut *self.lock_lookups());
        lookups.shutdown().await;
    }

    fn lock_lookups(&self) -> MutexGuard<'_, JoinSet<()>> {
        self.lookups.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
