//! A timer on a clock the test moves, for what waits in the background.

use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use async_trait::async_trait;
use dbtablesketch_server::features::auth::clock::{Clock, Timer};
use time::OffsetDateTime;
use tokio::sync::watch;

use super::FixedClock;

/// It keeps the length of each wait, and when those that go on end.
pub struct ClockTimer {
    clock: FixedClock,
    clock_moved: watch::Sender<()>,
    waits: Mutex<Vec<Duration>>,
    open_ends: Mutex<Vec<OffsetDateTime>>,
}

impl ClockTimer {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            clock: FixedClock::default(),
            clock_moved: watch::Sender::new(()),
            waits: Mutex::default(),
            open_ends: Mutex::default(),
        })
    }

    pub fn advance(&self, length: Duration) {
        self.clock.set(self.clock.now() + length);
        self.clock_moved.send_replace(());
    }

    /// The length of every wait there was, in the order they began.
    pub fn waits(&self) -> Vec<Duration> {
        self.waits
            .lock()
            .expect("the waits are not poisoned")
            .clone()
    }

    /// Whether this many tasks wait, and none of them for a time that has come.
    pub fn is_at_rest_with(&self, waiting_count: usize) -> bool {
        let now = self.clock.now();
        let open_ends = self.open_ends();
        open_ends.len() == waiting_count && open_ends.iter().all(|end| *end > now)
    }

    fn open_ends(&self) -> MutexGuard<'_, Vec<OffsetDateTime>> {
        self.open_ends.lock().expect("the ends are not poisoned")
    }
}

#[async_trait]
impl Timer for ClockTimer {
    async fn wait(&self, length: Duration) {
        let mut clock_moved = self.clock_moved.subscribe();
        let end = self.clock.now() + length;
        self.open_ends().push(end);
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
        let mut open_ends = self.open_ends();
        if let Some(position) = open_ends.iter().position(|open_end| *open_end == end) {
            open_ends.swap_remove(position);
        }
    }
}
