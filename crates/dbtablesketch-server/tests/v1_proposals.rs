//! `POST /v1/diagrams/{diagram_id}/proposals` (AP-07.1, AP-07.2, PR-01.4 and the bounds of AP-10.5 and
//! AP-10.6), over the real router and a real database (SQLite, or PostgreSQL when
//! `DBTABLESKETCH_TEST_DATABASE_URL` is set). Every refusal is looked at for what it stored: nothing.

mod common;

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::http::header::{CONTENT_TYPE, RETRY_AFTER};
use axum::http::{Method, StatusCode};
use dbtablesketch_core::import::LARGEST_IMPORT_BYTES;
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::features::proposals::proposal::MOST_OPEN_PROPOSALS;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};

use common::discussion_steps::numbered_id;
use common::fixed_now;
use common::live_client::{LiveServer, batch_message};
use common::sharing_server::{Answer, LIBRARY_ID, SharingServer, answer_of};
use common::team_server::{MEMBER_USER_ID, TeamServer, grant_path};
use common::v1_proposals::{
    add_open_proposal, proposal_body, proposal_count, proposal_of, proposal_path, proposals_path,
    send_proposal,
};
use common::v1_requests::{assert_v1_answer, make_api_token, v1_get, v1_request_with_body};

/// Longer than any test waits for its place. No test waits for this to pass.
const LONG_PATIENCE: Duration = Duration::from_secs(600);

async fn read_write_token(server: &SharingServer) -> String {
    make_api_token(server, &server.owner_token, None, "read_write")
        .await
        .token
}

/// A proposal of these operations.
fn body_with(operations: &Value) -> Value {
    json!({ "title": "Change the library", "patch": { "ops": operations } })
}

/// Sends the text as a proposal for the library to a server with this state.
async fn send_to_state(state: AppState, token: &str, body: String) -> Answer {
    let path = proposals_path(LIBRARY_ID);
    let answer = answer_of(
        state,
        v1_request_with_body(Method::POST, &path, Some(token), body),
    )
    .await;
    assert_v1_answer(&answer, &path);
    answer
}

/// Checks that the answer is this refusal and that there are still so many proposals.
async fn assert_refused(
    server: &SharingServer,
    answer: &Answer,
    status: StatusCode,
    code: &str,
    count_before: i64,
) {
    assert_eq!(answer.status, status, "{}", answer.json());
    assert_eq!(answer.error_code(), code);
    assert_eq!(proposal_count(server).await, count_before, "{code}");
}

// AC: AP-07.1
#[tokio::test]
async fn ap_07_1_a_sent_proposal_is_answered_and_read_again() {
    let server = SharingServer::start("v1-proposal-sent").await;
    let token = read_write_token(&server).await;
    let diagram_before = server.owner_diagram().await;
    let sent = proposal_of(&send_proposal(&server, &token, &proposal_body()).await);
    let id = sent["id"].as_str().expect("an id");
    assert_eq!(
        sent,
        json!({
            "id": id,
            "diagram_id": LIBRARY_ID,
            "title": "Add the day of birth",
            "message": "The catalog shows it.",
            "state": "open",
            "created_at": "2026-12-13T09:30:00Z",
            "expires_at": "2027-01-12T09:30:00Z",
            "closed_at": null,
            "decline_reason": null,
            "applied_revision": null,
            "applied_version_id": null,
            "counts": { "added": 1, "changed": 1, "removed": 0, "layout": 0 },
            "url": format!("/d/{LIBRARY_ID}?proposal={id}"),
        })
    );
    let read = v1_get(&server, &proposal_path(id), Some(&token)).await;
    assert_eq!(read.status, StatusCode::OK);
    assert_eq!(read.json()["data"], sent);
    assert_eq!(server.owner_diagram().await, diagram_before);

    // What is stored came through the API, from the token's person, with an id of the server's.
    let rows = server
        .database
        .text_rows("SELECT sent_through, patch FROM proposals", &[])
        .await;
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0][0], "api");
    let operations: Value = serde_json::from_str(&rows[0][1]).expect("the patch is JSON");
    assert_eq!(operations[0]["column"]["name"], "born_on");
    assert_ne!(operations[0]["column"]["id"], "born_on");
    let own_count =
        "SELECT COUNT(*) FROM proposals WHERE sent_by = (SELECT owner_user_id FROM diagrams)";
    assert_eq!(server.database.count(own_count, &[]).await, 1);
}

