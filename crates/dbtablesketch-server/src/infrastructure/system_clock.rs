//! The clock and the timer the binary runs with.

use std::time::Duration;

use async_trait::async_trait;
use time::OffsetDateTime;

use crate::features::auth::clock::{Clock, Timer};

/// The operating system's clock, in UTC.
pub struct SystemClock;

impl Clock for SystemClock {
    fn now(&self) -> OffsetDateTime {
        OffsetDateTime::now_utc()
    }
}

/// The real timer, on tokio's clock.
pub struct TokioTimer;

#[async_trait]
impl Timer for TokioTimer {
    async fn wait(&self, length: Duration) {
        tokio::time::sleep(length).await;
    }
}
