//! The threads imports run on (D3 of the api-creating plan). A parser goes deeper for a deeper input, and
//! a stack that overflows ends the whole process, so an import never depends on the stack a runtime or
//! a system happens to give its threads.

use std::thread;

use tokio::sync::oneshot;

use crate::error::AppError;

/// The stack of an import. The core refuses what goes deeper than some thousand calls
/// (`statement_depth.rs`), which leaves each of them several kilobytes, more than an unoptimized build
/// takes. Systems give a stack its memory only as it is used.
const IMPORT_STACK_BYTES: usize = 64 * 1024 * 1024;

/// Runs `work` on a thread of its own and waits for it. The work goes on to its end when nobody waits
/// any more. A panic in it is the error of this one request.
pub(super) async fn run_on_import_thread<Answer: Send + 'static>(
    work: impl FnOnce() -> Answer + Send + 'static,
) -> Result<Answer, AppError> {
    let (sender, receiver) = oneshot::channel();
    thread::Builder::new()
        .name("import".to_string())
        .stack_size(IMPORT_STACK_BYTES)
        .spawn(move || {
            // Nobody hears it when the request is gone.
            let _ = sender.send(work());
        })
        .map_err(AppError::internal)?;
    receiver
        .await
        .map_err(|_| AppError::internal("an import stopped before it was done"))
}

#[cfg(test)]
mod tests {
    use std::hint::black_box;

    use super::*;

    // AC: AP-10.7
    #[tokio::test]
    async fn ap_10_7_a_panic_is_the_error_of_its_own_request() {
        let stopped = run_on_import_thread(|| -> u8 { panic!("this input cannot be read") }).await;
        assert!(matches!(stopped, Err(AppError::Internal(_))));
        let next = run_on_import_thread(|| 7).await;
        assert!(matches!(next, Ok(7)));
    }

    /// Takes more than a kilobyte of stack for each level.
    fn go_down(levels: usize) -> usize {
        let block = black_box([1_u8; 1024]);
        if levels == 0 {
            return 0;
        }
        go_down(levels - 1) + usize::from(black_box(&block)[levels % block.len()])
    }

    // AC: AP-10.7
    #[tokio::test]
    async fn ap_10_7_an_import_has_the_same_stack_on_every_system() {
        // At least 10 MB, five times what a thread has by itself.
        let levels = 10_000;
        let reached = run_on_import_thread(move || go_down(levels)).await;
        assert!(matches!(reached, Ok(reached) if reached == levels));
    }
}
