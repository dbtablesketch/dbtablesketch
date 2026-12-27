//! What an open diagram of 2,000 tables costs the server (RT-01.9): the time of one batch, of reading
//! and of writing the document, and the memory it takes beside the size of its JSON:
//!
//! ```text
//! cargo run --release -p dbtablesketch-core --example live_speed
//! ```

use std::time::Instant;

use dbtablesketch_core::file_format::read_written_document;
use dbtablesketch_core::live::{LiveBatch, LiveDocument, find_replaced};
use large_diagram::{TABLE_COUNT, large_diagram};
use peak_alloc::PeakAlloc;
use serde_json::{Value, json};

mod large_diagram;

const RUN_COUNT: usize = 100;
/// Open at once for the memory of one.
const OPEN_COUNT: usize = 10;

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
}
