//! What the DBML text of an open diagram of 2,000 tables costs the server (RT-06.8): the time to
//! open it, to read typed changes and to let it follow batches of operations, and the memory of the
//! reader beside the document:
//!
//! ```text
//! cargo run --release -p dbtablesketch-core --example live_code_speed
//! ```

use std::time::Instant;

use dbtablesketch_core::code_mode::{
    CodeReader, CodeReadingAnswer, CodeReadingRequest, SchemaChange,
};
use dbtablesketch_core::dbml::ReadText;
use dbtablesketch_core::defaults::{NewDiagram, new_diagram};
use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_core::live::{CodeBatch, LiveBatch, LiveDocument, TypedBatch};
use dbtablesketch_core::model::{Diagram, Dialect, SchemaSection, TableLayout};
use dbtablesketch_core::protocol::TextChange;
use large_text::{TABLE_COUNT, large_text};
use peak_alloc::PeakAlloc;
use serde_json::{Map, Value, json};

mod large_text;

const RUN_COUNT: usize = 100;
const DIALECT: Dialect = Dialect::Postgresql;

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
}

/// Makes the operation of the run at this place among the tables.
type MakeOperation = fn(&SchemaSection, usize) -> Value;

/// How many relationships name the table `hub`.
const HUB_RELATIONSHIP_COUNT: usize = 50;

/// Those that read the whole text, which takes longer.
const WHOLE_TEXT_OPERATIONS: [(&str, MakeOperation); 2] = [
    ("rename an enum, whole text", |schema, place| {
        let id = &schema.enums[0].id;
        json!({ "op": "enum.update", "id": id, "set": { "name": format!("status_{place}") } })
    }),
    ("add a schema, whole text", |_, place| {
        json!({ "op": "schema.add", "schema": { "id": format!("schema-{place}"),
            "name": format!("schema_{place}") } })
    }),
];

const OPERATIONS: [(&str, MakeOperation); 8] = [
    ("rename a table 50 links name", |schema, place| {
        let hub = schema.tables.iter().find(|table| table.name == "hub");
        let id = &hub.expect("the table").id;
        json!({ "op": "table.update", "id": id, "set": { "name": format!("hub_{place}") } })
    }),
    (
        "delete a column",
        |schema, place| json!({ "op": "column.delete", "id": schema.tables[place].columns[8].id }),
    ),
    ("add a relationship", |schema, place| {
        let end = |place: usize, column: usize| {
            let table = &schema.tables[place];
            json!({ "table_id": table.id, "column_ids": [table.columns[column].id] })
        };
        json!({ "op": "relationship.add", "relationship": { "id": format!("link-{place}"),
            "kind": "many_to_one", "from": end(place, 6), "to": end(place + 1, 0) } })
    }),
    ("change a note", |schema, place| {
        let id = &schema.notes[place * schema.notes.len() / schema.tables.len()].id;
        json!({ "op": "note.update", "id": id, "set": { "content": format!("Changed {place}") } })
    }),
    ("move a table", |schema, place| {
        let id = &schema.tables[place].id;
        json!({ "op": "layout.move", "moves": [{ "id": id, "x": place, "y": 7 }] })
    }),
    ("rename a column", |schema, place| {
        let id = &schema.tables[place].columns[3].id;
        json!({ "op": "column.update", "id": id, "set": { "name": format!("renamed_{place}") } })
    }),
    ("rename a table", |schema, place| {
        let id = &schema.tables[place].id;
        json!({ "op": "table.update", "id": id, "set": { "name": format!("renamed_{place}") } })
    }),
    ("add a table", |_, place| {
        json!({ "op": "table.add", "table": { "id": format!("added-{place}"),
            "name": format!("added_{place}"),
            "columns": [{ "id": format!("added-{place}-id"), "name": "id" }] } })
    }),
];

/// The diagram that keeps the text and has what it says.
fn diagram_with(text: &str, schema: &SchemaSection) -> Diagram {
    let mut diagram = new_diagram(NewDiagram {
        id: "diagram".to_string(),
        name: "Large".to_string(),
        dialect: DIALECT,
        settings: &Map::new(),
        now: "2026-12-27T00:00:00.000Z".to_string(),
        app_version: "0.0.0".to_string(),
    })
    .expect("a new diagram");
    diagram.schema = schema.clone();
    for table in &schema.tables {
        let place = TableLayout {
            x: 0.0,
            y: 0.0,
            width: 240.0,
            collapsed: false,
            locked: false,
        };
        diagram.layout.tables.insert(table.id.clone(), place);
    }
    diagram.dbml_text = Some(text.to_owned());
    diagram
}

