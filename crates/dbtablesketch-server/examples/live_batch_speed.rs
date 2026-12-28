//! What a batch on a diagram of 2,000 tables costs the server from its text to its confirmation
//! (RT-01.9): running it, storing it and telling it, then saving a whole document while
//! somebody is connected (RT-07.4), opening the diagram and writing its document. The settings choose the database, as for the server; use an empty one:
//!
//! ```text
//! DBTABLESKETCH_DATA_DIR=<an empty folder> \
//!   cargo run --release -p dbtablesketch-server --example live_batch_speed
//! ```

use std::collections::HashMap;
use std::error::Error;
use std::net::Ipv4Addr;
use std::time::Instant;

use axum::extract::FromRef;
use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_server::config::load_startup;
use dbtablesketch_server::features::accounts::repository::NewUser;
use dbtablesketch_server::features::diagrams::repository::NewDiagram;
use dbtablesketch_server::features::diagrams::service::list_fields_of;
use dbtablesketch_server::features::live::live_diagram::BatchAnswer;
use dbtablesketch_server::features::live::sent_batch::{SentBatch, SentChange};
use dbtablesketch_server::features::live::service::LiveService;
use dbtablesketch_server::infrastructure::db::open_app_database;
use dbtablesketch_server::state::AppState;
use large_diagram::large_diagram;
use serde_json::value::to_raw_value;
use serde_json::{Value, json};
use time::OffsetDateTime;

#[path = "../../dbtablesketch-core/examples/large_diagram/mod.rs"]
mod large_diagram;

const RUN_COUNT: usize = 100;
/// The most a batch that changes one object may take (RT-01.9).
const LIMIT_MILLISECONDS: f64 = 20.0;
/// How often a whole document is saved, which takes longer than a batch.
const SAVE_COUNT: usize = 20;
const USER_ID: &str = "user";

/// The operations of the batch with this number.
type MakeOperations = fn(usize) -> Value;

fn milliseconds_since(start: Instant) -> f64 {
    start.elapsed().as_secs_f64() * 1_000.0
}

fn print_times(step: &str, mut times: Vec<f64>) {
    let over_limit: Vec<String> = times
        .iter()
        .enumerate()
        .filter(|(_, time)| **time > LIMIT_MILLISECONDS)
        .map(|(number, time)| format!("{number}: {time:.1}"))
        .collect();
    times.sort_by(f64::total_cmp);
    println!(
        "{step:<28} {:>8.3} ms, slowest {:>8.3} ms",
        times[times.len() / 2],
        times[times.len() - 1]
    );
    if !over_limit.is_empty() {
        println!("  over the limit             {}", over_limit.join(", "));
    }
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let environment: HashMap<String, String> = std::env::vars().collect();
    let settings = load_startup(["live_batch_speed".into()], &environment)?.settings;
    let database = open_app_database(&settings).await?;
    let now = OffsetDateTime::now_utc();
    let user = NewUser {
        id: USER_ID.to_owned(),
        name: "Ada Lovelace".to_owned(),
        email: "ada@example.com".to_owned(),
        password_hash: Some("not-a-hash".to_owned()),
        email_confirmed_at: None,
        role: "admin".to_owned(),
        created_at: now,
    };
    database
        .users
        .create_first_user(user, Ipv4Addr::LOCALHOST.into())
        .await?;
    let diagram = large_diagram();
    let document = write_compact_json(&diagram);
    println!("document                     {:>8} bytes", document.len());
    let new_diagram = NewDiagram {
        id: diagram.id.clone(),
        creator_user_id: USER_ID.to_owned(),
        team_id: None,
        document,
        list_fields: list_fields_of(&diagram)?,
        created_at: now,
    };
    database.diagrams.create(new_diagram).await?;

    let state = AppState::with_embedded_app(database.clone());
    let service = LiveService::from_ref(&state);
    let mut revision = 1;
    let start = Instant::now();
    let _seat = service.join(USER_ID, &diagram.id, revision).await?;
    println!(
        "opening                      {:>8.3} ms",
        milliseconds_since(start)
    );

    let steps: [(&str, MakeOperations); 3] = [
        ("moving a table", |number| {
            json!([{ "op": "layout.move",
                "moves": [{ "id": format!("table-{number}"), "x": 12.5, "y": number }] }])
        }),
        ("renaming a column", |number| {
            json!([{ "op": "column.update", "id": format!("column-{number}-3"),
                "set": { "name": format!("renamed_{number}") } }])
        }),
        ("adding a table", |number| {
            json!([{ "op": "table.add", "position": { "x": 0, "y": number }, "table": {
                "id": format!("new-{number}"), "name": format!("new_{number}"),
                "columns": [{ "id": format!("new-{number}-id"), "name": "id" }] } }])
        }),
    ];
    for (step, operations) in steps {
        let mut times = Vec::with_capacity(RUN_COUNT);
        for number in 0..RUN_COUNT {
            let sent = SentBatch {
                batch_id: format!("{step} {number}"),
                connection_id: Some("connection".to_owned()),
                base_revision: revision,
                change: SentChange::Operations {
                    operations: to_raw_value(&operations(number))?,
                    created_ids: Vec::new(),
                },
            };
            let start = Instant::now();
            let answer = service.accept(USER_ID, &diagram.id, sent).await?;
            times.push(milliseconds_since(start));
            let BatchAnswer::Confirmed(batch) = answer else {
                return Err(format!("{step} was not confirmed: {answer:?}").into());
            };
            revision = batch.revision;
        }
        print_times(step, times);
    }
    let document = write_compact_json(&diagram);
    let mut times = Vec::with_capacity(SAVE_COUNT);
    for _ in 0..SAVE_COUNT {
        let document = document.clone();
        let start = Instant::now();
        let saved = service
            .save_document(USER_ID, &diagram.id, revision, document)
            .await?;
        times.push(milliseconds_since(start));
        revision = saved.revision;
    }
    print_times("saving a whole document", times);
    let start = Instant::now();
    service.write_documents().await;
    println!(
        "writing the document         {:>8.3} ms",
        milliseconds_since(start)
    );
    database.close().await;
    Ok(())
}