// AC: AP-07.2
#[tokio::test]
async fn ap_07_2_it_needs_read_write_and_the_level_comment() {
    let team_server = TeamServer::start("v1-proposal-rights").await;
    let server = &team_server.server;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    let session = server.member_token.as_str();
    let made = make_api_token(server, session, team_id, "read_write").await;
    let read_only = make_api_token(server, session, team_id, "read").await;
    let personal = make_api_token(server, session, None, "read_write").await;
    let grantee = format!("users/{MEMBER_USER_ID}");

    let missing = (StatusCode::NOT_FOUND, "not_found");
    // Without a level a body that is wrong is answered as a right one.
    for body in [proposal_body(), json!({ "title": "" })] {
        let answer = send_proposal(server, &made.token, &body).await;
        assert_refused(server, &answer, missing.0, missing.1, 0).await;
    }
    for level in ["view", "comment", "edit", "admin"] {
        let granted = team_server.owner_grants(&grantee, level).await;
        assert!(granted.status.is_success(), "{level}");
        let count_before = proposal_count(server).await;

        let of_reader = send_proposal(server, &read_only.token, &proposal_body()).await;
        let scope_refusal = (StatusCode::FORBIDDEN, "insufficient_scope");
        assert_refused(
            server,
            &of_reader,
            scope_refusal.0,
            scope_refusal.1,
            count_before,
        )
        .await;
        let elsewhere = send_proposal(server, &personal.token, &proposal_body()).await;
        assert_refused(server, &elsewhere, missing.0, missing.1, count_before).await;

        let answer = send_proposal(server, &made.token, &proposal_body()).await;
        if level == "view" {
            let forbidden = (StatusCode::FORBIDDEN, "forbidden");
            assert_refused(server, &answer, forbidden.0, forbidden.1, count_before).await;
        } else {
            proposal_of(&answer);
            assert_eq!(proposal_count(server).await, count_before + 1, "{level}");
        }
    }
}

