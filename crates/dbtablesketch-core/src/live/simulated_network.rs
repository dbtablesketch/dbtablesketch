//! Editors and a server without a network for the tests: every message is a text that the test
//! hands on when it wants to, so it decides what meets what.

use std::collections::{HashMap, VecDeque};

use serde_json::{Value, json};

use super::{EarlierBatch, LiveBatch, LiveDocument, find_reason, find_replaced};
use crate::Core;
use crate::core::CoreEnvironment;
use crate::file_format::write_compact_json;
use crate::model::Diagram;
use crate::protocol::CoreFailure;
use crate::session::{HistoryStatus, OpenDocument};
use crate::timestamps::iso_timestamp;

/// Numbers that look random and are the same for the same seed.
pub(super) struct Dice {
    state: u64,
}

impl Dice {
    pub(super) fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    pub(super) fn below(&mut self, limit: usize) -> usize {
        self.state = self
            .state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (self.state >> 33) as usize % limit
    }

    /// True once in `count` times.
    pub(super) fn is_one_in(&mut self, count: usize) -> bool {
        self.below(count) == 0
    }
}

/// A clock and random bytes that no other editor has.
pub(super) struct EditorEnvironment {
    now_milliseconds: u64,
    dice: Dice,
}

impl EditorEnvironment {
    pub(super) fn new(seed: u64) -> Self {
        Self {
            // Every editor's clock is wrong in its own way.
            now_milliseconds: 1_798_300_000_000 + seed * 977,
            dice: Dice::new(seed),
        }
    }
}

impl CoreEnvironment for EditorEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        self.now_milliseconds += 1;
        self.now_milliseconds
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        for byte in bytes {
            *byte = self.dice.below(256) as u8;
        }
    }
}

/// A tab with the diagram open and live.
pub(super) struct Editor {
    core: Core,
    environment: EditorEnvironment,
    pub(super) user_id: String,
    /// The revision of the last batch it received.
    pub(super) revision: u64,
    /// What it sent and nobody took yet.
    pub(super) sent: VecDeque<String>,
    /// The events of the last request.
    pub(super) events: Vec<Value>,
}

impl Editor {
    /// An editor whose app has the version `9.9.<seed>`, with the document of `server`.
    pub(super) fn new(user_id: &str, seed: u64, server: &Server) -> Self {
        let mut editor = Self::alone(user_id, seed, server.document.diagram().clone());
        editor.revision = server.document.revision();
        editor.start();
        editor
    }

    /// An editor with this document and no connection.
    pub(super) fn alone(user_id: &str, seed: u64, diagram: Diagram) -> Self {
        let mut core = Core::new(format!("9.9.{seed}"));
        let state = core.state_for_tests();
        state.replace_document(Some(OpenDocument {
            diagram,
            is_read_only: false,
        }));
        state.take_events();
        Self {
            core,
            environment: EditorEnvironment::new(seed),
            user_id: user_id.to_string(),
            revision: 0,
            sent: VecDeque::new(),
            events: Vec::new(),
        }
    }

    /// Sends a request and gives its result or its error.
    pub(super) fn send(&mut self, request_type: &str, payload: Value) -> Result<Value, Value> {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        self.events = self.core.handle_message(&request, &mut self.environment);
        let answer = self.events.pop().expect("an answer");
        for event in &self.events {
            if event["event"] == "live.send" {
                self.sent.push_back(event["payload"]["message"].to_string());
            }
        }
        if answer["ok"] == true {
            Ok(answer["result"].clone())
        } else {
            Err(answer["error"].clone())
        }
    }

    pub(super) fn start(&mut self) {
        let payload = json!({ "revision": self.revision, "access": "edit" });
        self.send("live.start", payload).expect("a live document");
    }

    pub(super) fn try_step(&mut self, operations: &Value) -> Result<Value, Value> {
        let payload = json!({ "label": "Edit", "merge_key": null, "ops": operations });
        self.send("apply", payload)
    }

    pub(super) fn step(&mut self, operations: Value) {
        self.try_step(&operations).expect("the step runs");
    }

    pub(super) fn merged_step(&mut self, operations: Value) {
        let payload = json!({ "label": "Edit", "merge_key": "key", "ops": operations });
        self.send("apply", payload).expect("the step runs");
    }

    /// Takes in a message of the server and gives the own batches that are gone with it.
    pub(super) fn receive(&mut self, message: &str) -> Vec<Value> {
        let message: Value = serde_json::from_str(message).expect("a message");
        let answer = self
            .send("live.receive", json!({ "message": message }))
            .unwrap_or_else(|failure| panic!("{failure}\n{message}"));
        self.revision = answer["revision"].as_u64().expect("a revision");
        answer["not_applied"].as_array().expect("a list").clone()
    }

    /// Imports the SQL as one step and gives the ids it made, in order.
    #[cfg(feature = "import")]
    pub(super) fn import(&mut self, sql: &str, on_conflict: &str) -> Vec<String> {
        let bytes = crate::protocol::Bytes(sql.as_bytes().to_vec()).into_json();
        let payload = json!({ "bytes": bytes, "format": "sql" });
        let request = json!({ "v": 1, "id": 1, "type": "import.parse", "payload": payload });
        let mut messages = self.core.handle_message(&request, &mut self.environment);
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        let parsed = messages.iter().find(|message| message["ok"] == true);
        let import_id = parsed.expect("a parsed import")["result"]["import_id"].clone();
        let payload = json!({ "import_id": import_id, "on_conflict": on_conflict });
        let applied = self.send("import.apply", payload).expect("an import");
        serde_json::from_value(applied["created_ids"].clone()).expect("ids")
    }

