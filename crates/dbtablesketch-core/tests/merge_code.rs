//! The text of code mode in a merge (PG-19.9, CM-03.7), on the texts of
//! `packages/core-protocol/fixtures/merge/code/`, which have comments above, beside and between what they
//! say: a text that somebody wrote stays byte for byte but for what the merge changes in it.

use std::fs;

use dbtablesketch_core::file_format::{read_document, write_document};
use dbtablesketch_core::model::Diagram;
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

mod merge_cases;

use merge_cases::fixtures_folder;

/// A clock that stands still and ids that no other writer makes.
struct WriterEnvironment {
    writer: u8,
    count: u32,
}

impl CoreEnvironment for WriterEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_798_761_600_000
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.count += 1;
        let number = self.count.to_be_bytes();
        bytes.fill(self.writer);
        for (byte, number) in bytes.iter_mut().rev().zip(number.iter().rev()) {
            *byte = *number;
        }
    }
}

/// Somebody with the diagram open.
struct Writer {
    core: Core,
    environment: WriterEnvironment,
    messages: Vec<Value>,
}

impl Writer {
    fn open(writer: u8, document: &Diagram) -> Self {
        let mut opened = Self {
            core: Core::new("0.0.0"),
            environment: WriterEnvironment { writer, count: 0 },
            messages: Vec::new(),
        };
        opened.call("open", json!({ "bytes": bytes_of(document) }));
        opened
    }

    /// The answer to a request once everything that it started is done.
    fn ask(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let mut messages = self.core.handle_message(&request, &mut self.environment);
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        let answer = messages.iter().find(|message| message["ok"].is_boolean());
        let answer = answer.expect("an answer").clone();
        self.messages = messages;
        answer
    }

    fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let answer = self.ask(request_type, payload);
        assert_eq!(answer["ok"], true, "{request_type}: {answer}");
        answer["result"].clone()
    }

    /// Types `text` in the place of the whole code, and gives the errors in it.
    fn write(&mut self, text: &str) -> Value {
        let shown = self.call("dbml.get", json!({}));
        let length = shown["text"]
            .as_str()
            .expect("a text")
            .encode_utf16()
            .count();
        let edit = json!({
            "changes": [{ "from": 0, "to": length, "insert": text }],
            "editor_revision": shown["text_revision"],
        });
        self.call("dbml.edit", edit)["errors"].clone()
    }

    fn apply(&mut self, operation: Value) {
        let payload = json!({ "label": "Change", "merge_key": null, "ops": [operation] });
        self.call("apply", payload);
    }

    /// The document as Save writes it, its text up to date.
    fn saved(&mut self) -> Diagram {
        let saved = self.call("serialize", json!({ "format": "dbtablesketch" }));
        let bytes: Bytes = serde_json::from_value(saved["bytes"].clone()).expect("bytes");
        read_document(&bytes.0).expect("a file").diagram
    }

    fn text(&mut self) -> String {
        self.saved().dbml_text.expect("a text")
    }

    /// Merges without a question, and gives whether the other text is left out.
    fn merge(&mut self, base: &Diagram, other: &Diagram) -> bool {
        let mut payload = json!({ "base": bytes_of(base), "other": bytes_of(other) });
        let review = self.call("merge.review", payload.clone());
        assert_eq!(review["conflicts"], json!([]));
        payload["choices"] = json!({});
        payload["label"] = "Merge changes".into();
        self.call("merge.apply", payload);
        review["other_text_changed"] == true
    }

    /// Fails when code mode, opened now, writes the text again or finds something wrong in it.
    fn require_text_is_the_diagram(&mut self) {
        let document = self.saved();
        let mut reader = Self::open(9, &document);
        let shown = reader.call("dbml.get", json!({}));
        let mut told = reader.messages.iter();
        let is_rewritten = told.any(|message| message["event"] == "dbml.rewritten");
        assert!(!is_rewritten, "{}", shown["text"]);
        assert_eq!(shown["text"], json!(document.dbml_text));
        assert_eq!(shown["errors"].as_array().map_or(0, Vec::len), 0, "{shown}");
    }
}

fn bytes_of(document: &Diagram) -> Value {
    Bytes(write_document(document).into_bytes()).into_json()
}

fn read_text(name: &str) -> String {
    let path = fixtures_folder().join("code").join(name);
    fs::read_to_string(path).expect("a text of the fixtures")
}

/// The shop as its text says it.
fn shop() -> Diagram {
    let blank = json!({ "name": "Shop", "dialect": "postgresql" });
    let mut writer = Writer {
        core: Core::new("0.0.0"),
        environment: WriterEnvironment {
            writer: 1,
            count: 0,
        },
        messages: Vec::new(),
    };
    writer.call("new", blank);
    assert_eq!(writer.write(&read_text("base.dbml")), json!([]));
    writer.saved()
}