/// Batches on the server's copy, whose text follows, and the same on a copy without a reader.
fn measure_batches(text: &str, schema: &SchemaSection) {
    let diagram = diagram_with(text, schema);
    let mut ids = Ids(2_000_000);
    let mut other = LiveDocument::new(diagram.clone(), 0);
    let json_length = other.to_json().len();
    let before = MEMORY.current_usage();
    let mut document = LiveDocument::new(diagram, 0);
    let without_reader = MEMORY.current_usage();
    MEMORY.reset_peak_usage();
    let start = Instant::now();
    document
        .follow_code(&mut || ids.next())
        .expect("the text is read");
    let milliseconds = start.elapsed().as_secs_f64() * 1_000.0;
    println!(
        "follow_code: {milliseconds:.3} ms, {} bytes kept, {} at most, beside {json_length} bytes of JSON",
        MEMORY.current_usage() - without_reader,
        MEMORY.peak_usage() - before
    );
    document.measure();
    let short = OPERATIONS.map(|(step, make_operation)| (step, make_operation, RUN_COUNT));
    let whole = WHOLE_TEXT_OPERATIONS.map(|(step, make_operation)| (step, make_operation, 20));
    for (step, make_operation, run_count) in short.into_iter().chain(whole) {
        let (mut times, mut other_times) = (Vec::new(), Vec::new());
        for number in 0..run_count {
            let operations = json!([make_operation(schema, place(number))]);
            let batch = LiveBatch {
                operations: &operations,
                created_ids: &[],
                updated_at: "2026-12-27T10:00:00.000Z",
                code_changes: None,
            };
            let start = Instant::now();
            let run = document
                .run_within(batch, &mut || ids.next(), usize::MAX)
                .expect("the batch runs");
            times.push(start.elapsed().as_secs_f64() * 1_000.0);
            let batch = LiveBatch {
                code_changes: run.code_changes.as_deref(),
                ..batch
            };
            let start = Instant::now();
            other
                .run(batch, &mut || unreachable!("no operation here makes ids"))
                .expect("the batch runs");
            other_times.push(start.elapsed().as_secs_f64() * 1_000.0);
        }
        print_times(&format!("server: {step}"), times);
        print_times(&format!("copy: {step}"), other_times);
    }
    assert!(
        document.to_json() == other.to_json(),
        "the copies are equal"
    );
}

/// The changes that put `new` in the place of each `old` that stands as a whole word in `text`,
/// which is ASCII.
fn rename_word(text: &str, old: &str, new: &str) -> Vec<TextChange> {
    let is_part = |byte: &u8| byte.is_ascii_alphanumeric() || *byte == b'_';
    let bytes = text.as_bytes();
    text.match_indices(old)
        .filter(|(from, _)| {
            let before = from.checked_sub(1).and_then(|place| bytes.get(place));
            !before.is_some_and(is_part) && !bytes.get(from + old.len()).is_some_and(is_part)
        })
        .map(|(from, _)| TextChange {
            from: from as u32,
            to: (from + old.len()) as u32,
            insert: new.to_owned(),
        })
        .collect()
}

/// Tables renamed in the code, in their blocks, relationships and groups at once (RT-06.8), and the
/// same on a copy without a reader.
fn measure_typed_renames(text: &str, schema: &SchemaSection) {
    let diagram = diagram_with(text, schema);
    let mut ids = Ids(3_000_000);
    let mut other = LiveDocument::new(diagram.clone(), 0);
    let mut document = LiveDocument::new(diagram, 0);
    document
        .follow_code(&mut || ids.next())
        .expect("the text is read");
    document.measure();
    let (mut times, mut other_times) = (Vec::new(), Vec::new());
    for number in 0..RUN_COUNT {
        let text = document.diagram().dbml_text.as_deref().expect("a text");
        let table = place(number);
        let changes = rename_word(text, &format!("table_{table}"), &format!("typed_{table}"));
        assert!(changes.len() >= 5, "the block, its links and its group");
        let batch = TypedBatch {
            code_changes: &changes,
            own_waiting: &[],
            created_objects: &[],
            reverts: None,
            earlier: &[],
            updated_at: "2026-12-27T10:00:00.000Z",
        };
        let start = Instant::now();
        let run = document
            .run_typed(batch, &mut || ids.next(), usize::MAX)
            .expect("the code is taken");
        times.push(start.elapsed().as_secs_f64() * 1_000.0);
        assert!(run.created_ids.is_empty(), "every object is known");
        let batch = CodeBatch {
            schema_change: run.schema_change.as_ref().expect("a change"),
            code_changes: &changes,
            created_ids: &run.created_ids,
            updated_at: &run.updated_at,
            first_text: None,
        };
        let start = Instant::now();
        other.run_code(batch).expect("the copy takes it");
        other_times.push(start.elapsed().as_secs_f64() * 1_000.0);
    }
    print_times("server: typed table name", times);
    print_times("copy: typed table name", other_times);
    assert!(
        document.to_json() == other.to_json(),
        "the copies are equal"
    );
}

/// The text with one more table, which many relationships name.
fn with_hub(text: &str) -> String {
    let mut text = format!("{text}\nTable hub {{\n  id bigint [pk]\n}}\n\n");
    for table in 0..HUB_RELATIONSHIP_COUNT {
        let table = table * TABLE_COUNT / HUB_RELATIONSHIP_COUNT;
        text.push_str(&format!("Ref: table_{table}.name > hub.id\n"));
    }
    text
}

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
    drop(followed);
    let text_with_hub = with_hub(&text);
    let schema_with_hub =
        ReadText::new(text_with_hub.clone(), DIALECT, &nothing, &mut || ids.next()).schema;
    measure_batches(&text_with_hub, &schema_with_hub);
    measure_typed_renames(&text, &schema);
}
