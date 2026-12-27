//! What the DBML text of an open diagram of 2,000 tables costs the server (RT-06.8): the time to
//! open it, to read typed changes and to let it follow batches of operations, and the memory of the
//! reader beside the document:
//!
//! ```text
//! cargo run --release -p dbtablesketch-core --example live_code_speed
//! ```

use std::time::Instant;

use dbtablesketch_core::code_mode::{
    CodeReader, CodeReadingAnswer, CodeReadingRequest, CodeWriting, DiagramChange, SchemaChange,
};
use dbtablesketch_core::dbml::{ProjectDetails, ReadText, follow_schema};
use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_core::model::{CodeRelationships, Dialect, SchemaSection};
use large_text::{TABLE_COUNT, large_text};
use peak_alloc::PeakAlloc;

mod large_text;

const RUN_COUNT: usize = 100;
const DIALECT: Dialect = Dialect::Postgresql;
const RELATIONSHIPS: CodeRelationships = CodeRelationships::Separate;

/// Counts every byte the program takes and gives back.
#[global_allocator]
static MEMORY: PeakAlloc = PeakAlloc;

/// Prints the median and the slowest time of a step.
fn print_times(step: &str, mut milliseconds: Vec<f64>) {
    milliseconds.sort_by(f64::total_cmp);
    println!(
        "{step:<32} {:>8.3} ms, slowest {:>8.3} ms",
        milliseconds[milliseconds.len() / 2],
        milliseconds[milliseconds.len() - 1]
    );
}

/// Ids that count up.
struct Ids(u64);

impl Ids {
    fn next(&mut self) -> String {
        self.0 += 1;
        format!("0189abcd-ef01-7fff-bfff-{:012}", self.0)
    }
}

fn request(reading_id: u64, previous_reading_id: Option<u64>) -> CodeReadingRequest {
    CodeReadingRequest {
        reading_id,
        previous_reading_id,
        ..CodeReadingRequest::to_format(reading_id, DIALECT)
    }
}

/// A request that reads the text.
fn to_read(reading_id: u64, previous_reading_id: Option<u64>) -> CodeReadingRequest {
    CodeReadingRequest {
        is_formatting: false,
        ..request(reading_id, previous_reading_id)
    }
}

/// A reader with the text it follows.
struct Followed {
    reader: CodeReader,
    ids: Ids,
    text: String,
    schema: SchemaSection,
    reading_id: u64,
}

impl Followed {
    fn open(text: &str, schema_json: &str, schema: &SchemaSection) -> Self {
        let mut followed = Self {
            reader: CodeReader::new(),
            ids: Ids(1_000_000),
            text: text.to_owned(),
            schema: schema.clone(),
            reading_id: 1,
        };
        let ids = &mut followed.ids;
        let answer = followed
            .reader
            .read(to_read(1, None), text, Some(schema_json), &mut || {
                ids.next()
            })
            .expect("a reading");
        let CodeReadingAnswer::Read(reading) = answer else {
            panic!("{answer:?}");
        };
        assert!(reading.change.is_empty());
        followed.reader.tidy();
        followed
    }

    /// Types `new` for the `old` that comes first after `block`, and gives the milliseconds.
    fn type_after(&mut self, block: &str, old: &str, new: &str) -> f64 {
        let from = self.text.find(block).expect("the block");
        let from = from + self.text[from..].find(old).expect("the old text");
        self.text.replace_range(from..from + old.len(), new);
        let start = Instant::now();
        let ids = &mut self.ids;
        let request = to_read(self.reading_id + 1, Some(self.reading_id));
        let answer = self
            .reader
            .read(request, &self.text, None, &mut || ids.next())
            .expect("a reading");
        let time = start.elapsed().as_secs_f64() * 1_000.0;
        let CodeReadingAnswer::Read(reading) = answer else {
            panic!("{answer:?}");
        };
        assert!(!reading.change.is_empty(), "{:?}", reading.diagnostics);
        reading.change.apply(&mut self.schema);
        self.reading_id += 1;
        self.reader.tidy();
        time
    }

