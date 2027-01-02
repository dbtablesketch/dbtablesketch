//! Steps of the tests of what a model suggests: a question about a diagram with its tools, and the
//! editor that applies a checked suggestion as the app does.

use std::sync::Arc;

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use dbtablesketch_server::features::assistant::provider::ToolCall;
use dbtablesketch_server::features::assistant::schema_for_a_model::{AskedDiagram, RequestMark};
use dbtablesketch_server::features::assistant::suggestion::RefusedPart;
use dbtablesketch_server::features::assistant::tools::{QuestionTools, SUGGEST_CHANGES};
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::features::diagrams::routes::DEFAULT_MAX_DIAGRAM_BYTES;
use serde_json::{Value, json};

use super::FixedClock;

/// The mark of these questions, which the attack fixture has in its texts.
pub const KNOWN_MARK: &str = "0123456789abcdef0123456789abcdef";

pub const ATTACK_DIAGRAM: &str =
    "packages/core-protocol/fixtures/export/for-agents/typed-instructions.dbts.json";

pub const LIBRARY_DIAGRAM: &str =
    "crates/dbtablesketch-server/tests/fixtures/assistant-requests/library.dbts.json";

/// The tools of a question about this document.
pub fn tools_for(document: &Value) -> QuestionTools {
    tools_about(asked(document))
}

/// This document as a question is about it.
pub fn asked(document: &Value) -> AskedDiagram {
    let diagram = read_document(document.to_string().as_bytes())
        .expect("the diagram opens")
        .diagram;
    AskedDiagram {
        diagram,
        revision: 7,
    }
}

pub fn tools_about(asked_diagram: AskedDiagram) -> QuestionTools {
    tools_within(asked_diagram, DEFAULT_MAX_DIAGRAM_BYTES)
}

/// The same on a server that stores diagrams of up to this many bytes.
pub fn tools_within(asked_diagram: AskedDiagram, max_diagram_bytes: usize) -> QuestionTools {
    QuestionTools::new(
        Arc::new(asked_diagram),
        Arc::new(RequestMark::known(KNOWN_MARK)),
        Arc::new(FixedClock::default()),
        Arc::new(ImportPlaces::default()),
        max_diagram_bytes,
    )
}

/// What the model reads after this call.
pub async fn answer_to_call(tools: &mut QuestionTools, name: &str, arguments: &str) -> String {
    let call = ToolCall {
        id: "call-1".to_owned(),
        name: name.to_owned(),
        arguments: arguments.to_owned(),
    };
    let result = tools.answer(&call).await.expect("the server does not fail");
    assert_eq!(result.call_id, "call-1");
    result.content
}

/// What the model reads after it suggested these operations.
pub async fn suggest(tools: &mut QuestionTools, operations: &Value) -> String {
    let patch = json!({ "version": 1, "ops": operations });
    answer_to_call(tools, SUGGEST_CHANGES, &patch.to_string()).await
}

/// The parts that were left out, by their operation and reason.
pub fn left_out(tools: &QuestionTools) -> Vec<(Option<u64>, String)> {
    let parts = tools.suggestion().left_out();
    parts
        .map(|part: &RefusedPart| (part.operation_index, part.reason.clone()))
        .collect()
}

/// The operations of the whole suggestion, `None` when there is none.
pub async fn suggested_operations(tools: &QuestionTools) -> Option<Vec<Value>> {
    let suggestion = tools.suggestion().finish().await;
    suggestion
        .expect("the server does not fail")
        .map(|suggestion| suggestion.operations)
}

/// The JSON between the marks of an answer to the model.
pub fn marked_json(content: &str) -> Value {
    let (_, from_mark) = content
        .split_once(&format!("<<<data {KNOWN_MARK}>>>\n"))
        .unwrap_or_else(|| panic!("no mark in {content}"));
    let (marked, _) = from_mark
        .split_once(&format!("\n<<<end of data {KNOWN_MARK}>>>"))
        .expect("a second mark");
    serde_json::from_str(marked).expect("JSON between the marks")
}

/// A fixed clock and random bytes that count up.
struct CountingEnvironment {
    next_number: u128,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_number += 1;
        let number = self.next_number.to_be_bytes();
        for (byte, number_byte) in bytes.iter_mut().zip(number) {
            *byte = number_byte;
        }
    }
}

/// The document after a person applied the operations of a suggestion: reviewed, then applied with the
/// digest of that review.
pub fn document_after(document: &Value, operations: &[Value]) -> Value {
    documents_applied_and_undone(document, operations).0
}

/// [`document_after`], and the document after one undo.
pub fn documents_applied_and_undone(document: &Value, operations: &[Value]) -> (Value, Value) {
    let mut core = Core::new("0.0.0");
    let mut environment = CountingEnvironment { next_number: 0 };
    let mut send = |request_type: &str, payload: Value| {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let answer = core
            .handle_message(&request, &mut environment)
            .into_iter()
            .find(|message| message["id"] == 1)
            .expect("an answer");
        assert_eq!(answer["ok"], json!(true), "{request_type}: {answer}");
        answer["result"].clone()
    };
    let bytes = Bytes::marker_of(document.to_string().as_bytes());
    send("open", json!({ "bytes": bytes, "format": "dbtablesketch" }));
    let review = send("patch.review", json!({ "ops": operations }));
    send(
        "patch.apply",
        json!({
            "ops": review["ops"],
            "digest": review["digest"],
            "label": "Apply the assistant's changes",
        }),
    );
    let document_of = |written: &Value| -> Value {
        let Bytes(bytes) = Bytes::from_json(&written["bytes"]).expect("the bytes of a file");
        serde_json::from_slice(&bytes).expect("the document is JSON")
    };
    let applied = document_of(&send("serialize", json!({ "format": "dbtablesketch" })));
    send("undo", json!({}));
    let undone = document_of(&send("serialize", json!({ "format": "dbtablesketch" })));
    (applied, undone)
}
