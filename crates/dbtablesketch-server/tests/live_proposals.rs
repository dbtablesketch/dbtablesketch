//! Proposals over the live connection: that a sent one changes nothing of the diagram (PR-01.1), and what
//! each stored write tells and to whom. SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is
//! set. No assertion message prints what is in a proposal.

mod common;

use std::collections::BTreeMap;

use axum::http::{Method, StatusCode};
use futures_util::future::join_all;
use serde_json::{Value, json};
use tokio_tungstenite::tungstenite::Message;

use common::discussion_steps::numbered_id;
use common::document_answers::upload_thumbnail;
use common::live_client::{LiveClient, LiveServer, batch_message, rename_diagram};
use common::proposal_steps::{
    apply_body, digest_on, everything_but_proposals, library_proposals_path,
};
use common::sharing_server::{
    Answer, LIBRARY_DOCUMENT, LIBRARY_ID, MEMBER_EMAIL, OWNER_EMAIL, OWNER_NAME,
};
use common::team_server::MEMBER_USER_ID;
use common::v1_proposals::{
    add_open_proposal, add_proposal_sent_by, proposal_body, proposal_of, proposals_path,
};
use common::v1_requests::{make_api_token, v1_request_with_body};

const MEMBER_NAME: &str = "Grace Hopper";

/// The code of a connection to a diagram that its person has no level on.
const DIAGRAM_MISSING: u16 = 4404;

/// How many proposals are declined at the same time.
const DECLINED_AT_ONCE: u64 = 20;

/// How many proposals are declined once the level is gone.
const LATER_DECISIONS: u64 = 5;

/// A token of the owner's that may send proposals.
async fn owners_api_token(live: &LiveServer) -> String {
    let owner_token = &live.server.owner_token;
    let made = make_api_token(&live.server, owner_token, None, "read_write").await;
    made.token
}

/// A program sends a proposal for the library to the server that people are connected to.
async fn program_sends(
    live: &LiveServer,
    api_token: &str,
    idempotency_key: &str,
    body: &Value,
) -> Answer {
    let path = proposals_path(LIBRARY_ID);
    let mut request = v1_request_with_body(Method::POST, &path, Some(api_token), body.to_string());
    let idempotency_key = idempotency_key.parse().expect("the key is a header");
    request
        .headers_mut()
        .insert("idempotency-key", idempotency_key);
    live.send_request(request).await
}

/// Decides about a proposal, or deletes it without a decision.
async fn decide(
    live: &LiveServer,
    session_token: &str,
    proposal_id: &str,
    decision: Option<(&str, Value)>,
) -> Answer {
    let Some((decision, body)) = decision else {
        let path = library_proposals_path(&format!("/{proposal_id}"));
        return live.send(Method::DELETE, &path, None, session_token).await;
    };
    let path = library_proposals_path(&format!("/{proposal_id}/{decision}"));
    let body = (!body.is_null()).then(|| body.to_string());
    live.send(Method::POST, &path, body.as_deref(), session_token)
        .await
}

async fn owner_declines(live: &LiveServer, number: u64) {
    let decision = Some(("decline", json!({ "reason": "Not now." })));
    let owner_token = &live.server.owner_token;
    let declined = decide(live, owner_token, &numbered_id(number), decision).await;
    assert_eq!(declined.status, StatusCode::OK);
}

fn event(proposal_id: &str, change: &str, user_name: &str, open_count: u64) -> Value {
    json!({ "type": "proposal", "proposal_id": proposal_id, "change": change,
        "user_name": user_name, "open_count": open_count })
}

/// Everything but the proposals, and the tokens, which have the time they were last used.
async fn everything_else(live: &LiveServer) -> BTreeMap<String, Vec<String>> {
    let mut contents = everything_but_proposals(&live.server).await;
    for table_name in ["api_tokens", "api_idempotency_keys"] {
        contents.remove(table_name).expect("the table is there");
    }
    contents
}

// AC: PR-01.1
#[tokio::test]
async fn pr_01_1_a_sent_proposal_changes_nothing_of_the_diagram_and_no_batch_goes_out() {
    let live = LiveServer::start("proposal-sent").await;
    live.grant(Some("view")).await;
    live.server.tag_version("First", "", 1).await;
    upload_thumbnail(&live.server).await;
    let api_token = owners_api_token(&live).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    // A change that is not in the stored document yet, so there is a batch too.
    owner
        .send(batch_message(1, 1, rename_diagram("Lending")))
        .await;
    for client in [&mut owner, &mut member] {
        assert_eq!(client.receive().await["type"], "batch");
    }
    let contents_before = everything_else(&live).await;
    for table_name in [
        "diagram_batches",
        "diagram_documents",
        "diagram_thumbnails",
        "diagram_versions",
        "diagrams",
    ] {
        let rows = &contents_before[table_name];
        assert!(!rows.is_empty(), "nothing in {table_name}");
    }
    let stored_before = live.stored().await;

    let sent = program_sends(&live, &api_token, "first", &proposal_body()).await;
    let proposal = proposal_of(&sent);
    let proposal_id = proposal["id"].as_str().expect("an id");

    for client in [&mut owner, &mut member] {
        // Before anything else, and nothing after it.
        let expected = event(proposal_id, "sent", OWNER_NAME, 1);
        assert_eq!(client.receive().await, expected);
        client.assert_was_told_nothing(2).await;
    }
    let contents_after = everything_else(&live).await;
    for (table_name, rows) in &contents_before {
        assert!(contents_after[table_name] == *rows, "{table_name} changed");
    }
    assert!(live.stored().await == stored_before);
}

