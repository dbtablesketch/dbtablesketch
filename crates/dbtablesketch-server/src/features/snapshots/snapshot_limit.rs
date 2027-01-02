//! How many snapshots one client address may make (PG-07.3): counted in memory over the last hour.

use std::net::IpAddr;

use time::{Duration, OffsetDateTime};

use crate::features::rate_limit::RateLimit;

/// How long a snapshot counts.
pub const SNAPSHOT_LIMIT_WINDOW: Duration = Duration::hours(1);

/// How many snapshots one client address may make within the window.
pub const SNAPSHOTS_PER_ADDRESS: usize = 30;

/// The snapshots each address made within the window.
pub struct SnapshotLimiter {
    creations: RateLimit<IpAddr>,
}

impl Default for SnapshotLimiter {
    fn default() -> Self {
        Self {
            creations: RateLimit::new(SNAPSHOTS_PER_ADDRESS, SNAPSHOT_LIMIT_WINDOW),
        }
    }
}

impl SnapshotLimiter {
    /// When this address may make a snapshot again, `None` when it may now. Counts nothing.
    pub fn locked_until(
        &self,
        client_address: IpAddr,
        now: OffsetDateTime,
    ) -> Option<OffsetDateTime> {
        self.creations.locked_until(&client_address, now)
    }

    /// Counts a snapshot from this address, or answers when it may make one again and counts
    /// nothing.
    pub fn count_creation(
        &self,
        client_address: IpAddr,
        now: OffsetDateTime,
    ) -> Result<(), OffsetDateTime> {
        self.creations.count(client_address, now)
    }
}
