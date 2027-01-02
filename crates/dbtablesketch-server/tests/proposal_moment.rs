//! Two people who decide about a proposal at the same moment (PR-04.7), and what else can come between the
//! review of an apply and its write: a change of somebody else, a level that ends, and a browser that hangs
//! up. Each request goes to a server of its own on one database, as with several instances, unless a test
//! says otherwise. SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set, where the two wait
//! for one row on two connections.

mod common;

use std::time::Duration;

use axum::extract::FromRef;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::access::level::AccessLevel;
use dbtablesketch_server::features::live::live_diagram::{JoinAnswer, LiveEvent};
use dbtablesketch_server::features::live::service::LiveService;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};

use common::discussion_steps::{change_library, grant_member, numbered_id, owner_user_id};
use common::proposal_steps::{
    add_proposal_with_patch, apply_body, digest_on, everything_but_sessions,
    library_proposals_path, read_proposals, stored_library,
};
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, OWNER_NAME, SharingServer, answer_of, request_for,
};
use common::team_server::MEMBER_USER_ID;

const PATCH: &str =
    r#"[{"op":"column.add","table_id":"books","column":{"id":"books.isbn","name":"isbn"}}]"#;

async fn start(test_name: &str) -> SharingServer {
    let server = SharingServer::start(&format!("moment-{test_name}")).await;
    grant_member(&server, LIBRARY_ID, AccessLevel::Edit).await;
    add_proposal_with_patch(&server, &numbered_id(1), "Add the ISBN", PATCH).await;
    server
}

/// What somebody decides.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Decision {
    /// As the batch with this number.
    Apply(u64),
    Decline,
}

/// Sends the decision about the proposal to this server.
async fn decide(state: AppState, session_token: String, decision: Decision) -> Answer {
    let (path, body) = match decision {
        Decision::Apply(batch_number) => {
            let digest = digest_on(LIBRARY_DOCUMENT, PATCH);
            ("apply", apply_body(&numbered_id(batch_number), &digest))
        }
        Decision::Decline => ("decline", json!({ "reason": "Not this year." })),
    };
    let path = library_proposals_path(&format!("/{}/{path}", numbered_id(1)));
    let request = request_for(
        Method::POST,
        &path,
        Some(&body.to_string()),
        Some(&session_token),
    );
    answer_of(state, request).await
}