/// The next message of both, which has to be the same.
async fn both_receive(owner: &mut LiveClient, member: &mut LiveClient) -> Value {
    let told = owner.receive().await;
    assert!(member.receive().await == told, "both are told the same");
    told
}

#[tokio::test]
async fn each_stored_write_is_told_with_who_did_it_and_how_many_are_open() {
    let live = LiveServer::start("proposal-writes").await;
    live.grant(Some("edit")).await;
    let api_token = owners_api_token(&live).await;
    let (owner_token, member_token) = (&live.server.owner_token, &live.server.member_token);
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    let mut heard = Vec::new();

    let mut proposal_ids = Vec::new();
    for (key, open_count) in [("first", 1), ("second", 2)] {
        let sent = program_sends(&live, &api_token, key, &proposal_body()).await;
        let proposal = proposal_of(&sent);
        let proposal_id = proposal["id"].as_str().expect("an id").to_owned();
        let told = both_receive(&mut owner, &mut member).await;
        assert_eq!(told, event(&proposal_id, "sent", OWNER_NAME, open_count));
        heard.push(told);
        proposal_ids.push(proposal_id);
    }
    let (first_id, second_id) = (&proposal_ids[0], &proposal_ids[1]);

    let read = live
        .send(
            Method::GET,
            &library_proposals_path(&format!("/{first_id}")),
            None,
            owner_token,
        )
        .await;
    let digest = digest_on(LIBRARY_DOCUMENT, &read.json()["ops"].to_string());
    let applying = apply_body(&numbered_id(0xe1), &digest);
    let decline = json!({ "reason": "It is in the plan of next month." });
    let steps = [
        (
            member_token,
            first_id,
            Some(("decline", decline)),
            "declined",
            MEMBER_NAME,
            1,
        ),
        (
            member_token,
            first_id,
            Some(("reopen", Value::Null)),
            "reopened",
            MEMBER_NAME,
            2,
        ),
        (
            owner_token,
            first_id,
            Some(("apply", applying)),
            "applied",
            OWNER_NAME,
            1,
        ),
        (member_token, second_id, None, "deleted", MEMBER_NAME, 0),
        // A closed one is not among the open ones, and is told as well.
        (owner_token, first_id, None, "deleted", OWNER_NAME, 0),
    ];
    for (session_token, proposal_id, decision, change, user_name, open_count) in steps {
        let answer = decide(&live, session_token, proposal_id, decision).await;
        assert!(answer.status.is_success(), "{change}: {}", answer.status);
        if change == "applied" {
            // Whoever hears that it is applied has its changes already.
            let batch = both_receive(&mut owner, &mut member).await;
            assert_eq!(batch["type"], "batch");
            assert_eq!(batch["batch_id"], numbered_id(0xe1));
        }
        let told = both_receive(&mut owner, &mut member).await;
        assert_eq!(told, event(proposal_id, change, user_name, open_count));
        heard.push(told);
    }
    for client in [&mut owner, &mut member] {
        client.assert_was_told_nothing(2).await;
    }
    let heard = json!(heard).to_string();
    for private in [
        OWNER_EMAIL,
        MEMBER_EMAIL,
        "day of birth",
        "born_on",
        "the plan of",
    ] {
        assert!(!heard.contains(private), "something private was told");
    }
}

#[tokio::test]
async fn what_is_refused_or_stores_nothing_is_told_to_nobody() {
    let live = LiveServer::start("proposal-silence").await;
    live.grant(Some("comment")).await;
    let api_token = owners_api_token(&live).await;
    let sent = program_sends(&live, &api_token, "first", &proposal_body()).await;
    let proposal = proposal_of(&sent);
    let proposal_id = proposal["id"].as_str().expect("an id");
    for number in [1, 2] {
        add_open_proposal(&live.server, &numbered_id(number)).await;
    }
    owner_declines(&live, 2).await;
    let (owner_token, member_token) = (&live.server.owner_token, &live.server.member_token);
    let mut owner = live.owner_joins(1).await;

    // The same request again is answered with the first proposal.
    let again = program_sends(&live, &api_token, "first", &proposal_body()).await;
    assert!(proposal_of(&again) == proposal);
    let mut without_change = proposal_body();
    without_change["patch"]["ops"] = json!([]);
    let refused = program_sends(&live, &api_token, "empty", &without_change).await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);

    let decline = || Some(("decline", json!({ "reason": null })));
    let reopen = || Some(("reopen", Value::Null));
    let outdated = apply_body(&numbered_id(0xe1), &"0".repeat(64));
    let (open_id, closed_id, missing_id) = (numbered_id(1), numbered_id(2), numbered_id(3));
    for (session_token, proposal_id, decision, status) in [
        (owner_token, open_id.as_str(), reopen(), StatusCode::OK),
        (owner_token, &closed_id, decline(), StatusCode::CONFLICT),
        (
            owner_token,
            proposal_id,
            Some(("apply", outdated)),
            StatusCode::CONFLICT,
        ),
        (owner_token, &missing_id, decline(), StatusCode::NOT_FOUND),
        (owner_token, &missing_id, reopen(), StatusCode::NOT_FOUND),
        (owner_token, &missing_id, None, StatusCode::NOT_FOUND),
        (member_token, &open_id, decline(), StatusCode::FORBIDDEN),
        (member_token, &closed_id, reopen(), StatusCode::FORBIDDEN),
        // It is nobody's own.
        (member_token, &open_id, None, StatusCode::FORBIDDEN),
    ] {
        let answer = decide(&live, session_token, proposal_id, decision).await;
        assert_eq!(answer.status, status);
    }
    owner.assert_was_told_nothing(1).await;
}

