//! Steps of the tests with proposals in the app, `/api` (PR-04 to PR-07).

use std::collections::BTreeMap;

use axum::http::{Method, StatusCode};
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use dbtablesketch_server::features::access::route_rules::{ROUTE_RULES, RouteRule};
use serde_json::{Value, json};

use super::sharing_server::{Answer, LIBRARY_ID, SharingServer};
use super::v1_proposals::add_open_proposal;

/// Every route of proposals in the app.
pub fn proposal_rules() -> Vec<&'static RouteRule> {
    let rules: Vec<_> = ROUTE_RULES
        .iter()
        .filter(|rule| rule.path.starts_with("/proposals"))
        .collect();
    assert!(!rules.is_empty());
    rules
}

/// Below the library's proposals: a proposal's id, a decision about it, or a query with its `?`.
pub fn library_proposals_path(rest: &str) -> String {
    format!("/api/diagrams/{LIBRARY_ID}/proposals{rest}")
}

/// Reads below the library's proposals, which has to be there.
pub async fn read_proposals(server: &SharingServer, session_token: &str, rest: &str) -> Value {
    let path = library_proposals_path(rest);
    let answer = server
        .send(Method::GET, &path, None, Some(session_token))
        .await;
    assert_eq!(answer.status, StatusCode::OK, "{path}");
    answer.json()
}

/// The ids of the proposals of a page, in its order.
pub fn ids_of(page: &Value) -> Vec<&str> {
    page["proposals"]
        .as_array()
        .expect("a page has proposals")
        .iter()
        .map(|proposal| proposal["id"].as_str().expect("a proposal has an id"))
        .collect()
}

/// The time and the random bytes of a review, which depends on neither once the operations have ids.
struct ReviewEnvironment;

impl CoreEnvironment for ReviewEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

/// The review of a stored patch on this document, as a browser's own core makes it.
pub fn review_on(document: &str, patch: &str) -> Value {
    review_since(document, patch, &Value::Null)
}

/// As [`review_on`], with what was edited since the review that listed `first_changes`.
pub fn review_since(document: &str, patch: &str, first_changes: &Value) -> Value {
    let mut core = Core::new("0.0.0");
    let mut call = |request_type: &str, payload: Value| {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        let answer = core
            .handle_message(&request, &mut ReviewEnvironment)
            .into_iter()
            .find(|message| message["id"] == 1)
            .expect("an answer");
        assert_eq!(answer["ok"], json!(true), "{request_type}: {answer}");
        answer["result"].clone()
    };
    let bytes = Bytes::marker_of(document.as_bytes());
    call("open", json!({ "bytes": bytes }));
    let operations: Value = serde_json::from_str(patch).expect("the patch is JSON");
    let payload = json!({ "ops": operations, "first_changes": first_changes, "snap_step": 12 });
    call("patch.review", payload)
}

/// The document with the patch, as the review shows it.
pub fn document_of_review(review: &Value) -> String {
    let Bytes(bytes) = Bytes::from_json(&review["bytes"]).expect("the document of the review");
    String::from_utf8(bytes).expect("the document is a text")
}

/// The digest of [`review_on`], which an apply sends.
pub fn digest_on(document: &str, patch: &str) -> String {
    let review = review_on(document, patch);
    review["digest"].as_str().expect("a digest").to_owned()
}

pub fn apply_body(batch_id: &str, digest: &str) -> Value {
    json!({ "batch_id": batch_id, "digest": digest })
}

/// Applies the library's proposal with this body.
pub async fn send_apply(
    server: &SharingServer,
    session_token: &str,
    proposal_id: &str,
    body: &Value,
) -> Answer {
    let path = library_proposals_path(&format!("/{proposal_id}/apply"));
    server
        .send(
            Method::POST,
            &path,
            Some(&body.to_string()),
            Some(session_token),
        )
        .await
}