/// The shop after somebody wrote this text.
fn written(writer: u8, base: &Diagram, text: &str) -> Diagram {
    let mut writer = Writer::open(writer, base);
    assert_eq!(writer.write(text), json!([]));
    writer.saved()
}

fn without_text(document: &Diagram) -> Diagram {
    let mut document = document.clone();
    document.dbml_text = None;
    document
}

fn id_of_table(document: &Diagram, name: &str) -> String {
    let mut tables = document.schema.tables.iter();
    let table = tables.find(|table| table.name == name);
    table.expect("the table").id.clone()
}

fn add_email(document: &Diagram) -> Value {
    json!({ "op": "column.add", "table_id": id_of_table(document, "customers"), "index": 2,
        "column": { "id": "01a2291d-7571-7000-8000-000000000001", "name": "email",
            "type": { "name": "text", "params": [], "array_dims": 0 } } })
}

// AC: PG-19.4, PG-19.9
#[test]
fn with_nothing_changed_here_the_other_text_comes_byte_for_byte() {
    let base = shop();
    let text = read_text("other.dbml");
    let other = written(3, &base, &text);
    let mut writer = Writer::open(2, &base);
    assert!(!writer.merge(&base, &other));
    let mut merged = writer.saved();
    merged.meta = other.meta.clone();
    assert_eq!(write_document(&merged), write_document(&other));
    writer.require_text_is_the_diagram();
    writer.call("undo", json!({}));
    assert_eq!(writer.text(), read_text("base.dbml"));
}

// AC: PG-19.9
#[test]
fn with_both_texts_changed_mine_stays_and_gets_the_merged_changes() {
    let base = shop();
    let other = written(3, &base, &read_text("other.dbml"));
    let mine = written(2, &base, &read_text("mine.dbml"));
    for is_shown in [false, true] {
        let mut writer = Writer::open(2, &mine);
        if is_shown {
            writer.call("dbml.get", json!({}));
        }
        assert!(
            writer.merge(&base, &other),
            "the other comments are left out"
        );
        assert_eq!(writer.text(), read_text("mine-merged.dbml"));
        writer.require_text_is_the_diagram();
        writer.call("undo", json!({}));
        assert_eq!(writer.text(), read_text("mine.dbml"));
        writer.call("redo", json!({}));
        assert_eq!(writer.text(), read_text("mine-merged.dbml"));
    }
}

// AC: PG-19.9
#[test]
fn a_text_that_only_i_changed_gets_what_the_other_side_drew() {
    // The other app keeps no text, or has the text of the base and a change that it does not say yet.
    let base = shop();
    let mine = written(2, &base, &read_text("mine.dbml"));
    let drawn = without_text(&written(3, &base, &read_text("other.dbml")));
    let mut behind = drawn.clone();
    behind.dbml_text = base.dbml_text.clone();
    for (base, other) in [(without_text(&base), drawn), (base.clone(), behind)] {
        let mut writer = Writer::open(2, &mine);
        assert!(!writer.merge(&base, &other));
        assert_eq!(writer.text(), read_text("mine-merged.dbml"));
        writer.require_text_is_the_diagram();
    }
}

// AC: PG-19.9
#[test]
fn a_text_that_only_the_other_changed_gets_what_i_drew() {
    // Mine has no text yet, and a column that the other text does not say.
    let base = shop();
    let other = written(3, &base, &read_text("other.dbml"));
    for is_shown in [false, true] {
        let mut writer = Writer::open(2, &without_text(&base));
        writer.apply(add_email(&base));
        if is_shown {
            writer.call("dbml.get", json!({}));
        }
        let before = writer.saved();
        assert!(!writer.merge(&without_text(&base), &other));
        assert_eq!(writer.text(), read_text("other-merged.dbml"));
        writer.require_text_is_the_diagram();
        writer.call("undo", json!({}));
        let undone = writer.saved();
        assert_eq!(undone.schema, before.schema);
        assert_eq!(undone.layout, before.layout);
    }
}

// AC: PG-19.9
#[test]
fn no_text_stays_no_text() {
    let base = without_text(&shop());
    let other = without_text(&written(3, &base, &read_text("other.dbml")));
    let mut writer = Writer::open(2, &base);
    writer.apply(add_email(&base));
    assert!(!writer.merge(&base, &other));
    let merged = writer.saved();
    assert_eq!(merged.dbml_text, None);
    assert_eq!(merged.schema.tables.len(), 3);
    assert_eq!(merged.schema.tables[0].columns.len(), 3);
}

