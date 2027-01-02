//! A timer for the tests of the daily tasks, which moves the fixed clock on instead of sleeping.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use dbtablesketch_server::features::auth::clock::{Clock, Timer};
use tokio::sync::Notify;

use super::FixedClock;

/// One hour, the unit of a run's length.
const ONE_HOUR: Duration = Duration::from_secs(60 * 60);

/// A timer that moves the fixed clock on by each wait's length and returns at once, until the run's
/// length is spent: then it tells the test the run is over and never returns.
pub struct ClockAdvancingTimer {
    clock: Arc<FixedClock>,
    hours_left: Mutex<u32>,
    pub finished: Notify,
}

impl ClockAdvancingTimer {
    pub fn new(clock: Arc<FixedClock>, run_hours: u32) -> Self {
        Self {
            clock,
            hours_left: Mutex::new(run_hours),
            finished: Notify::new(),
        }
    }
}

#[async_trait]
impl Timer for ClockAdvancingTimer {
    async fn wait(&self, length: Duration) {
        self.clock.set(self.clock.now() + length);
        let length_in_hours = u32::try_from(length.as_secs() / ONE_HOUR.as_secs())
            .expect("a beat is a number of hours");
        let is_run_over = {
            let mut hours_left = self
                .hours_left
                .lock()
                .expect("the hours lock is not poisoned");
            *hours_left = hours_left.saturating_sub(length_in_hours);
            *hours_left == 0
        };
        if is_run_over {
            self.finished.notify_one();
            std::future::pending::<()>().await;
        }
    }
}
