//! Editors and a server without a network for the tests: every message is a text that the test
//! hands on when it wants to, so it decides what meets what.

use std::collections::{HashMap, VecDeque};
use std::ops::Range;

use serde_json::{Value, json};

#[cfg(feature = "dbml-import")]
use super::{BatchFailure, CreatedObject, EarlierCode, OwnWaiting, TypedBatch};
use super::{EarlierBatch, LiveBatch, LiveDocument, RunBatch, find_reason, find_replaced};
use crate::Core;
use crate::code_mode::TextEdit;
#[cfg(feature = "dbml-import")]
use crate::code_mode::{CodeReader, OutsideCodeReading};
use crate::core::CoreEnvironment;
use crate::file_format::write_compact_json;
use crate::model::Diagram;
use crate::protocol::{CoreFailure, TextChange};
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
    /// What it was told of values that a batch took the place of.
    pub(super) told: Vec<Value>,
    /// The code as the person has it on screen, once [`Editor::open_code`] asked for it.
    pub(super) code: Option<CodeOnScreen>,
    /// The worker that reads the code, beside the core.
    #[cfg(feature = "dbml-import")]
    reader: CodeReader,
    /// What the worker reads now.
    #[cfg(feature = "dbml-import")]
    reading: Option<OutsideCodeReading>,
}

/// The code in an editor, which changes by what is typed and by `dbml.edits` alone.
pub(super) struct CodeOnScreen {
    pub(super) text: String,
    revision: u64,
}

