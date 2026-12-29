//! A `Core` of its own for one diagram, driven by the messages the app sends, so that what a program sends
//! is judged by the very code that judges the app's changes. It runs on an import's thread
//! ([`run_on_import_thread`](super::run_on_import_thread)).

use std::sync::Arc;

use dbtablesketch_core::import::LARGEST_IMPORT_BYTES;
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode, PROTOCOL_VERSION};
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

use crate::features::auth::clock::Clock;

/// The grid step the app imports with (CV-14).
pub(crate) const SNAP_STEP: u32 = 12;

/// The server's time and random bytes for a core.
pub(crate) struct ServerEnvironment {
    clock: Arc<dyn Clock>,
    /// The largest document the server stores (SV-05.8).
    max_diagram_bytes: usize,
}

impl CoreEnvironment for ServerEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        let milliseconds = self.clock.now().unix_timestamp_nanos() / 1_000_000;
        u64::try_from(milliseconds).unwrap_or(0)
    }

    /// Without random bytes there are no ids, so the import stops, which fails its request alone.
    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        getrandom::fill(bytes).expect("the system gives random bytes");
    }

    /// As much as the largest diagram and the largest patch have together. No honest patch comes near it,
    /// and one that copies a large table again and again ends before it fills the memory.
    fn most_bytes_added_by_a_patch(&self) -> Option<usize> {
        Some(self.max_diagram_bytes.saturating_add(LARGEST_IMPORT_BYTES))
    }
}

/// A core for one diagram, driven by the messages the app sends.
pub(crate) struct CoreSession {
    core: Core,
    pub(super) environment: ServerEnvironment,
}

impl CoreSession {
    /// A core without a diagram, on a server that stores documents of up to `max_diagram_bytes`.
    pub(crate) fn new(clock: Arc<dyn Clock>, max_diagram_bytes: usize) -> Self {
        Self {
            core: Core::new(dbtablesketch_core::VERSION),
            environment: ServerEnvironment {
                clock,
                max_diagram_bytes,
            },
        }
    }

    /// Sends one request and works until it is answered.
    pub(crate) fn request(
        &mut self,
        request_type: &str,
        payload: Value,
    ) -> Result<Value, CoreFailure> {
        let message =
            json!({ "v": PROTOCOL_VERSION, "id": 1, "type": request_type, "payload": payload });
        let mut messages = self.core.handle_message(&message, &mut self.environment);
        loop {
            // Events have no id, and one request is under way at a time.
            let answer = messages
                .into_iter()
                .find(|message| message.get("id").is_some_and(Value::is_number));
            if let Some(answer) = answer {
                return result_of(answer);
            }
            messages = if self.core.has_pending_work() {
                self.core.run_pending_work(&mut self.environment)
            } else if self.core.is_waiting_for_code() {
                self.core.stop_waiting_for_code(&mut self.environment)
            } else {
                return Err(CoreFailure::new(
                    ErrorCode::Internal,
                    format!("the core never answered {request_type}"),
                ));
            };
        }
    }
}

/// The result in a request's answer, or its failure.
fn result_of(mut answer: Value) -> Result<Value, CoreFailure> {
    if answer["ok"] == Value::Bool(true) {
        return Ok(answer["result"].take());
    }
    Err(
        serde_json::from_value(answer["error"].take()).unwrap_or_else(|_| {
            CoreFailure::new(ErrorCode::Internal, "the core failed without saying why")
        }),
    )
}
