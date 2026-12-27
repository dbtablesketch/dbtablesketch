//! What typed code on a diagram of 2,000 tables costs the server, and that it slows no other diagram
//! down (RT-06.8). SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set.
//!
//! The times are judged in an optimized build alone, which CI runs beside the other tests:
//!
//! ```text
//! cargo test --release -p dbtablesketch-server --test live_code_speed -- --nocapture
//! ```
//!
//! Without optimization the same steps run on fewer tables.

mod common;

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use axum::extract::FromRef;
use dbtablesketch_core::code_mode::SchemaChange;
use dbtablesketch_core::dbml::ReadText;
use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_core::model::{Dialect, TableLayout};
use dbtablesketch_core::protocol::TextChange;
use dbtablesketch_server::features::diagrams::repository::NewDiagram;
use dbtablesketch_server::features::diagrams::service::list_fields_of;
use dbtablesketch_server::features::live::live_diagram::{BatchAnswer, JoinAnswer};
use dbtablesketch_server::features::live::sent_batch::{SentBatch, SentChange, SentCode};
use dbtablesketch_server::features::live::service::LiveService;
use large_diagram::diagram_with_tables;
use large_text::text_with_tables;
use serde_json::json;
use serde_json::value::to_raw_value;

use common::fixed_now;
use common::live_client::batch_id;
use common::sharing_server::{OWNER_EMAIL, SharingServer};

// The examples of the core measure with the same ones, and need more of it.
#[allow(dead_code)]
#[path = "../../dbtablesketch-core/examples/large_diagram/mod.rs"]
mod large_diagram;
#[allow(dead_code)]
#[path = "../../dbtablesketch-core/examples/large_text/mod.rs"]
mod large_text;

const IS_OPTIMIZED: bool = !cfg!(debug_assertions);

/// How many tables each diagram has.
const TABLE_COUNT: usize = if IS_OPTIMIZED { 2_000 } else { 50 };

/// How often somebody types.
const TYPED_COUNT: usize = if IS_OPTIMIZED { 40 } else { 3 };

/// The time between two changes of each other diagram: ten a second, as in RT-01.9.
const CHANGE_INTERVAL: Duration = Duration::from_millis(100);

/// The most that a typed change may take (RT-06.8).
const TYPED_LIMIT_MILLISECONDS: f64 = 300.0;

/// The most that a batch which changes one object may take (RT-01.9).
const BATCH_LIMIT_MILLISECONDS: f64 = 20.0;

/// A diagram of the owner's that is open on the server.
struct OpenDiagram {
    diagram_id: String,
    /// The first of its tables.
    table_id: String,
    revision: i64,
    batch_count: i64,
}

impl OpenDiagram {
    /// Stores the diagram with this text, or with none, and opens it.
    async fn open(
        server: &SharingServer,
        service: &LiveService,
        owner_user_id: &str,
        diagram_id: &str,
        text: Option<String>,
    ) -> Self {
        let mut diagram = diagram_with_tables(TABLE_COUNT);
        diagram_id.clone_into(&mut diagram.id);
        if let Some(text) = text {
            let nothing = SchemaChange::default().set;
            let mut id_count = 0;
            let mut make_id = || {
                id_count += 1;
                format!("{diagram_id}-{id_count}")
            };
            let read = ReadText::new(text.clone(), Dialect::Postgresql, &nothing, &mut make_id);
            diagram.schema = read.schema;
            diagram.layout.tables.clear();
            for table in &diagram.schema.tables {
                let place = TableLayout {
                    x: 0.0,
                    y: 0.0,
                    width: 240.0,
                    collapsed: false,
                    locked: false,
                };
                diagram.layout.tables.insert(table.id.clone(), place);
            }
            diagram.dbml_text = Some(text);
        }
        let new_diagram = NewDiagram {
            id: diagram_id.to_owned(),
            creator_user_id: owner_user_id.to_owned(),
            team_id: None,
            document: write_compact_json(&diagram),
            list_fields: list_fields_of(&diagram).expect("the list fields"),
            created_at: fixed_now(),
        };
        let diagrams = &server.database.database.diagrams;
        diagrams
            .create(new_diagram)
            .await
            .expect("the diagram is stored");
        let joined = service.join(owner_user_id, diagram_id, 1).await;
        assert!(matches!(joined, Ok(JoinAnswer::Joined(_))));
        Self {
            diagram_id: diagram_id.to_owned(),
            table_id: diagram.schema.tables[0].id.clone(),
            revision: 1,
            batch_count: 0,
        }
    }

    /// Sends the change through the service and gives the milliseconds until it is confirmed.
    async fn send(&mut self, service: &LiveService, user_id: &str, change: SentChange) -> f64 {
        self.batch_count += 1;
        let sent = SentBatch {
            batch_id: batch_id(self.batch_count),
            connection_id: None,
            base_revision: self.revision,
            change,
        };
        let start = Instant::now();
        let answer = service.accept(user_id, &self.diagram_id, sent).await;
        let milliseconds = start.elapsed().as_secs_f64() * 1_000.0;
        let Ok(BatchAnswer::Confirmed(batch)) = answer else {
            panic!("not confirmed: {answer:?}");
        };
        self.revision = batch.revision;
        milliseconds
    }
}

