//! How many imports run at the same moment (AP-10.6). A large one takes a processor for seconds, so
//! they have places of their own, half as many as the machine has processors: the others stay free for
//! everybody else's requests. Who waits for a place holds no thread, and not forever.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread::available_parallelism;
use std::time::Duration;

use tokio::sync::{OwnedSemaphorePermit, Semaphore};
use tokio::time::timeout;

use crate::error::AppError;

/// How long an import waits for its place. The import itself is not counted.
const IMPORT_PATIENCE: Duration = Duration::from_secs(30);

/// When a program that found no place is told to ask again.
const RETRY_AFTER_SECONDS: u64 = 30;

/// The places for imports, shared by every request, from whichever door it comes.
#[derive(Debug)]
pub struct ImportPlaces {
    places: Arc<Semaphore>,
    patience: Duration,
    waiting_count: AtomicUsize,
}

/// One that waits, counted until it has a place or stops waiting, also because its request is gone.
struct Waiting<'places>(&'places AtomicUsize);

impl<'places> Waiting<'places> {
    fn begin(waiting_count: &'places AtomicUsize) -> Self {
        waiting_count.fetch_add(1, Ordering::Relaxed);
        Self(waiting_count)
    }
}

impl Drop for Waiting<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::Relaxed);
    }
}

impl Default for ImportPlaces {
    fn default() -> Self {
        let processors = available_parallelism().map_or(1, usize::from);
        Self::new(place_count(processors), IMPORT_PATIENCE)
    }
}

/// Half as many as the machine has processors, and at least one.
fn place_count(processors: usize) -> usize {
    (processors / 2).max(1)
}

impl ImportPlaces {
    /// This many places, each waited for this long.
    pub fn new(count: usize, patience: Duration) -> Self {
        Self {
            places: Arc::new(Semaphore::new(count)),
            patience,
            waiting_count: AtomicUsize::new(0),
        }
    }

    /// Waits for a place, first come first served; 503 `busy` when none gets free in time. The place is
    /// free again once the answer is dropped, so whoever imports keeps it until the import is over, in
    /// a task that does not end with its request.
    pub async fn take(&self) -> Result<OwnedSemaphorePermit, AppError> {
        let _waiting = Waiting::begin(&self.waiting_count);
        timeout(self.patience, Arc::clone(&self.places).acquire_owned())
            .await
            .map_err(|_| AppError::ImportsBusy {
                retry_after_seconds: RETRY_AFTER_SECONDS,
            })?
            .map_err(AppError::internal)
    }

    /// How many imports wait for a place now.
    pub fn waiting_count(&self) -> usize {
        self.waiting_count.load(Ordering::Relaxed)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: AP-10.6
    #[test]
    fn ap_10_6_half_of_the_processors_import_and_at_least_one() {
        for (processors, expected) in [(1, 1), (2, 1), (3, 1), (4, 2), (16, 8)] {
            assert_eq!(place_count(processors), expected, "{processors}");
        }
        let places = ImportPlaces::default();
        assert!(places.places.available_permits() >= 1);
        assert_eq!(places.patience, Duration::from_secs(30));
    }

    // AC: AP-10.6
    #[tokio::test]
    async fn ap_10_6_who_waits_too_long_gets_no_place_and_leaves_the_queue() {
        let places = ImportPlaces::new(1, Duration::from_millis(20));
        let first = places.take().await.expect("a place");
        let second = places.take().await;
        assert!(matches!(second, Err(AppError::ImportsBusy { .. })));
        assert_eq!(places.waiting_count(), 0);
        let patient = ImportPlaces::new(0, IMPORT_PATIENCE);
        let given_up = timeout(Duration::from_millis(20), patient.take()).await;
        assert!(given_up.is_err());
        assert_eq!(patient.waiting_count(), 0, "who hangs up leaves too");
        drop(first);
        assert!(places.take().await.is_ok());
    }
}
