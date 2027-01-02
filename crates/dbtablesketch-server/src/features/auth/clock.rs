//! The ports the server reads the time from and waits through, so tests can fix both.

use std::time::Duration;

use async_trait::async_trait;
use time::OffsetDateTime;
use uuid::{NoContext, Timestamp, Uuid};

/// Where the current time comes from.
pub trait Clock: Send + Sync {
    /// The current time in UTC.
    fn now(&self) -> OffsetDateTime;
}

/// Where a task in the background waits.
#[async_trait]
pub trait Timer: Send + Sync {
    /// Completes once `length` has passed.
    async fn wait(&self, length: Duration);
}

/// A UUID v7 whose time part is the clock's time, so ids sort by creation.
pub(crate) fn uuid_v7_at(created_at: OffsetDateTime) -> String {
    let seconds = u64::try_from(created_at.unix_timestamp()).unwrap_or(0);
    let timestamp = Timestamp::from_unix(NoContext, seconds, created_at.nanosecond());
    Uuid::new_v7(timestamp).to_string()
}