    /// Lets the text follow a change of the schema, and gives the milliseconds.
    fn follow(&mut self, change: impl FnOnce(&mut SchemaSection)) -> f64 {
        let before = self.schema.clone();
        change(&mut self.schema);
        let change = DiagramChange {
            schema: SchemaChange::between(&before, &self.schema),
            ..DiagramChange::default()
        };
        let start = Instant::now();
        let ids = &mut self.ids;
        let request = CodeReadingRequest {
            writing: Some(CodeWriting {
                changes: vec![change],
                is_first_look: false,
                code_relationships: RELATIONSHIPS,
            }),
            ..to_read(self.reading_id + 1, Some(self.reading_id))
        };
        let answer = self
            .reader
            .read(request, &self.text, None, &mut || ids.next())
            .expect("a reading");
        let CodeReadingAnswer::Written(written) = answer else {
            panic!("{answer:?}");
        };
        self.text = written.edits[0].apply(&self.text);
        let time = start.elapsed().as_secs_f64() * 1_000.0;
        assert!(!written.is_written_again && written.rewritten_objects == 0);
        self.reading_id += 1;
        time
    }
}

/// The changes of the diagram that are measured, by the number of the table.
type ChangeSchema = fn(&mut SchemaSection, usize);

const CHANGES: [(&str, ChangeSchema); 3] = [
    ("rename a column", |schema, place| {
        schema.tables[place].columns[3].name = format!("renamed_{place}");
    }),
    ("rename a table", |schema, place| {
        schema.tables[place].name = format!("renamed_{place}");
    }),
    ("add a table", |schema, place| {
        let mut table = schema.tables[place].clone();
        table.id = format!("added-{place}");
        table.name = format!("added_{place}");
        table.indexes.clear();
        table.checks.clear();
        table.columns.truncate(1);
        table.columns[0].id = format!("added-{place}-id");
        schema.tables.push(table);
    }),
];

/// The place of the table of a run.
fn place(number: usize) -> usize {
    number * TABLE_COUNT / RUN_COUNT
}

fn main() {
    let text = large_text();
    let mut ids = Ids(0);
    let nothing = SchemaChange::default().set;
    let schema = ReadText::new(text.clone(), DIALECT, &nothing, &mut || ids.next()).schema;
    let schema_json = write_compact_json(&schema);
    println!(
        "{TABLE_COUNT} tables, {} bytes of DBML, {} bytes of JSON",
        text.len(),
        schema_json.len()
    );

    let before = MEMORY.current_usage();
    let copy = schema.clone();
    println!(
        "the schema alone: {} bytes",
        MEMORY.current_usage() - before
    );
    drop(copy);
    let before = MEMORY.current_usage();
    MEMORY.reset_peak_usage();
    let mut followed = Followed::open(&text, &schema_json, &schema);
    println!(
        "a reader with a text and a schema beside it: {} bytes, {} at most while it reads",
        MEMORY.current_usage() - before,
        MEMORY.peak_usage() - before
    );

    let times = (0..RUN_COUNT).map(|_| {
        let start = Instant::now();
        let opened = Followed::open(&text, &schema_json, &schema);
        let time = start.elapsed().as_secs_f64() * 1_000.0;
        drop(opened);
        time
    });
    print_times("open", times.collect());

    let times = (0..RUN_COUNT).map(|number| {
        let block = format!("Table table_{} [", place(number));
        followed.type_after(&block, "varchar(255)", "varchar(99)")
    });
    print_times("type in one table", times.collect());
    let times = (0..RUN_COUNT).map(|number| {
        let block = format!("Note note_{number} ");
        followed.type_after(&block, "About", "More about")
    });
    print_times("type in a note, the whole text", times.collect());
    for (step, change) in CHANGES {
        let times = (0..RUN_COUNT)
            .map(|number| followed.follow(|schema| change(schema, place(number))))
            .collect();
        print_times(&format!("follow: {step}"), times);
    }

    // The same with the tree of the text kept from one change to the next.
    let before = MEMORY.current_usage();
    let mut kept = ReadText::new(text, DIALECT, &schema, &mut || ids.next());
    println!("a kept tree: {} bytes", MEMORY.current_usage() - before);
    let mut schema = schema;
    for (step, change) in CHANGES {
        let mut times = Vec::new();
        for number in 0..RUN_COUNT {
            change(&mut schema, place(number));
            let start = Instant::now();
            let project = ProjectDetails::default();
            let new_id = &mut || ids.next();
            let done = follow_schema(kept, &schema, &project, DIALECT, RELATIONSHIPS, new_id)
                .expect("a text that can be edited");
            times.push(start.elapsed().as_secs_f64() * 1_000.0);
            assert!(!done.is_written_again && done.rewritten_objects == 0);
            kept = done.read;
        }
        print_times(&format!("kept tree: {step}"), times);
    }
}