/// Fails when the merge is not refused for the errors in the code, or changes something.
fn require_refused(writer: &mut Writer, payload: &Value, side_with_errors: &str) {
    let before = writer.saved();
    for request_type in ["merge.review", "merge.apply"] {
        let error = &writer.ask(request_type, payload.clone())["error"];
        assert_eq!(error["code"], "merge_refused", "{request_type}: {error}");
        assert_eq!(error["details"]["reason"], "code_has_errors");
        assert_eq!(error["details"]["side"], side_with_errors);
        let mut told = writer.messages.iter();
        assert!(!told.any(|message| message["event"] == "changed"));
    }
    assert_eq!(writer.saved(), before);
}

// AC: PG-19.9
#[test]
fn a_text_with_an_error_is_never_replaced() {
    let base = shop();
    let other = written(3, &base, &read_text("other.dbml"));
    let unfinished = read_text("unfinished.dbml");
    let mut writer = Writer::open(2, &base);
    assert_ne!(writer.write(&unfinished), json!([]));
    assert!(writer.merge(&base, &other));
    let merged = writer.saved();
    assert_eq!(merged.schema.tables.len(), 3);
    let text = merged.dbml_text.expect("a text");
    let (_, half_table) = unfinished.split_once("// Mine: not").expect("it");
    assert!(text.ends_with(half_table), "{text}");
    // Finished later, the text and the diagram have both.
    let finished_text = format!("{}]\n}}\n", text.trim_end());
    assert_eq!(writer.write(&finished_text), json!([]));
    let finished = writer.saved();
    assert_eq!(finished.schema.tables.len(), 4);
    assert_eq!(finished.dbml_text, Some(finished_text));
    writer.require_text_is_the_diagram();
}

// AC: PG-19.8, PG-19.9
#[test]
fn a_file_whose_text_was_never_readable_takes_no_change_that_the_text_would_undo() {
    let base = shop();
    let other = written(3, &base, &read_text("other.dbml"));
    let mut moved = base.clone();
    let table_id = id_of_table(&base, "orders");
    let place = moved.layout.tables.get_mut(&table_id).expect("a place");
    place.x += 500.0;
    let mine = {
        let mut writer = Writer::open(2, &base);
        writer.write(&read_text("unfinished.dbml"));
        writer.saved()
    };
    for is_shown in [false, true] {
        let mut writer = Writer::open(2, &mine);
        if is_shown {
            writer.call("dbml.get", json!({}));
        }
        let payload = json!({ "base": bytes_of(&base), "other": bytes_of(&other),
            "choices": {}, "label": "Merge changes" });
        require_refused(&mut writer, &payload, "mine");
        // A place is nothing that a text says.
        assert!(!writer.merge(&base, &moved));
        let merged = writer.saved();
        assert_eq!(merged.layout, moved.layout);
        assert_eq!(merged.dbml_text, mine.dbml_text);
        // Mended, the text takes it in.
        assert_eq!(writer.write(&read_text("mine.dbml")), json!([]));
        writer.call("merge.review", payload);
    }
}

/// A side that keeps an unfinished text, on a base without one.
fn with_unfinished_text(base: &Diagram) -> Diagram {
    let mut writer = Writer::open(3, base);
    assert_ne!(writer.write(&read_text("unfinished.dbml")), json!([]));
    writer.saved()
}

fn add_suppliers() -> Value {
    json!({ "op": "table.add", "table": { "id": "01a2291d-7571-7000-8000-000000000002",
        "name": "suppliers", "columns": [{ "id": "01a2291d-7571-7000-8000-000000000003",
            "name": "id", "type": { "name": "int", "params": [], "array_dims": 0 } }] },
        "position": { "x": 900, "y": 0 } })
}

fn has_suppliers(document: &Diagram) -> bool {
    let mut tables = document.schema.tables.iter();
    tables.any(|table| table.name == "suppliers")
}

// AC: PG-19.8, PG-19.9
#[test]
fn another_text_with_errors_is_not_taken_over_what_i_drew() {
    let base = without_text(&shop());
    let other = with_unfinished_text(&base);
    let payload = json!({ "base": bytes_of(&base), "other": bytes_of(&other),
        "choices": {}, "label": "Merge changes" });
    for is_shown in [false, true] {
        let mut writer = Writer::open(2, &base);
        writer.apply(add_suppliers());
        if is_shown {
            writer.call("dbml.get", json!({}));
        }
        require_refused(&mut writer, &payload, "other");
        // Asked again, what is known of the text is enough.
        require_refused(&mut writer, &payload, "other");
        let text = writer.call("dbml.get", json!({}))["text"].to_string();
        assert!(text.contains("suppliers"), "{text}");
        // Once the other side has mended its text, both are in the diagram and in the text.
        let mended = written(3, &other, &read_text("other.dbml"));
        assert!(!writer.merge(&base, &mended));
        let merged = writer.saved();
        assert!(has_suppliers(&merged));
        assert_eq!(merged.schema.tables.len(), 4);
        writer.require_text_is_the_diagram();
    }
}

