//! What a batch on a diagram of 2,000 tables costs the server from its text to its confirmation
//! (RT-01.9), and beside it opening the diagram, saving a whole document while somebody is connected
//! (RT-07.4) and writing the document. SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is
//! set.
//!
//! The time that storing a batch takes is told apart, since it is the disk's: the limit is for the
//! rest. The times are judged in an optimized build alone, which CI runs beside the other tests:
//!
//! ```text
//! cargo test --release -p dbtablesketch-server --test live_batch_speed -- --nocapture
//! ```
//!
//! Without optimization the same steps run on fewer tables.

mod common;

use std::sync::{Arc, Mutex};
use std::time::Instant;

use async_trait::async_trait;
use axum::extract::FromRef;
use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::access::level::LevelCheck;
use dbtablesketch_server::features::diagrams::repository::NewDiagram;
use dbtablesketch_server::features::diagrams::service::list_fields_of;
use dbtablesketch_server::features::live::live_diagram::{BatchAnswer, JoinAnswer};
use dbtablesketch_server::features::live::repository::{
    AppendOutcome, BatchRepository, BatchesAfter, NewBatch, StoredBatch,
};
use dbtablesketch_server::features::live::sent_batch::{SentBatch, SentChange};
use dbtablesketch_server::features::live::service::LiveService;
use dbtablesketch_server::state::AppState;
use large_diagram::diagram_with_tables;
use serde_json::value::to_raw_value;
use serde_json::{Value, json};
use time::OffsetDateTime;

use common::fixed_now;
use common::live_client::batch_id;
use common::sharing_server::{OWNER_EMAIL, SharingServer};

// The examples of the core measure with the same one, and need more of it.
#[allow(dead_code)]
#[path = "../../dbtablesketch-core/examples/large_diagram/mod.rs"]
mod large_diagram;

const IS_OPTIMIZED: bool = !cfg!(debug_assertions);

/// How many tables the diagram has.
const TABLE_COUNT: usize = if IS_OPTIMIZED { 2_000 } else { 50 };

/// How many batches of each kind are sent.
const BATCH_COUNT: usize = if IS_OPTIMIZED { 100 } else { 3 };

/// How often a whole document is saved, which takes longer than a batch.
const SAVE_COUNT: usize = if IS_OPTIMIZED { 20 } else { 2 };

/// The most that a batch which changes one object may take beside storing it (RT-01.9).
const LIMIT_MILLISECONDS: f64 = 20.0;

/// How often a kind of batch is measured when one takes too long, since the computer has other work
/// too.
const MOST_ATTEMPTS: usize = 2;

/// The operations of the batch with this number.
type MakeOperations = fn(usize) -> Value;

fn milliseconds_since(start: Instant) -> f64 {
    start.elapsed().as_secs_f64() * 1_000.0
}

/// The server's batches, with the time that storing the last one took.
struct TimedBatches {
    batches: Arc<dyn BatchRepository>,
    storing_milliseconds: Mutex<f64>,
}

#[async_trait]
impl BatchRepository for TimedBatches {
    async fn append_batch(
        &self,
        level_check: LevelCheck<'_>,
        new_batch: NewBatch,
    ) -> Result<AppendOutcome, AppError> {
        let start = Instant::now();
        let outcome = self.batches.append_batch(level_check, new_batch).await;
        *self.storing_milliseconds.lock().expect("no panic") = milliseconds_since(start);
        outcome
    }

    async fn write_document(
        &self,
        diagram_id: &str,
        document_revision: i64,
        document: &str,
        now: OffsetDateTime,
    ) -> Result<bool, AppError> {
        self.batches
            .write_document(diagram_id, document_revision, document, now)
            .await
    }

    async fn delete_old_batches(&self, now: OffsetDateTime, most: i64) -> Result<u64, AppError> {
        self.batches.delete_old_batches(now, most).await
    }

    async fn delete_batches_over(
        &self,
        diagram_id: &str,
        most_newer_bytes: i64,
    ) -> Result<u64, AppError> {
        self.batches
            .delete_batches_over(diagram_id, most_newer_bytes)
            .await
    }

    async fn find_batch(
        &self,
        diagram_id: &str,
        batch_id: &str,
    ) -> Result<Option<StoredBatch>, AppError> {
        self.batches.find_batch(diagram_id, batch_id).await
    }

    async fn batches_after(
        &self,
        diagram_id: &str,
        revision: i64,
    ) -> Result<BatchesAfter, AppError> {
        self.batches.batches_after(diagram_id, revision).await
    }
}