impl CodeOnScreen {
    fn change(&mut self, changes: &[TextChange]) {
        let edit = TextEdit::from_changes(&self.text, changes).expect("the changes fit");
        self.text = edit.apply(&self.text);
        self.revision += 1;
    }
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
            told: Vec::new(),
            code: None,
            #[cfg(feature = "dbml-import")]
            reader: CodeReader::new(),
            #[cfg(feature = "dbml-import")]
            reading: None,
        }
    }

    /// Sends a request and gives its result or its error.
    pub(super) fn send(&mut self, request_type: &str, payload: Value) -> Result<Value, Value> {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        self.events = self.core.handle_message(&request, &mut self.environment);
        let answer = self.events.pop().expect("an answer");
        let events = std::mem::take(&mut self.events);
        self.take_events(&events);
        self.events = events;
        if answer["ok"] == true {
            Ok(answer["result"].clone())
        } else {
            Err(answer["error"].clone())
        }
    }

    fn take_events(&mut self, events: &[Value]) {
        for event in events {
            let payload = &event["payload"];
            if event["event"] == "live.send" {
                self.sent.push_back(payload["message"].to_string());
            }
            if let (true, Some(code)) = (event["event"] == "dbml.edits", &mut self.code) {
                let changes: Vec<TextChange> =
                    serde_json::from_value(payload["changes"].clone()).expect("changes");
                code.change(&changes);
                assert_eq!(payload["text_revision"], code.revision);
            }
        }
    }

    /// Lets the core do what is under way, such as reading code. Gives the messages.
    pub(super) fn finish(&mut self) -> Vec<Value> {
        let mut messages = Vec::new();
        for _ in 0..1_000 {
            #[cfg(feature = "dbml-import")]
            self.answer_reading();
            if !self.core.has_pending_work() {
                self.take_events(&messages);
                return messages;
            }
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        panic!("the core never has nothing to do");
    }

    /// Hands the next text that is to be read to the worker, which takes until [`Editor::finish`].
    #[cfg(feature = "dbml-import")]
    pub(super) fn start_reading(&mut self) {
        let state = self.core.state_for_tests();
        if let Some(reading) = state.next_code_reading() {
            // The core dropped the one before it.
            self.reading = Some(reading);
        }
    }

    /// Lets the worker read what it has, or else what is next.
    #[cfg(feature = "dbml-import")]
    fn answer_reading(&mut self) {
        self.start_reading();
        let Some(reading) = self.reading.take() else {
            return;
        };
        let environment = &mut self.environment;
        let (reading_id, schema) = (reading.request.reading_id, reading.schema_json.as_deref());
        let answer = self
            .reader
            .read(reading.request, &reading.text, schema, &mut || {
                environment.new_id()
            });
        let state = self.core.state_for_tests();
        state.code.receive_answer(reading_id, answer);
    }

    /// Whether the text of a diagram that keeps none is about to be written again.
    pub(super) fn is_text_due(&mut self) -> bool {
        self.core.state_for_tests().is_written_text_due()
    }

    /// Whether some of the code on screen is in no batch.
    pub(super) fn has_unsent_code(&mut self) -> bool {
        let state = self.core.state_for_tests();
        !state.code.unsent_code().is_empty()
    }

    /// Changes the code back to what it is without the unsent part, as a person does who gives up.
    pub(super) fn take_unsent_code_away(&mut self) {
        let unsent = self.core.state_for_tests().code.unsent_code();
        let changes = unsent.taken_back().to_changes(self.code());
        self.send_changes(&changes);
    }

    /// Sends a request that is answered once the code was read, and gives every message.
    fn ask(&mut self, request_type: &str, payload: &Value) -> Vec<Value> {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let mut messages = self.core.handle_message(&request, &mut self.environment);
        self.take_events(&messages);
        messages.extend(self.finish());
        self.events.clone_from(&messages);
        messages
    }

    pub(super) fn open_code(&mut self) {
        let messages = self.ask("dbml.get", &json!({}));
        let answer = messages.iter().find(|message| message["ok"] == true);
        let answer = &answer.expect("an answer")["result"];
        self.code = Some(CodeOnScreen {
            text: answer["text"].as_str().expect("a text").to_string(),
            revision: answer["text_revision"].as_u64().expect("a revision"),
        });
    }

    pub(super) fn code(&self) -> &str {
        &self.code.as_ref().expect("open code").text
    }

    /// Puts other text in these places of the code, given in bytes and in text order. It is not read
    /// yet.
    pub(super) fn type_in_places(&mut self, edits: &[(Range<usize>, String)]) {
        let text = self.code();
        let units = |text: &str| u32::try_from(text.encode_utf16().count()).expect("a short text");
        let changes = edits.iter().map(|(place, insert)| {
            let from = units(&text[..place.start]);
            TextChange {
                from,
                to: from + units(&text[place.clone()]),
                insert: insert.clone(),
            }
        });
        let changes: Vec<TextChange> = changes.collect();
        self.send_changes(&changes);
    }

    /// Changes the code on screen and tells the core, which reads nothing yet.
    fn send_changes(&mut self, changes: &[TextChange]) {
        let code = self.code.as_mut().expect("open code");
        let payload = json!({ "changes": changes, "editor_revision": code.revision });
        code.change(changes);
        let request = json!({ "v": 1, "id": 1, "type": "dbml.edit", "payload": payload });
        let messages = self.core.handle_message(&request, &mut self.environment);
        assert!(
            !messages.iter().any(|message| message["ok"] == false),
            "{messages:?}"
        );
        self.take_events(&messages);
    }

    /// Changes the code on screen and gives the request for it.
    fn edit_payload(&mut self, old: &str, new: &str) -> Value {
        let code = self.code.as_mut().expect("open code");
        let start = match old {
            "" => code.text.len(),
            old => {
                assert_eq!(
                    code.text.matches(old).count(),
                    1,
                    "{old:?} in {}",
                    code.text
                );
                code.text.find(old).expect("the old text")
            }
        };
        let units = |text: &str| u32::try_from(text.encode_utf16().count()).expect("a short text");
        let from = units(&code.text[..start]);
        let change = TextChange {
            from,
            to: from + units(old),
            insert: new.to_string(),
        };
        let payload = json!({ "changes": [change], "editor_revision": code.revision });
        code.change(&[change]);
        payload
    }

    /// Types `new` in the place of the only `old` in the code; an empty `old` is the end.
    pub(super) fn type_over(&mut self, old: &str, new: &str) {
        let payload = self.edit_payload(old, new);
        let messages = self.ask("dbml.edit", &payload);
        let is_failure = |message: &Value| message["ok"] == false;
        assert!(!messages.iter().any(is_failure), "{messages:?}");
    }

    /// [`Editor::type_over`] whose code is not read yet.
    pub(super) fn start_typing(&mut self, old: &str, new: &str) {
        let payload = self.edit_payload(old, new);
        let request = json!({ "v": 1, "id": 1, "type": "dbml.edit", "payload": payload });
        let messages = self.core.handle_message(&request, &mut self.environment);
        self.take_events(&messages);
    }

    /// Whether the core would have the code read outside.
    pub(super) fn wants_reading(&mut self) -> bool {
        self.core.state_for_tests().next_code_reading().is_some()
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
        let replaced = answer["replaced"].as_array().into_iter().flatten();
        self.told.extend(replaced.cloned());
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
    /// The id of each of them and what it did to the text.
    earlier_code: Vec<(String, Option<Vec<TextChange>>)>,
    clock: u64,
    created_id_count: usize,
    /// The names of the operations that ran.
    pub(super) operation_names: Vec<String>,
}

impl Server {
    pub(super) fn new(diagram: Diagram) -> Self {
        let first_revision = 7;
        #[cfg_attr(not(feature = "dbml-import"), expect(unused_mut))]
        let mut document = LiveDocument::new(diagram, first_revision);
        #[cfg(feature = "dbml-import")]
        document
            .follow_code(&mut || "not kept".to_string())
            .expect("the text is read");
        Self {
            document,
            first_revision,
            batches: Vec::new(),
            answers: HashMap::new(),
            earlier: Vec::new(),
            earlier_code: Vec::new(),
            clock: 1_798_400_000_000,
            created_id_count: 0,
            operation_names: Vec::new(),
        }
    }

    /// The batches after `revision`, as somebody who comes back gets them.
    pub(super) fn batches_after(&self, revision: u64) -> &[String] {
        &self.batches[(revision - self.first_revision) as usize..]
    }

    /// Every batch, as everybody got it.
    pub(super) fn batches(&self) -> &[String] {
        &self.batches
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
        #[cfg(feature = "dbml-import")]
        if batch.get("code_changes").is_some() {
            return self.accept_code(user_id, &batch, base_revision);
        }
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
        self.finish(
            user_id,
            batch_id,
            run,
            &batch["operations"],
            &json!(replaced),
        )
    }

    /// Keeps a batch that ran and tells everybody.
    fn finish(
        &mut self,
        user_id: &str,
        batch_id: &str,
        run: RunBatch,
        operations: &Value,
        replaced: &Value,
    ) -> Answer {
        let message = json!({
            "type": "batch", "revision": run.revision, "batch_id": batch_id,
            "connection_id": "connection", "user_id": user_id,
            "operations": operations, "schema_change": run.schema_change,
            "code_changes": run.code_changes, "created_ids": run.created_ids,
            "is_code_written_again": run.is_code_written_again,
            "updated_at": run.updated_at, "replaced": replaced,
        })
        .to_string();
        self.earlier.push(EarlierBatch {
            revision: run.revision,
            user_id: Some(user_id.to_string()),
            written: run.written,
        });
        let code = (batch_id.to_string(), run.code_changes);
        self.earlier_code.push(code);
        self.batches.push(message.clone());
        self.answers.insert(batch_id.to_string(), message.clone());
        Answer::Everybody(message)
    }

    /// Runs a batch of typed code.
    #[cfg(feature = "dbml-import")]
    fn accept_code(&mut self, user_id: &str, batch: &Value, base_revision: u64) -> Answer {
        fn list<Item: serde::de::DeserializeOwned>(value: &Value) -> Vec<Item> {
            serde_json::from_value(value.clone()).expect("a list")
        }
        let batch_id = batch["batch_id"].as_str().expect("an id");
        let code_changes: Vec<TextChange> = list(&batch["code_changes"]);
        let own_waiting: Vec<OwnWaiting> = list(&batch["own_waiting"]);
        let created_objects: Vec<CreatedObject> = list(&batch["created_objects"]);
        let earlier = self.earlier.iter().zip(&self.earlier_code);
        let earlier: Vec<EarlierCode<'_>> = earlier
            .filter(|(batch, _)| batch.revision > base_revision)
            .map(|(batch, (batch_id, code_changes))| EarlierCode {
                batch_id,
                batch,
                code_changes: code_changes.as_deref(),
            })
            .collect();
        self.clock += 13;
        let updated_at = iso_timestamp(self.clock);
        let typed = TypedBatch {
            code_changes: &code_changes,
            own_waiting: &own_waiting,
            created_objects: &created_objects,
            reverts: batch.get("reverts"),
            earlier: &earlier,
            updated_at: &updated_at,
        };
        let created_id_count = &mut self.created_id_count;
        let mut make_id = || {
            *created_id_count += 1;
            format!("server-{created_id_count}")
        };
        match self.document.run_typed(typed, &mut make_id, usize::MAX) {
            Ok(run) => self.finish(user_id, batch_id, run, &Value::Null, &json!([])),
            Err(BatchFailure::CodeConflict(conflict)) => Answer::Sender(
                json!({ "type": "refused", "batch_id": batch_id, "code": "code_conflict",
                    "message": conflict.message, "details": conflict.details() })
                .to_string(),
            ),
            Err(BatchFailure::Core(failure)) => refusal(batch_id, &failure, None),
            Err(BatchFailure::DocumentTooLarge) => unreachable!("there is no limit"),
        }
    }

    /// Refuses the batch for a reason of the server's own.
    pub(super) fn refuse(text: &str) -> Answer {
        let batch: Value = serde_json::from_str(text).expect("a message");
        let message = json!({ "type": "refused", "batch_id": batch["batch_id"],
            "code": "forbidden", "message": "You can view this diagram but not change it" });
        Answer::Sender(message.to_string())
    }

    /// Refuses the code as one whose place it cannot tell, whether it could or not.
    #[cfg(feature = "dbml-import")]
    pub(super) fn refuse_place(text: &str) -> Answer {
        let batch: Value = serde_json::from_str(text).expect("a message");
        let message = json!({ "type": "refused", "batch_id": batch["batch_id"],
            "code": "code_conflict",
            "message": "The code was typed in a text that the server does not have",
            "details": { "diagnostics": [], "can_be_sent_again": true } });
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