// AC: AP-07.2
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ap_07_2_a_level_that_ends_while_the_patch_waits_stores_nothing() {
    let team_server = TeamServer::start("v1-proposal-late").await;
    let server = &team_server.server;
    let team_id = Some(team_server.team_id.as_str());
    team_server.set_role(MEMBER_USER_ID, "member").await;
    team_server.move_library_into_team().await;
    let made = make_api_token(server, &server.member_token, team_id, "read_write").await;
    let grantee = format!("users/{MEMBER_USER_ID}");
    for (later_level, status, code) in [
        (Some("view"), StatusCode::FORBIDDEN, "forbidden"),
        (None, StatusCode::NOT_FOUND, "not_found"),
    ] {
        let granted = team_server.owner_grants(&grantee, "comment").await;
        assert!(granted.status.is_success());
        let places = Arc::new(ImportPlaces::new(1, LONG_PATIENCE));
        let taken_place = places.take().await.expect("a place");
        let state = AppState {
            import_places: places.clone(),
            ..server.state()
        };
        let token = made.token.clone();
        let sending =
            tokio::spawn(
                async move { send_to_state(state, &token, proposal_body().to_string()).await },
            );
        let started_at = Instant::now();
        while places.waiting_count() == 0 {
            assert!(started_at.elapsed() < Duration::from_secs(60), "it waits");
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        let changed = match later_level {
            Some(level) => team_server.owner_grants(&grantee, level).await,
            None => {
                let path = grant_path(&grantee);
                team_server.owner_sends(Method::DELETE, &path, None).await
            }
        };
        assert!(changed.status.is_success());
        drop(taken_place);
        let answer = sending.await.expect("the request is answered");
        assert_refused(server, &answer, status, code, 0).await;
    }
}

// AC: PR-01.4
#[tokio::test]
async fn pr_01_4_each_wrong_field_is_named_and_nothing_is_stored() {
    let server = SharingServer::start("v1-proposal-fields").await;
    let token = read_write_token(&server).await;
    let too_deep = (0..63).fold(json!(1), |inner, _| json!([inner]));
    for (field, value, code) in [
        ("title", json!(null), "title_required"),
        ("title", json!(" \n "), "title_required"),
        ("title", json!("a".repeat(81)), "title_too_long"),
        ("title", json!(7), "title_invalid"),
        ("title", json!("a\0b"), "title_invalid"),
        ("message", json!("a".repeat(2_001)), "message_too_long"),
        ("message", json!(["Why"]), "message_invalid"),
        ("message", json!("a\0b"), "message_invalid"),
        ("patch", json!(null), "patch_invalid"),
        ("patch", json!({ "ops": [] }), "patch_invalid"),
        (
            "patch",
            json!({ "ops": [{ "op": "table.add", "table": too_deep }] }),
            "patch_too_deep",
        ),
        ("color", json!("red"), "unknown_field"),
    ] {
        let mut body = proposal_body();
        body[field] = value;
        let answer = send_proposal(&server, &token, &body).await;
        let status = StatusCode::UNPROCESSABLE_ENTITY;
        assert_refused(&server, &answer, status, "invalid_fields", 0).await;
        let fields = answer.json()["error"]["fields"].clone();
        assert_eq!(fields[field]["code"], code, "{field}");
        assert_eq!(fields.as_object().map(serde_json::Map::len), Some(1));
    }
    let every_field = json!({ "title": "", "message": 1, "patch": { "version": 2 } });
    let answer = send_proposal(&server, &token, &every_field).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    assert_refused(&server, &answer, status, "invalid_fields", 0).await;
    let fields = answer.json()["error"]["fields"].clone();
    for (field, code) in [
        ("title", "title_required"),
        ("message", "message_invalid"),
        ("patch.version", "patch_version_unknown"),
    ] {
        assert_eq!(fields[field]["code"], code);
    }

    // The longest texts, in characters of four bytes, and a message that says nothing.
    let title = "\u{1f600}".repeat(80);
    let message = "\u{1f600}".repeat(2_000);
    let mut body = proposal_body();
    body["title"] = json!(format!("  {title}\n"));
    body["message"] = json!(message);
    let sent = proposal_of(&send_proposal(&server, &token, &body).await);
    assert_eq!(sent["title"], json!(title));
    assert_eq!(sent["message"], json!(message));
    body["message"] = json!(" ");
    let sent = proposal_of(&send_proposal(&server, &token, &body).await);
    assert_eq!(sent["message"], json!(null));
}

// AC: PR-01.4
#[tokio::test]
async fn pr_01_4_a_diagram_with_100_open_proposals_takes_no_other() {
    let server = SharingServer::start("v1-proposal-many").await;
    let token = read_write_token(&server).await;
    let most = u64::try_from(MOST_OPEN_PROPOSALS).expect("a small number");
    for number in 1..=most {
        add_open_proposal(&server, &numbered_id(number)).await;
    }
    let refused = send_proposal(&server, &token, &proposal_body()).await;
    let status = StatusCode::CONFLICT;
    assert_refused(
        &server,
        &refused,
        status,
        "too_many_proposals",
        MOST_OPEN_PROPOSALS,
    )
    .await;

    // Once they have expired they count no longer.
    server.clock.set(fixed_now() + time::Duration::days(30));
    proposal_of(&send_proposal(&server, &token, &proposal_body()).await);
    assert_eq!(proposal_count(&server).await, MOST_OPEN_PROPOSALS + 1);
}

// AC: AP-07.1, PR-01.2
#[tokio::test]
async fn ap_07_1_a_patch_that_does_not_fit_or_changes_nothing_is_refused() {
    let server = SharingServer::start("v1-proposal-patches").await;
    let token = read_write_token(&server).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    let rename =
        |name: &str| json!({ "op": "table.update", "id": "authors", "set": { "name": name } });

    let failing = json!([rename("writers"), { "op": "table.delete", "id": "nobody" }]);
    let answer = send_proposal(&server, &token, &body_with(&failing)).await;
    assert_refused(&server, &answer, status, "invalid_schema", 0).await;
    let error = answer.json()["error"].clone();
    assert_eq!(error["op_index"], 1);
    let message = error["message"].as_str().expect("a message");
    assert!(message.contains("nobody"), "{message}");

    let same = send_proposal(&server, &token, &body_with(&json!([rename("authors")]))).await;
    assert_refused(&server, &same, status, "no_changes", 0).await;

    // The diagram was saved by a later version of the app.
    let database = &server.database;
    let stored = database
        .text("SELECT document FROM diagram_documents", &[])
        .await;
    let mut document: Value = serde_json::from_str(&stored).expect("the document is JSON");
    document["format_version"] = json!(999);
    let changed = database
        .execute(
            "UPDATE diagram_documents SET document = ?",
            &[&document.to_string()],
        )
        .await;
    assert_eq!(changed, 1);
    let newer = send_proposal(&server, &token, &proposal_body()).await;
    assert_refused(&server, &newer, status, "format_too_new", 0).await;
}

// AC: AP-07.1
#[tokio::test]
async fn ap_07_1_a_body_that_is_no_json_object_is_refused() {
    let server = SharingServer::start("v1-proposal-bodies").await;
    let token = read_write_token(&server).await;
    for body in ["", "no JSON", "[1]"] {
        let answer = send_to_state(server.state(), &token, body.to_owned()).await;
        let status = StatusCode::BAD_REQUEST;
        assert_refused(&server, &answer, status, "invalid_json", 0).await;
    }
    let path = proposals_path(LIBRARY_ID);
    let body = proposal_body().to_string();
    let mut request = v1_request_with_body(Method::POST, &path, Some(&token), body);
    request.headers_mut().remove(CONTENT_TYPE);
    let answer = server.send_request(request).await;
    assert_v1_answer(&answer, &path);
    let status = StatusCode::UNSUPPORTED_MEDIA_TYPE;
    assert_refused(&server, &answer, status, "unsupported_media_type", 0).await;
}

// AC: AP-10.5
#[tokio::test]
async fn ap_10_5_a_patch_a_body_or_a_diagram_that_is_too_large_is_refused() {
    let server = SharingServer::start("v1-proposal-sizes").await;
    let token = read_write_token(&server).await;
    let status = StatusCode::PAYLOAD_TOO_LARGE;

    let comment = "a".repeat(LARGEST_IMPORT_BYTES + 1);
    let update = json!([{ "op": "table.update", "id": "authors", "set": { "comment": comment } }]);
    let answer = send_proposal(&server, &token, &body_with(&update)).await;
    assert_refused(&server, &answer, status, "schema_too_large", 0).await;

    // The first server does not take the body. The second one does, but the library is longer than its
    // diagrams may be already, and the patch makes it longer still.
    let body = proposal_body().to_string();
    for max_diagram_bytes in [body.len() - 1, body.len()] {
        let state = server.state().with_max_diagram_bytes(max_diagram_bytes);
        let answer = send_to_state(state, &token, body.clone()).await;
        assert_refused(&server, &answer, status, "diagram_too_large", 0).await;
    }
}

// AC: AP-07.3, AP-10.6
#[tokio::test]
async fn ap_10_6_a_patch_runs_among_the_imports_and_can_find_no_place() {
    let server = SharingServer::start("v1-proposal-busy").await;
    let token = read_write_token(&server).await;
    let places = Arc::new(ImportPlaces::new(1, Duration::from_millis(20)));
    let state = || AppState {
        import_places: places.clone(),
        ..server.state()
    };
    let taken_place = places.take().await.expect("a place");
    let busy = send_to_state(state(), &token, proposal_body().to_string()).await;
    let status = StatusCode::SERVICE_UNAVAILABLE;
    assert_refused(&server, &busy, status, "busy", 0).await;
    assert_eq!(busy.header(RETRY_AFTER), Some("30"));
    drop(taken_place);
    proposal_of(&send_to_state(state(), &token, proposal_body().to_string()).await);
    assert_eq!(proposal_count(&server).await, 1);
}

// AC: PR-01.2
#[tokio::test]
async fn pr_01_2_the_patch_runs_on_the_diagram_with_every_confirmed_batch() {
    let live = LiveServer::start("v1-proposal-live").await;
    let token = read_write_token(&live.server).await;
    let mut owner = live.owner_joins(1).await;
    let table = json!([{ "op": "table.add", "position": { "x": 2_000, "y": 0 }, "table": {
        "id": "0193b8a0-0000-7000-8000-00000000f001", "name": "shelves", "columns": [
            { "id": "0193b8a0-0000-7000-8000-00000000f002", "name": "id", "primary_key": true },
        ] } }]);
    owner.send(batch_message(1, 1, table)).await;
    let confirmed = owner.receive().await;
    assert_eq!(confirmed["type"], "batch", "{confirmed}");

    let column = json!([{ "op": "column.add", "table_id": "0193b8a0-0000-7000-8000-00000000f001",
        "column": { "id": "floor", "name": "floor" } }]);
    let path = proposals_path(LIBRARY_ID);
    let body = body_with(&column).to_string();
    let request = v1_request_with_body(Method::POST, &path, Some(&token), body);
    let sent = proposal_of(&live.send_request(request).await);
    assert_eq!(sent["counts"]["added"], 1);
}
