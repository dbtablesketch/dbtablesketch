//! The daily clean-up of the audit log (SV-12.6): a task started with the server deletes what is
//! older than the setting `audit_days` says, at once and then once a day. It waits through the
//! [`Timer`] port, so tests move a fake clock instead of sleeping.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;

use super::service::AuditService;
use crate::features::auth::clock::Timer;
use crate::infrastructure::system_clock::TokioTimer;
use crate::state::AppState;

/// How long the task waits between two clean-ups.
pub const CLEAN_UP_BEAT: Duration = Duration::from_secs(24 * 60 * 60);

/// Deletes the old events at once and after every [`CLEAN_UP_BEAT`], until the task is aborted. A
/// failure is logged and tried again a day later. It writes no event.
pub async fn run_daily_clean_ups(service: AuditService, timer: Arc<dyn Timer>) {
    loop {
        match service.delete_old_events().await {
            Ok(0) => {}
            Ok(deleted_count) => {
                tracing::info!(deleted_count, "deleted the old events of the audit log");
            }
            Err(error) => {
                tracing::warn!(%error, "the old events of the audit log could not be deleted");
            }
        }
        timer.wait(CLEAN_UP_BEAT).await;
    }
}

/// Starts the clean-up on tokio's clock. The caller aborts the handle when the server stops, so the
/// task never writes to a closed database (SV-01.9).
pub fn start_daily_clean_ups(state: &AppState) -> tokio::task::JoinHandle<()> {
    tokio::spawn(run_daily_clean_ups(
        AuditService::from_ref(state),
        Arc::new(TokioTimer),
    ))
}