/// Applies a proposal for any diagram as the app does: reads both, makes the review and sends its digest.
pub async fn apply_as_reviewed(
    server: &SharingServer,
    session_token: &str,
    diagram_id: &str,
    proposal_id: &str,
    batch_id: &str,
) -> Answer {
    let diagram_path = format!("/api/diagrams/{diagram_id}");
    let proposal_path = format!("{diagram_path}/proposals/{proposal_id}");
    let read = async |path: &str| {
        let answer = server
            .send(Method::GET, path, None, Some(session_token))
            .await;
        assert_eq!(answer.status, StatusCode::OK, "{path}");
        answer.json()
    };
    let document = read(&diagram_path).await["document"].to_string();
    let proposal = read(&proposal_path).await;
    let review = review_since(
        &document,
        &proposal["ops"].to_string(),
        &proposal["first_changes"],
    );
    let digest = review["digest"].as_str().expect("a digest");
    server
        .send(
            Method::POST,
            &format!("{proposal_path}/apply"),
            Some(&apply_body(batch_id, digest).to_string()),
            Some(session_token),
        )
        .await
}

/// Stores an open proposal of nobody for the library, with this title and patch.
pub async fn add_proposal_with_patch(
    server: &SharingServer,
    proposal_id: &str,
    title: &str,
    patch: &str,
) {
    add_open_proposal(server, proposal_id).await;
    let sql = "UPDATE proposals SET title = ?, patch = ? WHERE id = ?";
    let changed = server
        .database
        .execute(sql, &[title, patch, proposal_id])
        .await;
    assert_eq!(changed, 1);
}

/// The library's revision and its document with every batch, as every reader gets it.
pub async fn stored_library(server: &SharingServer) -> (i64, String) {
    let stored = server.state().diagrams.find(LIBRARY_ID).await;
    let stored = stored
        .expect("the diagram is read")
        .expect("the diagram is there");
    (stored.revision, stored.document)
}

/// Every row of every table but the sessions, which a request can renew.
pub async fn everything_but_sessions(server: &SharingServer) -> BTreeMap<String, Vec<String>> {
    let mut contents = server.database.contents().await;
    contents.remove("sessions").expect("the table is there");
    contents
}

/// Declines the library's proposal with this body.
pub async fn send_decline(
    server: &SharingServer,
    session_token: &str,
    proposal_id: &str,
    body: &Value,
) -> Answer {
    let path = library_proposals_path(&format!("/{proposal_id}/decline"));
    server
        .send(
            Method::POST,
            &path,
            Some(&body.to_string()),
            Some(session_token),
        )
        .await
}

/// Declines the library's open proposal for this reason and answers it as it is then.
pub async fn declined(
    server: &SharingServer,
    session_token: &str,
    proposal_id: &str,
    reason: &str,
) -> Value {
    let body = json!({ "reason": reason });
    let answer = send_decline(server, session_token, proposal_id, &body).await;
    assert_eq!(answer.status, StatusCode::OK);
    answer.json()
}

pub async fn send_reopen(server: &SharingServer, session_token: &str, proposal_id: &str) -> Answer {
    let path = library_proposals_path(&format!("/{proposal_id}/reopen"));
    server
        .send(Method::POST, &path, None, Some(session_token))
        .await
}

pub async fn send_delete(server: &SharingServer, session_token: &str, proposal_id: &str) -> Answer {
    let path = library_proposals_path(&format!("/{proposal_id}"));
    server
        .send(Method::DELETE, &path, None, Some(session_token))
        .await
}

/// Every row of every table but the proposals and the sessions, which a request can renew: the diagram,
/// its document, versions and batches among them.
pub async fn everything_but_proposals(server: &SharingServer) -> BTreeMap<String, Vec<String>> {
    let mut contents = server.database.contents().await;
    for table_name in ["proposals", "sessions"] {
        contents.remove(table_name).expect("the table is there");
    }
    contents
}