/// Prints the times and how many were over the limit, and gives the median.
fn median(step: &str, limit: f64, mut times: Vec<f64>) -> f64 {
    times.sort_by(f64::total_cmp);
    let (median, slowest) = (times[times.len() / 2], times[times.len() - 1]);
    let count = times.len();
    let over_limit = times.iter().filter(|time| **time > limit).count();
    println!(
        "{step:<44} {median:>8.3} ms, slowest {slowest:>8.3} ms, {over_limit} of {count} over {limit} ms"
    );
    median
}

/// Changes the comment of the table, which a text has to follow.
fn change_table(table_id: &str, number: usize) -> SentChange {
    let operations = json!([{ "op": "table.update", "id": table_id,
        "set": { "comment": format!("Comment {number}") } }]);
    SentChange::Operations {
        operations: to_raw_value(&operations).expect("JSON"),
        created_ids: Vec::new(),
    }
}

/// Types another name of one of the tables, in its block, its relationships and its group at once, so
/// that the server reads much more than one block.
fn rename_in_text(text: &mut String, number: usize) -> SentChange {
    let table = number * TABLE_COUNT / TYPED_COUNT;
    let (old, new) = (format!("table_{table}"), format!("typed_{table}"));
    let is_part = |byte: &u8| byte.is_ascii_alphanumeric() || *byte == b'_';
    let bytes = text.as_bytes();
    // The text is ASCII, so its places are the same in every unit.
    let place = |place: usize| u32::try_from(place).expect("a short text");
    let code_changes: Vec<TextChange> = text
        .match_indices(&old)
        .filter(|(from, _)| {
            let is_word_start = !is_part(&bytes[from - 1]);
            is_word_start && !bytes.get(from + old.len()).is_some_and(is_part)
        })
        .map(|(from, _)| TextChange {
            from: place(from),
            to: place(from + old.len()),
            insert: new.clone(),
        })
        .collect();
    assert!(
        code_changes.len() >= 5,
        "the block, its links and its group"
    );
    for change in code_changes.iter().rev() {
        text.replace_range(change.from as usize..change.to as usize, &new);
    }
    SentChange::Code(SentCode {
        code_changes,
        ..SentCode::default()
    })
}

// AC: RT-06.8
#[tokio::test(flavor = "multi_thread")]
async fn rt_06_8_typed_code_on_a_large_text_slows_no_other_diagram_down() {
    let server = SharingServer::start("live-code-speed").await;
    let owner_user_id = server
        .database
        .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
        .await;
    let owner = owner_user_id.as_str();
    let service = LiveService::from_ref(&server.state());
    let mut text = text_with_tables(TABLE_COUNT);
    let mut typed = OpenDiagram::open(&server, &service, owner, "typed", Some(text.clone())).await;
    let mut drawn = OpenDiagram::open(&server, &service, owner, "drawn", None).await;
    let mut followed =
        OpenDiagram::open(&server, &service, owner, "followed", Some(text.clone())).await;

    // The first batch reads the whole text.
    let first = typed
        .send(&service, owner, rename_in_text(&mut text, 0))
        .await;
    println!("the first typed change opens the text: {first:.3} ms");
    for diagram in [&mut drawn, &mut followed] {
        let change = change_table(&diagram.table_id, 0);
        diagram.send(&service, owner, change).await;
    }

    let is_typing = AtomicBool::new(true);
    let typing = async {
        let mut times = Vec::new();
        for number in 1..TYPED_COUNT {
            let change = rename_in_text(&mut text, number);
            times.push(typed.send(&service, owner, change).await);
        }
        is_typing.store(false, Ordering::Relaxed);
        times
    };
    let draw = async |diagram: &mut OpenDiagram| {
        let mut times = Vec::new();
        while is_typing.load(Ordering::Relaxed) {
            let change = change_table(&diagram.table_id, times.len() + 1);
            times.push(diagram.send(&service, owner, change).await);
            tokio::time::sleep(CHANGE_INTERVAL).await;
        }
        times
    };
    let (typed_times, drawn_times, followed_times) =
        tokio::join!(typing, draw(&mut drawn), draw(&mut followed),);

    let step = format!("a table renamed in the text of {TABLE_COUNT}");
    let typed_median = median(&step, TYPED_LIMIT_MILLISECONDS, typed_times);
    let step = "meanwhile, a diagram without a text";
    let drawn_median = median(step, BATCH_LIMIT_MILLISECONDS, drawn_times);
    let step = "meanwhile, a diagram with a text";
    let followed_median = median(step, BATCH_LIMIT_MILLISECONDS, followed_times);
    if IS_OPTIMIZED {
        assert!(typed_median <= TYPED_LIMIT_MILLISECONDS);
        assert!(drawn_median <= BATCH_LIMIT_MILLISECONDS);
        assert!(followed_median <= BATCH_LIMIT_MILLISECONDS);
    }
}
