//! Work that goes on after its request is answered, so that the time of the answer tells nothing about
//! it: one task at a time, an upper bound on those that wait, and an end with the server.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use tokio::sync::Semaphore;
use tokio::task::JoinSet;

/// The tasks one feature leaves for after its answers, shared by every request.
pub struct AfterAnswerTasks {
    capacity: usize,
    free_places: Arc<Semaphore>,
    /// One task runs at a time, so a flood of requests takes one database connection.
    turn: Arc<Semaphore>,
    tasks: Mutex<JoinSet<()>>,
}

impl AfterAnswerTasks {
    /// Takes up to `capacity` tasks, those that wait and the one that runs.
    pub fn new(capacity: usize) -> Self {
        Self {
            capacity,
            free_places: Arc::new(Semaphore::new(capacity)),
            turn: Arc::new(Semaphore::new(1)),
            tasks: Mutex::new(JoinSet::new()),
        }
    }

    /// How many tasks wait or run.
    pub fn task_count(&self) -> usize {
        self.capacity - self.free_places.available_permits()
    }

    /// Runs the task in the background, after those before it, and returns at once. `false` when too
    /// many wait, and the task is dropped. Call it inside the server's runtime.
    pub(crate) fn run(&self, task: impl Future<Output = ()> + Send + 'static) -> bool {
        let Ok(place) = Arc::clone(&self.free_places).try_acquire_owned() else {
            return false;
        };
        let turn = Arc::clone(&self.turn);
        let mut tasks = self.lock_tasks();
        // Forgets the finished ones, which the set keeps until they are asked for.
        while tasks.try_join_next().is_some() {}
        tasks.spawn(async move {
            let _place = place;
            // The turns are never closed.
            if let Ok(_turn) = turn.acquire().await {
                task.await;
            }
        });
        true
    }

    /// Takes no more tasks, gives those left this long to finish and ends the others. Afterwards none
    /// uses the database.
    pub async fn stop(&self, patience: Duration) {
        self.free_places.close();
        let mut tasks = std::mem::take(&mut *self.lock_tasks());
        let all_finished = async { while tasks.join_next().await.is_some() {} };
        // Whatever is left when the time is over ends below.
        let _ = tokio::time::timeout(patience, all_finished).await;
        tasks.shutdown().await;
    }

    fn lock_tasks(&self) -> MutexGuard<'_, JoinSet<()>> {
        self.tasks.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