#[tokio::test]
async fn the_last_number_told_is_the_newest() {
    let live = LiveServer::start("proposal-numbers").await;
    for number in 1..=DECLINED_AT_ONCE {
        add_open_proposal(&live.server, &numbered_id(number)).await;
    }
    let mut owner = live.owner_joins(1).await;
    join_all((1..=DECLINED_AT_ONCE).map(|number| owner_declines(&live, number))).await;
    let mut last_open_count = DECLINED_AT_ONCE;
    for _ in 0..DECLINED_AT_ONCE {
        let told = owner.receive().await;
        assert_eq!(told["change"], "declined");
        let open_count = told["open_count"].as_u64().expect("a number");
        assert!(open_count <= last_open_count, "an older number came later");
        last_open_count = open_count;
    }
    assert_eq!(last_open_count, 0);
    owner.assert_was_told_nothing(1).await;
}

#[tokio::test]
async fn a_decision_is_told_also_when_the_browser_hangs_up_meanwhile() {
    let live = LiveServer::start("proposal-hung-up").await;
    add_open_proposal(&live.server, &numbered_id(1)).await;
    let mut owner = live.owner_joins(1).await;
    let database = &live.server.database;
    let holding = database.hold_diagram(LIBRARY_ID).await;
    tokio::select! {
        () = owner_declines(&live, 1) => panic!("the diagram is held"),
        () = database.wait_for_waiting_writes(1) => {}
    }
    holding.commit().await;
    let expected = event(&numbered_id(1), "declined", OWNER_NAME, 0);
    assert_eq!(owner.receive().await, expected);
}

#[tokio::test]
async fn at_view_every_write_is_told_and_at_none_nothing_is() {
    let live = LiveServer::start("proposal-levels").await;
    live.grant(Some("comment")).await;
    for number in 1..=LATER_DECISIONS + 2 {
        add_proposal_sent_by(&live.server, &numbered_id(number), MEMBER_USER_ID).await;
    }
    let mut member = live.member_joins(1).await;
    owner_declines(&live, 1).await;
    let expected = event(&numbered_id(1), "declined", OWNER_NAME, LATER_DECISIONS + 1);
    assert_eq!(member.receive().await, expected);

    live.change_level(Some("view")).await;
    let access = member.receive().await;
    assert_eq!(access, json!({ "type": "access", "access": "view" }));
    owner_declines(&live, 2).await;
    let expected = event(&numbered_id(2), "declined", OWNER_NAME, LATER_DECISIONS);
    assert_eq!(member.receive().await, expected);

    // Also not of the proposals they sent themselves.
    live.change_level(None).await;
    for number in 3..=LATER_DECISIONS + 2 {
        owner_declines(&live, number).await;
    }
    assert_eq!(member.receive_close_code().await, DIAGRAM_MISSING);
}

#[tokio::test]
async fn a_connection_that_is_busy_as_the_level_ends_lets_nothing_through_afterwards() {
    let live = LiveServer::start("proposal-lost-level").await;
    live.grant(Some("edit")).await;
    for number in 1..=LATER_DECISIONS {
        add_open_proposal(&live.server, &numbered_id(number)).await;
    }
    let mut member = live.member_joins(1).await;
    for number in 1..=20 {
        member
            .send(batch_message(number, 1, rename_diagram("Busy")))
            .await;
    }
    live.change_level(None).await;
    for number in 1..=LATER_DECISIONS {
        owner_declines(&live, number).await;
    }
    loop {
        match member.next_frame().await {
            Some(Message::Text(text)) => {
                let message: Value = serde_json::from_str(&text).expect("a message is JSON");
                assert!(message["type"] != "proposal", "a proposal came through");
            }
            Some(Message::Close(Some(frame))) => {
                assert_eq!(u16::from(frame.code), DIAGRAM_MISSING);
                break;
            }
            Some(_) => {}
            None => panic!("the connection ended without a code"),
        }
    }
}
