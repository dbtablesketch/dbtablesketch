//! The daily update check (SV-08.4): a task started with the server calls
//! [`UpdateCheckService::check_if_due`] once at start and then on every beat. The service holds
//! every rule (only `daily` mode asks, and at most once every 24 hours, after a failure too), so
//! the task never decides on its own whether to ask. It waits through the [`Timer`] port, so
//! tests move a fake clock instead of sleeping.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;

use super::service::UpdateCheckService;
use crate::features::auth::clock::Timer;
use crate::infrastructure::system_clock::TokioTimer;
use crate::state::AppState;

/// How long the task waits between two calls: a change to `daily` is picked up within the hour,
/// while the 24-hour limit stays in [`UpdateCheckService::check_if_due`].
pub const DAILY_CHECK_BEAT: Duration = Duration::from_secs(60 * 60);

/// Calls [`UpdateCheckService::check_if_due`] at once, so the check runs soon after start, then
/// after every [`DAILY_CHECK_BEAT`], until the task is aborted. A settings read error is logged and
/// never ends the loop.
pub async fn run_daily_checks(service: UpdateCheckService, timer: Arc<dyn Timer>) {
    loop {
        if let Err(error) = service.check_if_due().await {
            tracing::warn!(%error, "the daily update check could not read the settings");
        }
        timer.wait(DAILY_CHECK_BEAT).await;
    }
}

/// Starts the daily check on tokio's clock. The caller aborts the handle when the server stops, so
/// the task never reads a closed database (SV-01.9).
pub fn start_daily_checks(state: &AppState) -> tokio::task::JoinHandle<()> {
    tokio::spawn(run_daily_checks(
        UpdateCheckService::from_ref(state),
        Arc::new(TokioTimer),
    ))
}
