//! The task that looks after the open diagrams while the server runs. What is due and when is decided
//! by [`LiveService::tend_open_diagrams`] on the clock, so tests call it and never wait.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;

use super::service::LiveService;
use crate::features::auth::clock::Timer;
use crate::infrastructure::system_clock::TokioTimer;
use crate::state::AppState;

/// How long the task waits between two rounds. A round without open diagrams does nothing.
pub const LIVE_UPKEEP_BEAT: Duration = Duration::from_secs(1);

/// Looks after the open diagrams until the task is aborted. The caller aborts it when the server
/// stops, writes the documents ([`LiveService::write_documents`]) and then closes the database.
pub fn start_live_upkeep(state: &AppState) -> tokio::task::JoinHandle<()> {
    let service = LiveService::from_ref(state);
    let timer: Arc<dyn Timer> = Arc::new(TokioTimer);
    tokio::spawn(async move {
        loop {
            timer.wait(LIVE_UPKEEP_BEAT).await;
            service.tend_open_diagrams().await;
        }
    })
}
