//! Steps of the tests with proposals at `/v1` (AP-07).

use axum::http::header::LOCATION;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::{AccessLevel, LevelCheck};
use dbtablesketch_server::features::auth::clock::Clock;
use dbtablesketch_server::features::proposals::repository::DeclineOutcome;
use serde_json::{Value, json};

use super::discussion_steps::owner_user_id;
use super::sharing_server::{Answer, LIBRARY_ID, SharingServer};
use super::v1_requests::{assert_v1_answer, v1_request_with_body};

/// The proposal of [`add_example_proposal`], which the example of a route with a proposal's id names.
pub const EXAMPLE_PROPOSAL_ID: &str = "0193b8a0-0000-7000-8000-00000000e001";

/// The stored patch of the proposals that a test puts straight in the table: a new column of the library.
pub const STORED_PATCH: &str =
    r#"[{"op":"column.add","table_id":"books","column":{"id":"books.isbn","name":"isbn"}}]"#;

/// Where proposals for a diagram are sent.
pub fn proposals_path(diagram_id: &str) -> String {
    format!("/v1/diagrams/{diagram_id}/proposals")
}

/// Where one proposal is read.
pub fn proposal_path(proposal_id: &str) -> String {
    format!("/v1/proposals/{proposal_id}")
}

/// A proposal that adds a column to a table of the library.
pub fn proposal_body() -> Value {
    json!({
        "title": "Add the day of birth",
        "message": "The catalog shows it.",
        "patch": { "version": 1, "ops": [{ "op": "column.add", "table_id": "authors",
            "column": { "id": "born_on", "name": "born_on" } }] },
    })
}

/// Stores an open proposal for the library straight in the table, sent by nobody who still has an account.
pub async fn add_open_proposal(server: &SharingServer, proposal_id: &str) {
    server
        .database
        .execute(
            "INSERT INTO proposals (id, diagram_id, title, patch, first_changes, added_count, \
             changed_count, removed_count, layout_count, sent_through, created_at, expires_at, state) \
             VALUES (?, ?, 'Example', ?, '{}', 1, 0, 0, 0, 'api', '2026-12-13T09:30:00Z', \
             '2027-01-12T09:30:00Z', 'open')",
            &[proposal_id, LIBRARY_ID, STORED_PATCH],
        )
        .await;
}

/// As [`add_open_proposal`], sent by this person.
pub async fn add_proposal_sent_by(server: &SharingServer, proposal_id: &str, user_id: &str) {
    add_open_proposal(server, proposal_id).await;
    server
        .database
        .execute(
            "UPDATE proposals SET sent_by = ? WHERE id = ?",
            &[user_id, proposal_id],
        )
        .await;
}

/// Stores the proposal that the examples name.
pub async fn add_example_proposal(server: &SharingServer) {
    add_open_proposal(server, EXAMPLE_PROPOSAL_ID).await;
}

/// Sends the body as a proposal for the library, and checks what every answer has.
pub async fn send_proposal(server: &SharingServer, token: &str, body: &Value) -> Answer {
    let path = proposals_path(LIBRARY_ID);
    let request = v1_request_with_body(Method::POST, &path, Some(token), body.to_string());
    let answer = server.send_request(request).await;
    assert_v1_answer(&answer, &path);
    answer
}

/// The proposal of an answer that has a new one, or the first one of its key.
pub fn proposal_of(answer: &Answer) -> Value {
    assert_eq!(answer.status, StatusCode::CREATED, "{}", answer.json());
    let proposal = answer.json()["data"].clone();
    let location = proposal_path(proposal["id"].as_str().expect("a proposal has an id"));
    assert_eq!(answer.header(LOCATION), Some(location.as_str()));
    proposal
}

/// How many proposals the server has, of every diagram and in every state.
pub async fn proposal_count(server: &SharingServer) -> i64 {
    server
        .database
        .count("SELECT COUNT(*) FROM proposals", &[])
        .await
}

/// The owner of the library declines the open proposal now, with this reason.
pub async fn decline(server: &SharingServer, proposal: &Value, reason: Option<&str>) {
    let proposal_id = proposal["id"].as_str().expect("a proposal has an id");
    let owner_user_id = owner_user_id(server).await;
    let outcome = server
        .state()
        .proposals
        .decline_proposal(
            LevelCheck::new(&owner_user_id, AccessLevel::Edit),
            LIBRARY_ID,
            proposal_id,
            reason,
            server.clock.now(),
        )
        .await
        .expect("the store answers");
    assert!(matches!(outcome, DeclineOutcome::Declined(_)));
}
