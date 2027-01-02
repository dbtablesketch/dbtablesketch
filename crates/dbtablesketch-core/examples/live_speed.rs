//! What an open diagram of 2,000 tables costs the server (RT-01.9): the time of one batch, of reading
//! and of writing the document, and the memory it takes beside the size of its JSON. Then what a batch
//! of somebody else's costs an editor with 100 batches that wait, on 500 and on 2,000 tables:
//!
//! ```text
//! cargo run --release -p dbtablesketch-core --example live_speed
//! ```

use std::time::Instant;

use dbtablesketch_core::file_format::read_written_document;
use dbtablesketch_core::ids::new_uuid_v7;
use dbtablesketch_core::live::{LiveBatch, LiveDocument, find_replaced};
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use large_diagram::{TABLE_COUNT, diagram_with_tables, large_diagram};
use peak_alloc::PeakAlloc;
use serde_json::{Value, json};

mod large_diagram;

const RUN_COUNT: usize = 100;
/// Open at once for the memory of one.
const OPEN_COUNT: usize = 10;
/// The batches of the editor that the server has not confirmed.
const WAITING_COUNT: usize = 100;

/// Counts every byte the program takes and gives back.
#[global_allocator]
static MEMORY: PeakAlloc = PeakAlloc;

/// Runs a step 100 times and prints its median and its slowest time.
fn measure(step: &str, mut run: impl FnMut(usize)) {
    let mut milliseconds: Vec<f64> = (0..RUN_COUNT)
        .map(|number| {
            let start = Instant::now();
            run(number);
            start.elapsed().as_secs_f64() * 1_000.0
        })
        .collect();
    milliseconds.sort_by(f64::total_cmp);
    println!(
        "{step:<24} {:>8.3} ms, slowest {:>8.3} ms",
        milliseconds[RUN_COUNT / 2],
        milliseconds[RUN_COUNT - 1]
    );
}

/// One batch from its JSON text to the text of the answer's ids and values, as the server runs it.
fn measure_batch(step: &str, document: &mut LiveDocument, operation: impl Fn(usize) -> Value) {
    let texts: Vec<String> = (0..RUN_COUNT)
        .map(|number| json!([operation(number)]).to_string())
        .collect();
    measure(step, |number| {
        let operations: Value = serde_json::from_str(&texts[number]).expect("a list");
        let batch = LiveBatch {
            operations: &operations,
            created_ids: &[],
            updated_at: "2026-12-27T10:00:00.000Z",
            code_changes: None,
        };
        let base_revision = document.revision();
        let run = document
            .run(batch, &mut || unreachable!("no operation here makes ids"))
            .expect("the batch runs");
        assert!(find_replaced(&run.written, "omar", base_revision, &[]).is_empty());
    });
}

fn open_document(text: &str) -> LiveDocument {
    let diagram = read_written_document(text.as_bytes()).expect("the document reads");
    LiveDocument::new(diagram, 0)
}

/// Prints the memory of an open document, and the highest use while one is read.
fn measure_memory(text: &str) {
    let times_json = |bytes: usize| bytes as f64 / text.len() as f64;
    let before = MEMORY.current_usage();
    let documents: Vec<LiveDocument> = (0..OPEN_COUNT).map(|_| open_document(text)).collect();
    let bytes = (MEMORY.current_usage() - before) / documents.len();
    println!(
        "open document: {bytes} bytes of memory, {:.2} times its JSON",
        times_json(bytes)
    );
    drop(documents);

    let before = MEMORY.current_usage();
    MEMORY.reset_peak_usage();
    let document = open_document(text);
    let bytes = MEMORY.peak_usage() - before;
    println!(
        "while it is read: {bytes} bytes at most, {:.2} times its JSON",
        times_json(bytes)
    );
    drop(document);
}

/// A clock and ids that count up.
struct CountingEnvironment {
    count: u64,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        self.count += 1;
        1_798_300_000_000 + self.count
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.count += 1;
        let number = self.count.to_be_bytes();
        for (position, byte) in bytes.iter_mut().enumerate() {
            *byte = number[position % number.len()];
        }
    }
}

/// An editor with a live document.
struct Editor {
    core: Core,
    environment: CountingEnvironment,
}

