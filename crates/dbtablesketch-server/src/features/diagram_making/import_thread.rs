//! The threads imports run on (D3 of the api-creating plan). A parser goes deeper for a deeper input, and
//! a stack that overflows ends the whole process, so an import never depends on the stack a runtime or
//! a system happens to give its threads.

use std::panic::PanicHookInfo;
use std::thread;

use tokio::sync::oneshot;

use crate::error::AppError;

/// The stack of an import. The core refuses what goes deeper than some thousand calls
/// (`statement_depth.rs`), which leaves each of them several kilobytes, more than an unoptimized build
/// takes. Systems give a stack its memory only as it is used.
const IMPORT_STACK_BYTES: usize = 64 * 1024 * 1024;

/// The name of these threads, by which a panic in an import is told from any other.
const IMPORT_THREAD_NAME: &str = "import";

/// What to do at a panic, as the standard library takes it.
type PanicHook = Box<dyn Fn(&PanicHookInfo<'_>) + Send + Sync>;

/// Keeps what people send out of the log: the message of a panic in an import can quote the text it
/// stopped at (AP-09.3), so only its place in the code is written. Any other panic goes on to `next`.
pub fn without_quoted_inputs(next: PanicHook) -> PanicHook {
    Box::new(move |panic| {
        if thread::current().name() == Some(IMPORT_THREAD_NAME) {
            let place = panic.location().map(ToString::to_string);
            tracing::error!(place, "an import stopped at a mistake in the server");
        } else {
            next(panic);
        }
    })
}

/// Runs `work` on a thread of its own and waits for it. The work goes on to its end when nobody waits
/// any more. A panic in it is the error of this one request.
pub(super) async fn run_on_import_thread<Answer: Send + 'static>(
    work: impl FnOnce() -> Answer + Send + 'static,
) -> Result<Answer, AppError> {
    let (sender, receiver) = oneshot::channel();
    thread::Builder::new()
        .name(IMPORT_THREAD_NAME.to_string())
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

    // AC: AP-10.7
    #[tokio::test]
    async fn ap_10_7_the_message_of_a_panic_in_an_import_is_not_written() {
        let (sender, messages) = std::sync::mpsc::channel();
        let usual_hook = std::panic::take_hook();
        std::panic::set_hook(without_quoted_inputs(Box::new(move |panic| {
            let message = panic.payload_as_str().unwrap_or_default().to_owned();
            let _ = sender.send(message);
        })));
        let stopped = run_on_import_thread(|| -> u8 { panic!("marmalade") }).await;
        let elsewhere = thread::spawn(|| panic!("a panic elsewhere")).join();
        std::panic::set_hook(usual_hook);
        assert!(stopped.is_err() && elsewhere.is_err());
        let messages: Vec<String> = messages.try_iter().collect();
        assert!(messages.contains(&"a panic elsewhere".to_owned()));
        assert!(!messages.contains(&"marmalade".to_owned()), "{messages:?}");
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