/// Checks that one of the two decisions was made, whichever came first, and that the other one heard so.
async fn assert_one_decision(
    server: &SharingServer,
    decisions: [(Decision, &Answer, Value); 2],
    case: &str,
) {
    let [first, second] = decisions;
    let (winner, loser) = if first.1.status == StatusCode::OK {
        (first, second)
    } else {
        (second, first)
    };
    let (made, answer, closed_by) = winner;
    assert_eq!(answer.status, StatusCode::OK, "{case}: {}", answer.json());
    let refused = loser.1;
    assert_eq!(refused.status, StatusCode::CONFLICT, "{case}");
    let error = &refused.json()["error"];
    assert_eq!(error["code"], "proposal_closed", "{case}");
    let is_applied = matches!(made, Decision::Apply(_));
    let state = if is_applied { "applied" } else { "declined" };
    assert_eq!(error["state"], state, "{case}");
    assert_eq!(error["closed_by"], closed_by, "{case}");

    // The diagram has the patch at most once, and as many versions.
    let expected_count = i64::from(is_applied);
    for sql in [
        "SELECT COUNT(*) FROM diagram_batches",
        "SELECT COUNT(*) FROM diagram_versions",
    ] {
        let count = server.database.count(sql, &[]).await;
        assert_eq!(count, expected_count, "{case}: {sql}");
    }
    let (revision, document) = stored_library(server).await;
    assert_eq!(revision, 1 + expected_count, "{case}");
    let column_count = document.matches(r#""name":"isbn""#).count();
    assert_eq!(column_count, usize::from(is_applied), "{case}");
    let proposal =
        read_proposals(server, &server.owner_token, &format!("/{}", numbered_id(1))).await;
    assert_eq!(proposal["state"], state, "{case}");
    assert_eq!(proposal["closed_by"], closed_by, "{case}");
}

// AC: PR-04.7
#[tokio::test]
async fn pr_04_7_two_decisions_at_the_same_moment_make_one() {
    for decisions in [
        [Decision::Apply(0xb1), Decision::Apply(0xb2)],
        [Decision::Apply(0xb1), Decision::Decline],
        [Decision::Decline, Decision::Apply(0xb1)],
    ] {
        for is_one_server in [false, true] {
            let case = format!("{decisions:?}, one server: {is_one_server}");
            let server = start("two").await;
            let owner = json!({ "id": owner_user_id(&server).await, "name": OWNER_NAME, "avatar_id": null });
            let member = json!({ "id": MEMBER_USER_ID, "name": "Grace Hopper", "avatar_id": null });
            let first_state = server.state();
            let second_state = if is_one_server {
                first_state.clone()
            } else {
                server.state()
            };
            // Both are reviewed and judged as open, and then wait to write.
            let held = server.database.hold_diagram(LIBRARY_ID).await;
            let first = tokio::spawn(decide(
                first_state,
                server.owner_token.clone(),
                decisions[0],
            ));
            server.database.wait_for_waiting_writes(1).await;
            let second = tokio::spawn(decide(
                second_state,
                server.member_token.clone(),
                decisions[1],
            ));
            // On one server a second apply waits for the first one's answer, and not in the database.
            let is_second_in_database = !is_one_server || decisions.contains(&Decision::Decline);
            let waiting_count = 1 + u32::from(is_second_in_database);
            server.database.wait_for_waiting_writes(waiting_count).await;
            held.commit().await;
            let first = first.await.expect("the first request ends");
            let second = second.await.expect("the second request ends");
            assert_one_decision(
                &server,
                [
                    (decisions[0], &first, owner),
                    (decisions[1], &second, member),
                ],
                &case,
            )
            .await;
        }
    }
}

// AC: PR-04.7
#[tokio::test]
async fn pr_04_7_a_server_that_was_not_told_of_the_first_decision_yet_hears_of_it() {
    for (first_decision, second_decision) in [
        (Decision::Apply(0xb1), Decision::Apply(0xb2)),
        (Decision::Apply(0xb1), Decision::Decline),
        (Decision::Decline, Decision::Apply(0xb1)),
    ] {
        let case = format!("{first_decision:?}, then {second_decision:?}");
        let server = start("other-server").await;
        let owner_id = owner_user_id(&server).await;
        // The second server has the diagram open as it was before.
        let second_state = server.state();
        let live = LiveService::from_ref(&second_state);
        let joined = live.join(&owner_id, LIBRARY_ID, 1).await;
        assert!(matches!(joined, Ok(JoinAnswer::Joined(_))), "{case}");
        let first = decide(server.state(), server.owner_token.clone(), first_decision).await;
        let second = decide(second_state, server.member_token.clone(), second_decision).await;
        assert_eq!(first.status, StatusCode::OK, "{case}");
        let owner = json!({ "id": owner_id, "name": OWNER_NAME, "avatar_id": null });
        let member = json!({ "id": MEMBER_USER_ID, "name": "Grace Hopper", "avatar_id": null });
        assert_one_decision(
            &server,
            [
                (first_decision, &first, owner),
                (second_decision, &second, member),
            ],
            &case,
        )
        .await;
    }
}

// AC: VH-07.1
#[tokio::test]
async fn vh_07_1_a_change_that_another_server_stores_just_before_is_in_the_version() {
    let server = start("change-first").await;
    let owner_id = owner_user_id(&server).await;
    let held = server.database.hold_diagram(LIBRARY_ID).await;
    let operations = json!([{ "op": "table.update", "id": "events", "set": { "name": "talks" } }]);
    let change = change_library(&server, &owner_id, operations);
    let apply = async {
        server.database.wait_for_waiting_writes(1).await;
        let applying = tokio::spawn(decide(
            server.state(),
            server.member_token.clone(),
            Decision::Apply(0xb1),
        ));
        server.database.wait_for_waiting_writes(2).await;
        held.commit().await;
        applying.await.expect("the request ends")
    };
    let ((), answer) = tokio::join!(change, apply);
    assert_eq!(answer.status, StatusCode::OK, "{}", answer.json());
    assert_eq!(answer.json()["revision"], 3);
    let versions = server
        .database
        .text_rows(
            "SELECT CAST(revision AS TEXT), document FROM diagram_versions",
            &[],
        )
        .await;
    assert_eq!(versions.len(), 1);
    assert_eq!(versions[0][0], "2");
    assert!(versions[0][1].contains(r#""name":"talks""#));
    assert!(!versions[0][1].contains("isbn"));
    let (_, document) = stored_library(&server).await;
    assert!(document.contains(r#""name":"talks""#) && document.contains("isbn"));
}

// AC: PR-04.1, VH-07.2
#[tokio::test]
async fn pr_04_1_whoever_loses_edit_between_the_review_and_the_write_applies_nothing() {
    let server = start("level-ends").await;
    let contents_before = everything_but_sessions(&server).await;
    let mut held = server.database.hold_diagram(LIBRARY_ID).await;
    let applying = tokio::spawn(decide(
        server.state(),
        server.member_token.clone(),
        Decision::Apply(0xb1),
    ));
    server.database.wait_for_waiting_writes(1).await;
    held.execute(
        "UPDATE diagram_user_grants SET level = 'comment' WHERE user_id = ?",
        &[MEMBER_USER_ID],
    )
    .await;
    held.commit().await;
    let answer = applying.await.expect("the request ends");
    assert_eq!(answer.status, StatusCode::FORBIDDEN);
    assert_eq!(answer.error_code(), "forbidden");
    let mut contents_after = everything_but_sessions(&server).await;
    // The level that ended is the one difference.
    let grants = contents_before["diagram_user_grants"].clone();
    contents_after.insert("diagram_user_grants".to_owned(), grants);
    assert!(contents_after == contents_before);
}

// AC: PR-04.1
#[tokio::test]
async fn pr_04_1_an_apply_whose_browser_hung_up_is_stored_and_told() {
    let server = start("hung-up").await;
    let owner_id = owner_user_id(&server).await;
    let state = server.state();
    let live = LiveService::from_ref(&state);
    let Ok(JoinAnswer::Joined(mut seat)) = live.join(&owner_id, LIBRARY_ID, 1).await else {
        panic!("the owner joins");
    };
    let held = server.database.hold_diagram(LIBRARY_ID).await;
    let applying = tokio::spawn(decide(
        state.clone(),
        server.member_token.clone(),
        Decision::Apply(0xb1),
    ));
    server.database.wait_for_waiting_writes(1).await;
    applying.abort();
    assert!(applying.await.is_err_and(|error| error.is_cancelled()));
    held.commit().await;
    let event = tokio::time::timeout(Duration::from_secs(20), seat.events.recv()).await;
    let Ok(Some(LiveEvent::Batch(told))) = event else {
        panic!("the batch is told");
    };
    assert_eq!(told.batch.batch_id, numbered_id(0xb1));
    let proposal = read_proposals(
        &server,
        &server.owner_token,
        &format!("/{}", numbered_id(1)),
    )
    .await;
    assert_eq!(proposal["state"], "applied");
    assert_eq!(proposal["applied_revision"], 2);
}