// AC: PG-19.8, PG-19.9
#[test]
fn another_text_with_errors_would_delete_what_i_drew_once_it_is_mended() {
    // The document that the merge refuses to make: my table beside the other's unfinished text.
    let base = without_text(&shop());
    let mut writer = Writer::open(2, &base);
    writer.apply(add_suppliers());
    let mut not_made = writer.saved();
    not_made.dbml_text = with_unfinished_text(&base).dbml_text;
    let mut writer = Writer::open(2, &not_made);
    assert!(has_suppliers(&writer.saved()));
    assert_eq!(writer.write(&read_text("other.dbml")), json!([]));
    assert!(!has_suppliers(&writer.saved()));
}

// AC: PG-19.4, PG-19.9
#[test]
fn another_text_with_errors_is_taken_where_i_drew_nothing() {
    let base = without_text(&shop());
    let other = with_unfinished_text(&base);
    let mut moved = base.clone();
    let table_id = id_of_table(&base, "orders");
    moved.layout.tables.get_mut(&table_id).expect("a place").x += 500.0;
    for mine in [&base, &moved] {
        let mut writer = Writer::open(2, mine);
        assert!(!writer.merge(&base, &other));
        let merged = writer.saved();
        assert_eq!(merged.dbml_text, other.dbml_text);
        assert_eq!(merged.layout, mine.layout);
    }
}

// AC: PG-19.9
#[test]
fn a_merge_goes_on_when_nobody_reads_the_other_text() {
    let base = without_text(&shop());
    let files = json!({ "base": bytes_of(&base), "other": bytes_of(&with_unfinished_text(&base)) });
    let mut writer = Writer::open(2, &base);
    writer.apply(add_suppliers());
    let request = json!({ "v": 1, "id": 7, "type": "merge.review", "payload": files });
    let core = &mut writer.core;
    let waiting = core.handle_message(&request, &mut writer.environment);
    assert!(waiting.iter().all(|message| message["id"] != 7));
    assert!(core.is_waiting_for_code());
    let answers = core.stop_waiting_for_code(&mut writer.environment);
    let answer = answers.iter().find(|message| message["id"] == 7);
    assert_eq!(answer.expect("an answer")["ok"], true);
    assert!(!core.is_waiting_for_code());
}

// AC: PG-19.9, CM-13.4
#[test]
fn another_place_for_relationships_waits_until_the_errors_are_fixed() {
    let base = shop();
    let mut other = base.clone();
    other.settings.code_relationships =
        serde_json::from_value(json!("in_column")).expect("a choice");
    let mut writer = Writer::open(2, &base);
    assert_ne!(writer.write(&read_text("unfinished.dbml")), json!([]));
    let payload = json!({ "base": bytes_of(&base), "other": bytes_of(&other),
        "choices": {}, "label": "Merge changes" });
    require_refused(&mut writer, &payload, "mine");
    assert_eq!(writer.write(&read_text("mine.dbml")), json!([]));
    writer.call("merge.apply", payload);
    let line = "customer_id int [ref: > customers.id]";
    let text = writer.text();
    assert!(
        text.contains(line) && text.contains("// Mine: ask"),
        "{text}"
    );
    writer.require_text_is_the_diagram();
}

// AC: PG-19.9
#[test]
fn what_was_typed_is_read_before_the_merge() {
    let base = shop();
    let other = written(3, &base, &read_text("other.dbml"));
    let mut writer = Writer::open(2, &base);
    let shown = writer.call("dbml.get", json!({}));
    let text = shown["text"].as_str().expect("a text");
    let at = text.find("  total int").expect("the column") + "  total ".len();
    let edit = json!({ "changes": [{ "from": at, "to": at + 3, "insert": "text" }],
        "editor_revision": shown["text_revision"] });
    let files = json!({ "base": bytes_of(&base), "other": bytes_of(&other) });
    let mut messages = Vec::new();
    for (id, request_type, payload) in [(1, "dbml.edit", edit), (2, "merge.review", files)] {
        let request = json!({ "v": 1, "id": id, "type": request_type, "payload": payload });
        messages.extend(
            writer
                .core
                .handle_message(&request, &mut writer.environment),
        );
    }
    while writer.core.has_pending_work() {
        messages.extend(writer.core.run_pending_work(&mut writer.environment));
    }
    let review = messages.iter().find(|message| message["id"] == 2);
    let review = review.expect("an answer");
    assert_eq!(
        review["result"]["conflicts"][0]["field"], "type",
        "{review}"
    );
}
