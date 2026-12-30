//! How long sending and applying a proposal take on a diagram of 2,000 tables (AP-07.1, PR-04.1), each from
//! the request to its answer. SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set.
//!
//! The times are printed and not judged: no criterion has a limit for them. They say something in an
//! optimized build alone, which CI runs beside the other tests:
//!
//! ```text
//! cargo test --release -p dbtablesketch-server --test proposal_speed -- --nocapture
//! ```
//!
//! Without optimization the same steps run on fewer tables.

mod common;

use std::time::Instant;

use axum::http::{Method, StatusCode};
use dbtablesketch_core::file_format::write_compact_json;
use large_diagram::diagram_with_tables;
use serde_json::{Value, json};

use common::discussion_steps::numbered_id;
use common::proposal_steps::{apply_body, digest_on};
use common::sharing_server::SharingServer;
use common::v1_diagrams::create_diagram;
use common::v1_proposals::{proposal_of, proposals_path};
use common::v1_requests::{make_api_token, v1_request_with_body};

// The examples of the core measure with the same one, and need more of it.
#[allow(dead_code)]
#[path = "../../dbtablesketch-core/examples/large_diagram/mod.rs"]
mod large_diagram;

const IS_OPTIMIZED: bool = !cfg!(debug_assertions);

/// How many tables the diagram has.
const TABLE_COUNT: usize = if IS_OPTIMIZED { 2_000 } else { 50 };

/// How many proposals are sent and applied, one after the other.
const PROPOSAL_COUNT: u64 = if IS_OPTIMIZED { 10 } else { 2 };

/// Prints the median and the slowest time.
fn print_times(step: &str, mut times: Vec<f64>) {
    times.sort_by(f64::total_cmp);
    let (median, slowest) = (times[times.len() / 2], times[times.len() - 1]);
    println!("{step:<24} {median:>9.3} ms, slowest {slowest:>9.3} ms");
}

/// A column, another name for one and a table with a relationship.
fn body_of(number: u64) -> Value {
    json!({ "title": format!("Change {number}"), "patch": { "version": 1, "ops": [
        { "op": "column.add", "table_id": format!("table-{number}"),
            "column": { "id": "added", "name": "added" } },
        { "op": "column.update", "id": format!("column-{number}-3"),
            "set": { "name": format!("renamed_{number}") } },
        { "op": "table.add", "table": { "id": "new", "name": format!("new_{number}"), "columns": [
            { "id": "new_id", "name": "id" }] } },
        { "op": "relationship.add", "relationship": { "id": "link", "kind": "many_to_one",
            "from": { "table_id": "new", "column_ids": ["new_id"] },
            "to": { "table_id": format!("table-{number}"),
                "column_ids": [format!("column-{number}-0")] } } },
    ] } })
}

#[tokio::test(flavor = "multi_thread")]
async fn a_proposal_for_a_large_diagram_is_sent_and_applied() {
    let server = SharingServer::start("proposal-speed").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let owner_token = Some(server.owner_token.as_str());
    let mut diagram = diagram_with_tables(TABLE_COUNT);
    diagram.id = numbered_id(0x2000);
    let document = write_compact_json(&diagram);
    println!("{TABLE_COUNT} tables, {} bytes of JSON", document.len());
    let document: Value = serde_json::from_str(&document).expect("the document is JSON");
    create_diagram(&server, &document).await;
    let diagram_path = format!("/api/diagrams/{}", diagram.id);

    let mut sending_times = Vec::new();
    let mut applying_times = Vec::new();
    for number in 1..=PROPOSAL_COUNT {
        let path = proposals_path(&diagram.id);
        let body = body_of(number).to_string();
        let request = v1_request_with_body(Method::POST, &path, Some(&made.token), body);
        let start = Instant::now();
        let answer = server.send_request(request).await;
        sending_times.push(start.elapsed().as_secs_f64() * 1_000.0);
        let proposal = proposal_of(&answer);

        // The review is the browser's work, so it is not measured.
        let proposal_id = proposal["id"].as_str().expect("an id");
        let proposal_path = format!("{diagram_path}/proposals/{proposal_id}");
        let mut answers = Vec::new();
        for path in [&diagram_path, &proposal_path] {
            let read = server.send(Method::GET, path, None, owner_token).await;
            assert_eq!(read.status, StatusCode::OK);
            answers.push(read.json());
        }
        let digest = digest_on(
            &answers[0]["document"].to_string(),
            &answers[1]["ops"].to_string(),
        );
        let body = apply_body(&numbered_id(0x2100 + number), &digest).to_string();
        let apply_path = format!("{proposal_path}/apply");
        let start = Instant::now();
        let answer = server
            .send(Method::POST, &apply_path, Some(&body), owner_token)
            .await;
        applying_times.push(start.elapsed().as_secs_f64() * 1_000.0);
        assert_eq!(answer.status, StatusCode::OK, "{}", answer.json());
    }
    print_times("sending a proposal", sending_times);
    print_times("applying a proposal", applying_times);
}
