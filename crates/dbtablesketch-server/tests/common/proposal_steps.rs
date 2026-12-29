//! Steps of the tests with proposals in the app, `/api` (PR-04 to PR-07).

use std::collections::BTreeMap;

use axum::http::{Method, StatusCode};
use serde_json::{Value, json};

use super::sharing_server::{Answer, LIBRARY_ID, SharingServer};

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
