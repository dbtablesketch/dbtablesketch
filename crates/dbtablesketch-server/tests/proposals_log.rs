//! What somebody writes in a proposal or about one stays out of the log, over the real router and a
//! real database, with every log line at `trace` captured. The one test has a binary to
//! itself: a test beside it that logs without a subscriber can turn a line off for the whole process.

mod common;

use axum::http::StatusCode;
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::logging::log_subscriber;
use serde_json::json;

use common::captured_logs::CapturedLogs;
use common::discussion_steps::numbered_id;
use common::proposal_steps::{
    apply_body, declined, digest_on, read_proposals, send_apply, send_decline, send_delete,
    send_reopen,
};
use common::sharing_server::{LIBRARY_DOCUMENT, SharingServer};
use common::v1_proposals::{proposal_body, proposal_of, send_proposal};
use common::v1_requests::make_api_token;

const REASON: &str = "It is in the plan of next month.";

#[tokio::test]
async fn no_log_line_has_a_title_a_message_or_a_reason() {
    let server = SharingServer::start("proposals-log").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");
    let sent = proposal_of(&send_proposal(&server, &made.token, &proposal_body()).await);
    let proposal_id = sent["id"].as_str().expect("an id");
    let owner_token = &server.owner_token;
    let read = read_proposals(&server, owner_token, &format!("/{proposal_id}")).await;
    let digest = digest_on(LIBRARY_DOCUMENT, &read["ops"].to_string());
    declined(&server, owner_token, proposal_id, REASON).await;
    let closed = send_decline(
        &server,
        owner_token,
        proposal_id,
        &json!({ "reason": REASON }),
    )
    .await;
    assert_eq!(closed.status, StatusCode::CONFLICT);
    read_proposals(&server, owner_token, "?state=closed").await;
    send_reopen(&server, owner_token, proposal_id).await;
    for (digest, status) in [
        ("0".repeat(64), StatusCode::CONFLICT),
        (digest, StatusCode::OK),
    ] {
        let body = apply_body(&numbered_id(0xe1), &digest);
        let applied = send_apply(&server, owner_token, proposal_id, &body).await;
        assert_eq!(applied.status, status);
    }
    send_delete(&server, owner_token, proposal_id).await;

    assert!(!captured_logs.lines_with("").is_empty(), "it logs at all");
    for private in ["day of birth", "The catalog", "born_on", "the plan of"] {
        let line_count = captured_logs.lines_with(private).len();
        assert_eq!(line_count, 0, "lines with what somebody wrote");
    }
}
