//! What an open diagram of 2,000 tables takes of the server's memory (RT-01.9). The file has one test
//! alone, since every byte the program takes is counted.

use dbtablesketch_core::file_format::read_written_document;
use dbtablesketch_core::live::LiveDocument;
use large_diagram::large_diagram;
use peak_alloc::PeakAlloc;

// The examples measure with the same diagram, and need more of it.
#[allow(dead_code)]
#[path = "../examples/large_diagram/mod.rs"]
mod large_diagram;

/// The most memory that an open diagram may take, in times the size of its JSON (RT-01.9).
const MOST_TIMES_JSON: usize = 10;

/// Open at once for the memory of one.
const OPEN_COUNT: usize = 3;

/// Counts every byte the program takes and gives back.
#[global_allocator]
static MEMORY: PeakAlloc = PeakAlloc;

fn open_document(text: &str) -> LiveDocument {
    let diagram = read_written_document(text.as_bytes()).expect("the document reads");
    LiveDocument::new(diagram, 0)
}

// AC: RT-01.9
#[test]
fn rt_01_9_an_open_diagram_takes_at_most_10_times_its_json_in_memory() {
    let text = LiveDocument::new(large_diagram(), 0).to_json();
    let most_bytes = MOST_TIMES_JSON * text.len();

    let before = MEMORY.current_usage();
    let documents: Vec<LiveDocument> = (0..OPEN_COUNT).map(|_| open_document(&text)).collect();
    let open_bytes = (MEMORY.current_usage() - before) / documents.len();
    drop(documents);

    let before = MEMORY.current_usage();
    MEMORY.reset_peak_usage();
    let document = open_document(&text);
    let reading_bytes = MEMORY.peak_usage() - before;
    drop(document);

    println!(
        "{} bytes of JSON, open {open_bytes}, while it is read {reading_bytes}",
        text.len()
    );
    assert!(open_bytes > text.len() / 2, "the memory is counted");
    assert!(open_bytes <= most_bytes);
    assert!(reading_bytes <= most_bytes);
}
