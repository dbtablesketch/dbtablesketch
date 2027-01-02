//! The daily clean-up of expired API tokens (AP-01.8): a task started with the server deletes those that
//! expired 30 days ago, and the idempotency keys of the day before (AP-06.6), at once and then once a day, so that reading a list writes nothing. It waits
//! through the [`Timer`] port, so tests move a fake clock instead of sleeping.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;

use super::service::ApiTokenService;
use crate::features::api::idempotency::IdempotencyService;
use crate::features::auth::clock::Timer;
use crate::infrastructure::system_clock::TokioTimer;
use crate::state::AppState;

/// How long the task waits between two clean-ups.
pub const CLEAN_UP_BEAT: Duration = Duration::from_secs(24 * 60 * 60);

/// Deletes the long expired tokens and the old idempotency keys at once and after every [`CLEAN_UP_BEAT`], until the task is aborted.
/// A failure is logged and tried again a day later. It writes no event: nobody could use them.
pub async fn run_daily_token_clean_ups(
    service: ApiTokenService,
    idempotency: IdempotencyService,
    timer: Arc<dyn Timer>,
) {
    loop {
        match service.delete_long_expired().await {
            Ok(0) => {}
            Ok(deleted_count) => {
                tracing::info!(
                    deleted_count,
                    "deleted the API tokens that expired long ago"
                );
            }
            Err(error) => {
                tracing::warn!(%error, "the expired API tokens could not be deleted");
            }
        }
        match idempotency.delete_old().await {
            Ok(0) => {}
            Ok(deleted_count) => {
                tracing::info!(
                    deleted_count,
                    "deleted the idempotency keys that are too old"
                );
            }
            Err(error) => {
                tracing::warn!(%error, "the old idempotency keys could not be deleted");
            }
        }
        timer.wait(CLEAN_UP_BEAT).await;
    }
}

/// Starts the clean-up on tokio's clock. The caller aborts the handle when the server stops, so the
/// task never writes to a closed database (SV-01.9).
pub fn start_daily_token_clean_ups(state: &AppState) -> tokio::task::JoinHandle<()> {
    tokio::spawn(run_daily_token_clean_ups(
        ApiTokenService::from_ref(state),
        IdempotencyService::from_ref(state),
        Arc::new(TokioTimer),
    ))
}
