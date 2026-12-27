//! A limit counted in memory: how often something may happen for one key, such as a client address,
//! within a length of time. The keys are never stored or logged.

use std::collections::HashMap;
use std::hash::Hash;
use std::sync::{Mutex, MutexGuard, PoisonError};

use time::{Duration, OffsetDateTime};

/// When each key was counted within the window, oldest first. Times come from the caller, so tests
/// run it on a fixed clock.
pub struct RateLimit<Key> {
    limit: usize,
    window: Duration,
    times_by_key: Mutex<HashMap<Key, Vec<OffsetDateTime>>>,
}

impl<Key: Eq + Hash> RateLimit<Key> {
    /// At most `limit` times for each key within `window`.
    pub fn new(limit: usize, window: Duration) -> Self {
        Self {
            limit,
            window,
            times_by_key: Mutex::new(HashMap::new()),
        }
    }

    /// When this key is below the limit again, `None` when it is now. Counts nothing.
    pub fn locked_until(&self, key: &Key, now: OffsetDateTime) -> Option<OffsetDateTime> {
        let mut times_by_key = self.lock_times();
        let times = times_by_key.get_mut(key)?;
        self.forget_old_times(times, now);
        self.unlock_time(times)
    }

    /// Counts this key once, or answers when it is below the limit again and counts nothing. Checked
    /// and counted under one lock, so requests at the same time cannot pass the limit together.
    pub fn count(&self, key: Key, now: OffsetDateTime) -> Result<(), OffsetDateTime> {
        let mut times_by_key = self.lock_times();
        times_by_key.retain(|_, times| {
            self.forget_old_times(times, now);
            !times.is_empty()
        });
        let times = times_by_key.entry(key).or_default();
        if let Some(locked_until) = self.unlock_time(times) {
            return Err(locked_until);
        }
        times.push(now);
        Ok(())
    }

    fn forget_old_times(&self, times: &mut Vec<OffsetDateTime>, now: OffsetDateTime) {
        times.retain(|counted_at| *counted_at > now - self.window);
    }

    /// When the time that keeps the list at the limit leaves the window, `None` below the limit.
    fn unlock_time(&self, times: &[OffsetDateTime]) -> Option<OffsetDateTime> {
        let oldest_counted = times.len().checked_sub(self.limit)?;
        times
            .get(oldest_counted)
            .map(|counted_at| *counted_at + self.window)
    }

    /// The counts, even after a panic while they were held: a list of times cannot be left half
    /// written.
    fn lock_times(&self) -> MutexGuard<'_, HashMap<Key, Vec<OffsetDateTime>>> {
        self.times_by_key
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}