impl Editor {
    fn new(table_count: usize) -> Self {
        let mut editor = Self {
            core: Core::new("0.0.0"),
            environment: CountingEnvironment { count: 0 },
        };
        let text = LiveDocument::new(diagram_with_tables(table_count), 0).to_json();
        let bytes = Bytes(text.into_bytes()).into_json();
        editor.send("open", json!({ "bytes": bytes, "format": "dbtablesketch" }));
        editor.send("live.start", json!({ "revision": 0, "access": "edit" }));
        editor
    }

    fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let messages = self.core.handle_message(&request, &mut self.environment);
        let answer = messages.last().expect("an answer");
        assert_eq!(answer["ok"], true, "{answer}");
        messages
    }
}

/// One `live.receive` with 100 own batches that wait: first of what somebody else did, then the
/// confirmations of the own ones.
fn measure_receive(table_count: usize) {
    let mut editor = Editor::new(table_count);
    let mut own_batches = Vec::new();
    for number in 0..WAITING_COUNT {
        let table = number * table_count / WAITING_COUNT;
        let operation = match number % 3 {
            0 => json!({ "op": "layout.move",
                "moves": [{ "id": format!("table-{table}"), "x": number, "y": 7 }] }),
            1 => json!({ "op": "column.update", "id": format!("column-{table}-5"),
                "set": { "name": format!("renamed_{number}") } }),
            _ => json!({ "op": "column.add", "table_id": format!("table-{table}"),
                "column": { "id": format!("own-{number}"), "name": "own" } }),
        };
        let payload = json!({ "label": "Edit", "merge_key": null, "ops": [operation] });
        let messages = editor.send("apply", payload);
        let sent = messages.iter().find(|one| one["event"] == "live.send");
        own_batches.push(sent.expect("a batch")["payload"]["message"].clone());
    }
    let batch_message = |revision: usize, batch_id: &Value, operations: &Value| {
        json!({ "message": {
            "type": "batch", "revision": revision, "batch_id": batch_id, "user_id": "omar",
            "operations": operations, "created_ids": [], "updated_at": "2026-12-27T10:00:00.000Z",
        } })
    };
    let others: Vec<Value> = (0..RUN_COUNT)
        .map(|number| {
            let table = number * table_count / RUN_COUNT;
            let operations = json!([{ "op": "column.update", "id": format!("column-{table}-6"),
                "set": { "name": format!("others_{number}") } }]);
            let batch_id = json!(new_uuid_v7(number as u64, [7; 16]));
            batch_message(number + 1, &batch_id, &operations)
        })
        .collect();
    println!("{table_count} tables, {WAITING_COUNT} batches wait");
    measure("somebody else's batch", |number| {
        editor.send("live.receive", others[number].clone());
    });
    measure("a confirmation", |number| {
        let own = &own_batches[number];
        let revision = RUN_COUNT + number + 1;
        let message = batch_message(revision, &own["batch_id"], &own["operations"]);
        editor.send("live.receive", message);
    });
}

fn main() {
    let text = LiveDocument::new(large_diagram(), 0).to_json();
    println!("{TABLE_COUNT} tables, {} bytes of JSON", text.len());
    let open = || open_document(&text);

    measure_memory(&text);

    let mut document = open();
    measure("read", |_| assert_eq!(open().revision(), 0));
    measure("write", |_| assert!(!document.to_json().is_empty()));
    let table = |number: usize| number * TABLE_COUNT / RUN_COUNT;
    measure_batch("move a table", &mut document, |number| {
        let id = format!("table-{}", table(number));
        json!({ "op": "layout.move", "moves": [{ "id": id, "x": number, "y": 7 }] })
    });
    measure_batch("rename a column", &mut document, |number| {
        let id = format!("column-{}-5", table(number));
        json!({ "op": "column.update", "id": id, "set": { "name": format!("renamed_{number}") } })
    });
    measure_batch("add a column", &mut document, |number| {
        json!({ "op": "column.add", "table_id": format!("table-{}", table(number)),
            "column": { "id": format!("added-{number}"), "name": "added" } })
    });

    measure_receive(500);
    measure_receive(TABLE_COUNT);
}
