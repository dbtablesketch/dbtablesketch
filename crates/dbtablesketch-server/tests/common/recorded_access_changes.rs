//! Access changes that are only written down, for the tests of which requests tell of one.

use std::sync::{Mutex, PoisonError};

use dbtablesketch_server::features::access::access_changes::{AccessChange, AccessChanges};

#[derive(Default)]
pub struct RecordedAccessChanges {
    changes: Mutex<Vec<AccessChange>>,
}

impl RecordedAccessChanges {
    /// What was told since the last time.
    pub fn take(&self) -> Vec<AccessChange> {
        std::mem::take(&mut *self.changes.lock().unwrap_or_else(PoisonError::into_inner))
    }
}

impl AccessChanges for RecordedAccessChanges {
    fn tell(&self, change: AccessChange) {
        self.changes
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .push(change);
    }
}