    pub(super) fn event(&self, name: &str) -> Option<&Value> {
        let mut events = self.events.iter();
        let event = events.find(|event| event["event"] == name)?;
        Some(&event["payload"])
    }

    pub(super) fn diagram(&mut self) -> Diagram {
        let open = self.core.state_for_tests().open.as_ref();
        open.expect("a diagram").diagram.clone()
    }

    pub(super) fn document_json(&mut self) -> String {
        write_compact_json(&self.diagram())
    }

    pub(super) fn history(&mut self) -> HistoryStatus {
        self.core.state_for_tests().history.status()
    }

    /// Whether there is nothing to save, which is so when the server has every change.
    pub(super) fn is_saved(&mut self) -> bool {
        let state = self.core.state_for_tests();
        state.revision == state.saved_revision
    }
}

/// Who gets the server's answer to a batch.
#[derive(Debug, Clone)]
pub(super) enum Answer {
    Everybody(String),
    Sender(String),
}

impl Answer {
    pub(super) fn text(&self) -> &str {
        match self {
            Self::Everybody(text) | Self::Sender(text) => text,
        }
    }
}

/// The server: one order, and every message it ever sent.
pub(super) struct Server {
    pub(super) document: LiveDocument,
    first_revision: u64,
    /// The `batch` messages, in order.
    batches: Vec<String>,
    /// The message for each batch id that ran.
    answers: HashMap<String, String>,
    earlier: Vec<EarlierBatch>,
    clock: u64,
    created_id_count: usize,
    /// The names of the operations that ran.
    pub(super) operation_names: Vec<String>,
}

impl Server {
    pub(super) fn new(diagram: Diagram) -> Self {
        let first_revision = 7;
        Self {
            document: LiveDocument::new(diagram, first_revision),
            first_revision,
            batches: Vec::new(),
            answers: HashMap::new(),
            earlier: Vec::new(),
            clock: 1_798_400_000_000,
            created_id_count: 0,
            operation_names: Vec::new(),
        }
    }

    /// The batches after `revision`, as somebody who comes back gets them.
    pub(super) fn batches_after(&self, revision: u64) -> &[String] {
        &self.batches[(revision - self.first_revision) as usize..]
    }

    /// How many batches ran.
    pub(super) fn batch_count(&self) -> usize {
        self.batches.len()
    }

    /// Runs the batch of `user_id`, or answers one it knows as it did the first time.
    pub(super) fn accept(&mut self, user_id: &str, text: &str) -> Answer {
        let batch: Value = serde_json::from_str(text).expect("a message");
        let batch_id = batch["batch_id"].as_str().expect("an id");
        if let Some(answer) = self.answers.get(batch_id) {
            return Answer::Sender(answer.clone());
        }
        let base_revision = batch["base_revision"].as_u64().expect("a revision");
        let created_ids: Vec<String> =
            serde_json::from_value(batch["created_ids"].clone()).expect("ids");
        self.clock += 13;
        let updated_at = iso_timestamp(self.clock);
        let live_batch = LiveBatch {
            operations: &batch["operations"],
            created_ids: &created_ids,
            updated_at: &updated_at,
            code_changes: None,
        };
        let created_id_count = &mut self.created_id_count;
        let outcome = self.document.run(live_batch, &mut || {
            *created_id_count += 1;
            format!("server-{created_id_count}")
        });
        let run = match outcome {
            Ok(run) => run,
            Err(failure) => {
                let reason = find_reason(&failure, user_id, base_revision, &self.earlier);
                let reason = reason.and_then(|reason| reason.user_id.as_deref());
                return refusal(batch_id, &failure, reason);
            }
        };
        let replaced = find_replaced(&run.written, user_id, base_revision, &self.earlier);
        let operations = batch["operations"].as_array().into_iter().flatten();
        let names = operations.filter_map(|operation| operation["op"].as_str());
        self.operation_names.extend(names.map(str::to_string));
        let message = json!({
            "type": "batch", "revision": run.revision, "batch_id": batch_id,
            "connection_id": "connection", "user_id": user_id,
            "operations": batch["operations"], "created_ids": run.created_ids,
            "updated_at": run.updated_at, "replaced": replaced,
        })
        .to_string();
        self.earlier.push(EarlierBatch {
            revision: run.revision,
            user_id: Some(user_id.to_string()),
            written: run.written,
        });
        self.batches.push(message.clone());
        self.answers.insert(batch_id.to_string(), message.clone());
        Answer::Everybody(message)
    }

    /// Refuses the batch for a reason of the server's own.
    pub(super) fn refuse(text: &str) -> Answer {
        let batch: Value = serde_json::from_str(text).expect("a message");
        let message = json!({ "type": "refused", "batch_id": batch["batch_id"],
            "code": "forbidden", "message": "You can view this diagram but not change it" });
        Answer::Sender(message.to_string())
    }
}

fn refusal(batch_id: &str, failure: &CoreFailure, reason: Option<&str>) -> Answer {
    let mut message = json!({ "type": "refused", "batch_id": batch_id, "code": failure.code,
        "message": failure.message, "details": failure.details });
    if let Some(user_id) = reason {
        message["details"]["user_id"] = json!(user_id);
    }
    Answer::Sender(message.to_string())
}
