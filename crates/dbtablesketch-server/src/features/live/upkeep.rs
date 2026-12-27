//! The task that looks after the open diagrams while the server runs, and deletes old batches once a
//! day. What is due for an open diagram is decided by [`LiveService::tend_open_diagrams`] on the
//! clock, so tests call it and never wait.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;

use super::service::LiveService;
use crate::features::auth::clock::Timer;
use crate::infrastructure::system_clock::TokioTimer;
use crate::state::AppState;

/// How long the task waits between two rounds. A round without open diagrams does nothing.
pub const LIVE_UPKEEP_BEAT: Duration = Duration::from_secs(1);

/// How long the server waits until it looks for old batches again.
pub const BATCH_SWEEP_BEAT: Duration = Duration::from_secs(24 * 60 * 60);

/// Deletes old batches at once and then after every [`BATCH_SWEEP_BEAT`], until the task is aborted.
/// What fails is logged and tried again with the next one.
pub async fn run_batch_sweeps(service: LiveService, timer: Arc<dyn Timer>) {
    loop {
        if let Err(error) = service.delete_old_batches().await {
            tracing::warn!(%error, "old batches could not be deleted");
        }
        timer.wait(BATCH_SWEEP_BEAT).await;
    }
}

/// Looks after the open diagrams, and deletes old batches, until the task is aborted. The caller aborts it when the server
/// stops, writes the documents ([`LiveService::write_documents`]) and then closes the database.
pub fn start_live_upkeep(state: &AppState) -> tokio::task::JoinHandle<()> {
    let service = LiveService::from_ref(state);
    let timer: Arc<dyn Timer> = Arc::new(TokioTimer);
    let sweeps = run_batch_sweeps(service.clone(), timer.clone());
    let upkeep = async move {
        loop {
            timer.wait(LIVE_UPKEEP_BEAT).await;
            service.tend_open_diagrams().await;
        }
    };
    tokio::spawn(async move {
        tokio::join!(upkeep, sweeps);
    })
}
