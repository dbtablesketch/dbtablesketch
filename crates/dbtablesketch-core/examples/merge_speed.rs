//! What a merge of two versions of a diagram of 2,000 tables costs (PG-19.9): the review and the apply,
//! with a few changes on each side, with hundreds, and with a question about each of 400 tables:
//!
//! ```text
//! cargo run --release -p dbtablesketch-core --example merge_speed
//! ```

use std::time::Instant;

use dbtablesketch_core::file_format::write_document;
use dbtablesketch_core::model::Diagram;
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use large_diagram::{TABLE_COUNT, large_diagram};
use serde_json::{Map, Value, json};

mod large_diagram;

const RUN_COUNT: usize = 3;

/// A stopped clock; a merge makes no ids.
struct StoppedEnvironment;

impl CoreEnvironment for StoppedEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_798_761_600_000
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(0);
    }
}

fn send(core: &mut Core, request_type: &str, payload: Value) -> Value {
    let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
    let mut messages = core.handle_message(&request, &mut StoppedEnvironment);
    let answer = messages.pop().expect("an answer");
    assert_eq!(answer["ok"], true, "{}", answer["error"]);
    answer["result"].clone()
}

fn bytes_of(document: &Diagram) -> Value {
    Bytes(write_document(document).into_bytes()).into_json()
}

/// The diagram with a new name for a column of `count` tables, the first at `start`.
fn with_renamed_columns(base: &Diagram, count: usize, start: usize, name: &str) -> Diagram {
    let mut document = base.clone();
    for number in 0..count {
        let position = (start + number * TABLE_COUNT / count) % TABLE_COUNT;
        document.schema.tables[position].columns[5].name = format!("{name}_{number}");
    }
    document
}

/// The diagram without `count` of its tables and their relationships.
fn with_deleted_tables(base: &Diagram, count: usize) -> Diagram {
    let mut document = base.clone();
    let is_deleted = |id: &str| {
        let number = id.strip_prefix("table-").and_then(|id| id.parse().ok());
        number.is_some_and(|number: usize| number.is_multiple_of(TABLE_COUNT / count))
    };
    let schema = &mut document.schema;
    schema.tables.retain(|table| !is_deleted(&table.id));
    schema
        .relationships
        .retain(|line| !is_deleted(&line.from.table_id) && !is_deleted(&line.to.table_id));
    let tables = &mut document.layout.tables;
    tables.retain(|id, _| !is_deleted(id));
    document
}

fn measure(name: &str, base: &Diagram, mine: &Diagram, other: &Diagram) {
    let mut core = Core::new("0.0.0");
    send(&mut core, "open", json!({ "bytes": bytes_of(mine) }));
    let mut files = json!({ "base": bytes_of(base), "other": bytes_of(other) });
    let mut times = [Vec::new(), Vec::new()];
    let mut question_count = 0;
    for _ in 0..RUN_COUNT {
        let start = Instant::now();
        let review = send(&mut core, "merge.review", files.clone());
        times[0].push(start.elapsed().as_secs_f64() * 1_000.0);
        let conflicts = review["conflicts"].as_array().expect("a list");
        question_count = conflicts.len();
        let keys = conflicts.iter().map(|conflict| &conflict["key"]);
        let choices: Map<String, Value> = keys
            .map(|key| (key.as_str().expect("a key").to_owned(), "other".into()))
            .collect();
        files["choices"] = choices.into();
        files["label"] = "Merge changes".into();
        let start = Instant::now();
        send(&mut core, "merge.apply", files.clone());
        times[1].push(start.elapsed().as_secs_f64() * 1_000.0);
        send(&mut core, "undo", json!({}));
    }
    let [review, apply] = times.map(|mut times| {
        times.sort_by(f64::total_cmp);
        times[RUN_COUNT / 2]
    });
    println!(
        "{name:<26} {question_count:>4} questions, review {review:>7.1} ms, apply {apply:>7.1} ms"
    );
}

fn main() {
    let base = large_diagram();
    let renamed = |count, start, name| with_renamed_columns(&base, count, start, name);
    println!("{TABLE_COUNT} tables");
    measure("nothing changed", &base, &base, &base);
    measure(
        "5 changes each",
        &base,
        &renamed(5, 0, "mine"),
        &renamed(5, 1, "other"),
    );
    measure(
        "400 changes each",
        &base,
        &renamed(400, 0, "mine"),
        &renamed(400, 1, "other"),
    );
    measure(
        "400 names of both",
        &base,
        &renamed(400, 0, "mine"),
        &renamed(400, 0, "other"),
    );
    let deleted = with_deleted_tables(&base, 400);
    measure(
        "400 tables deleted",
        &base,
        &renamed(400, 0, "mine"),
        &deleted,
    );
    measure(
        "every name of both",
        &base,
        &renamed(2_000, 0, "mine"),
        &renamed(2_000, 0, "other"),
    );
}