/// Prints the median and the slowest time, and gives the slowest.
fn print_times(step: &str, mut times: Vec<f64>) -> f64 {
    times.sort_by(f64::total_cmp);
    let (median, slowest) = (times[times.len() / 2], times[times.len() - 1]);
    let over_limit = times
        .iter()
        .filter(|time| **time > LIMIT_MILLISECONDS)
        .count();
    println!(
        "{step:<36} {median:>8.3} ms, slowest {slowest:>8.3} ms, {over_limit} of {} over {LIMIT_MILLISECONDS} ms",
        times.len()
    );
    slowest
}

// AC: RT-01.9
#[tokio::test(flavor = "multi_thread")]
async fn rt_01_9_a_batch_on_a_large_diagram_takes_at_most_20_ms_beside_storing_it() {
    let server = SharingServer::start("live-batch-speed").await;
    let owner_user_id = server
        .database
        .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
        .await;
    let owner = owner_user_id.as_str();
    let state = server.state();
    let batches = Arc::new(TimedBatches {
        batches: state.batches.clone(),
        storing_milliseconds: Mutex::new(0.0),
    });
    let service = LiveService::from_ref(&AppState {
        batches: batches.clone(),
        ..state
    });
    let diagram = diagram_with_tables(TABLE_COUNT);
    let document = write_compact_json(&diagram);
    println!("{TABLE_COUNT} tables, {} bytes of JSON", document.len());
    let new_diagram = NewDiagram {
        id: diagram.id.clone(),
        creator_user_id: owner_user_id.clone(),
        team_id: None,
        document: document.clone(),
        list_fields: list_fields_of(&diagram).expect("the list fields"),
        created_at: fixed_now(),
    };
    let diagrams = &server.database.database.diagrams;
    diagrams
        .create(new_diagram)
        .await
        .expect("the diagram is stored");

    let start = Instant::now();
    let joined = service.join(owner, &diagram.id, 1).await;
    let Ok(JoinAnswer::Joined(_seat)) = joined else {
        panic!("not joined: {joined:?}");
    };
    println!("opening {:.3} ms", milliseconds_since(start));

    let steps: [(&str, MakeOperations); 3] = [
        ("moving a table", |number| {
            json!([{ "op": "layout.move", "moves": [
                { "id": format!("table-{}", number % TABLE_COUNT), "x": 12.5, "y": number }] }])
        }),
        ("renaming a column", |number| {
            json!([{ "op": "column.update", "id": format!("column-{}-3", number % TABLE_COUNT),
                "set": { "name": format!("renamed_{number}") } }])
        }),
        ("adding a table", |number| {
            json!([{ "op": "table.add", "position": { "x": 0, "y": number }, "table": {
                "id": format!("new-{number}"), "name": format!("new_{number}"),
                "columns": [{ "id": format!("new-{number}-id"), "name": "id" }] } }])
        }),
    ];
    let mut revision = 1;
    let mut batch_number = 0;
    for (step, operations) in steps {
        let mut slowest = f64::INFINITY;
        for _ in 0..MOST_ATTEMPTS {
            let mut running_times = Vec::with_capacity(BATCH_COUNT);
            let mut storing_times = Vec::with_capacity(BATCH_COUNT);
            for _ in 0..BATCH_COUNT {
                batch_number += 1;
                let number = usize::try_from(batch_number).expect("a small number");
                let sent = SentBatch {
                    batch_id: batch_id(batch_number),
                    connection_id: None,
                    base_revision: revision,
                    change: SentChange::Operations {
                        operations: to_raw_value(&operations(number)).expect("JSON"),
                        created_ids: Vec::new(),
                    },
                };
                let start = Instant::now();
                let answer = service.accept(owner, &diagram.id, sent).await;
                let milliseconds = milliseconds_since(start);
                let Ok(BatchAnswer::Confirmed(batch)) = answer else {
                    panic!("{step} was not confirmed: {answer:?}");
                };
                revision = batch.revision;
                let storing = *batches.storing_milliseconds.lock().expect("no panic");
                running_times.push(milliseconds - storing);
                storing_times.push(storing);
            }
            slowest = print_times(step, running_times);
            print_times("  storing it", storing_times);
            if slowest <= LIMIT_MILLISECONDS {
                break;
            }
        }
        if IS_OPTIMIZED {
            assert!(
                slowest <= LIMIT_MILLISECONDS,
                "{step} took {slowest:.3} ms beside storing it"
            );
        }
    }

    // Not judged: no criterion has a limit for these.
    let mut times = Vec::with_capacity(SAVE_COUNT);
    for _ in 0..SAVE_COUNT {
        let start = Instant::now();
        let saved = service
            .save_document(
                owner,
                &diagram.id,
                revision,
                document.clone(),
                diagram.clone(),
            )
            .await
            .expect("the document is saved");
        times.push(milliseconds_since(start));
        revision = saved.revision;
    }
    print_times("saving a whole document", times);
    let start = Instant::now();
    service.write_documents().await;
    println!("writing the document {:.3} ms", milliseconds_since(start));
}
