//! `POST /v1/diagrams` and a proposal sent twice with an `Idempotency-Key` (AP-06.6, AP-06.7, AP-07.3), over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::extract::FromRef;
use axum::http::header::{LOCATION, RETRY_AFTER};
use axum::http::{HeaderValue, Method, StatusCode};
use dbtablesketch_server::error::AppError;
use dbtablesketch_server::features::api::idempotency::{
    IDEMPOTENCY_KEY_HEADER, IdempotencyService, KeyState, KeyedRequest, WhileFirstRuns,
};
use dbtablesketch_server::features::api_tokens::daily_clean_up::run_daily_token_clean_ups;
use dbtablesketch_server::features::api_tokens::service::ApiTokenService;
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::state::AppState;
use serde_json::{Value, json};
use tokio::task::{JoinHandle, JoinSet};

use common::clock_advancing_timer::ClockAdvancingTimer;
use common::sharing_server::{Answer, LIBRARY_ID, SharingServer, answer_of};
use common::team_server::TeamServer;
use common::v1_new_diagrams::{CREATE_PATH, diagram_count, id_of};
use common::v1_proposals::{decline, proposal_body, proposal_count, proposal_of, proposals_path};
use common::v1_requests::{assert_v1_answer, make_api_token, v1_request_with_body};
use common::{RunningServer, fixed_now, server_command};

/// Longer than any test waits for its place. No test waits for this to pass.
const LONG_PATIENCE: Duration = Duration::from_secs(600);

const KEY: &str = "nightly-import-1";

/// One table, and a view, which the import leaves out.
const SQL_WITH_A_VIEW: &str =
    "CREATE TABLE users (id int PRIMARY KEY);\nCREATE VIEW names AS SELECT id FROM users;";

fn body_of(sql: &str) -> String {
    json!({ "ddl": sql, "dialect": "mysql" }).to_string()
}

fn small_body() -> String {
    body_of("CREATE TABLE users (id int PRIMARY KEY);")
}

/// Sends the body with this key to a server with this state.
async fn send_with_key(state: AppState, token: &str, key: &str, body: String) -> Answer {
    send_to_path(state, CREATE_PATH, token, key, body).await
}

/// The same to another path.
async fn send_to_path(state: AppState, path: &str, token: &str, key: &str, body: String) -> Answer {
    let mut request = v1_request_with_body(Method::POST, path, Some(token), body);
    let key = HeaderValue::from_str(key).expect("the key fits a header");
    request.headers_mut().insert(IDEMPOTENCY_KEY_HEADER, key);
    let answer = answer_of(state, request).await;
    assert_v1_answer(&answer, path);
    answer
}

/// The diagram of an answer that has one.
fn diagram_of(answer: &Answer) -> Value {
    assert_eq!(answer.status, StatusCode::CREATED, "{}", answer.json());
    let diagram = answer.json()["data"].clone();
    let location = format!("{CREATE_PATH}/{}", id_of(&diagram));
    assert_eq!(answer.header(LOCATION), Some(location.as_str()));
    diagram
}

fn assert_refused(answer: &Answer, status: StatusCode, code: &str) {
    assert_eq!(answer.status, status, "{}", answer.json());
    assert_eq!(answer.error_code(), code);
}

/// The server's state with these places, which all its requests share.
fn state_with_places(server: &SharingServer, places: &Arc<ImportPlaces>) -> AppState {
    AppState {
        import_places: places.clone(),
        ..server.state()
    }
}

/// Waits until the condition holds, and fails the test when it never does.
async fn wait_until(what: &str, is_reached: impl AsyncFn() -> bool) {
    let started_at = Instant::now();
    while !is_reached().await {
        assert!(started_at.elapsed() < Duration::from_secs(60), "{what}");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

/// Sends the small body with [`KEY`] while no place is free, and answers once its import waits for one.
async fn start_waiting_request(
    server: &SharingServer,
    places: &Arc<ImportPlaces>,
    token: &str,
) -> JoinHandle<Answer> {
    let state = state_with_places(server, places);
    let token = token.to_owned();
    let request =
        tokio::spawn(async move { send_with_key(state, &token, KEY, small_body()).await });
    wait_until("the import waits", async || places.waiting_count() == 1).await;
    request
}

async fn read_write_token(server: &SharingServer) -> String {
    make_api_token(server, &server.owner_token, None, "read_write")
        .await
        .token
}

async fn key_count(server: &SharingServer) -> i64 {
    server
        .database
        .count("SELECT COUNT(*) FROM api_idempotency_keys", &[])
        .await
}

// AC: AP-06.6
#[tokio::test]
async fn ap_06_6_the_same_request_sent_again_gives_the_first_diagram_as_it_is_now() {
    let server = SharingServer::start("v1-key-again").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let body = body_of(SQL_WITH_A_VIEW);

    let first = diagram_of(&send_with_key(server.state(), &token, KEY, body.clone()).await);
    assert_ne!(first["skipped"], json!([]));
    server
        .database
        .execute(
            "UPDATE diagrams SET name = 'Renamed' WHERE id = ?",
            &[id_of(&first)],
        )
        .await;

    let mut expected = first.clone();
    expected["name"] = json!("Renamed");
    expected["warnings"] = json!([]);
    expected["skipped"] = json!([]);
    let again = diagram_of(&send_with_key(server.state(), &token, KEY, body.clone()).await);
    assert_eq!(again, expected);
    assert_eq!(diagram_count(&server).await, count_before + 1);

    // Without the header each request makes one.
    for _ in 0..2 {
        let request = v1_request_with_body(Method::POST, CREATE_PATH, Some(&token), body.clone());
        diagram_of(&answer_of(server.state(), request).await);
    }
    assert_eq!(diagram_count(&server).await, count_before + 3);
}

// AC: AP-06.6
#[tokio::test]
async fn ap_06_6_another_body_is_refused_and_another_token_has_keys_of_its_own() {
    let server = SharingServer::start("v1-key-other").await;
    let token = read_write_token(&server).await;
    let first = diagram_of(&send_with_key(server.state(), &token, KEY, small_body()).await);
    let count_before = diagram_count(&server).await;

    // Other white space is another body too.
    for body in [
        body_of("CREATE TABLE orders (id int);"),
        format!("{} ", small_body()),
    ] {
        let answer = send_with_key(server.state(), &token, KEY, body).await;
        assert_refused(
            &answer,
            StatusCode::UNPROCESSABLE_ENTITY,
            "idempotency_key_reused",
        );
    }
    assert_eq!(diagram_count(&server).await, count_before);

    let other_token = read_write_token(&server).await;
    let other = diagram_of(&send_with_key(server.state(), &other_token, KEY, small_body()).await);
    assert_ne!(other["id"], first["id"]);
    assert_eq!(diagram_count(&server).await, count_before + 1);
}

// AC: AP-06.6
#[tokio::test]
async fn ap_06_6_a_key_that_breaks_its_rule_is_refused_before_the_body_is_read() {
    let server = SharingServer::start("v1-key-rule").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let too_long = "k".repeat(256);
    for key in ["", "two words", too_long.as_str()] {
        for body in [small_body(), "no JSON".to_owned()] {
            let answer = send_with_key(server.state(), &token, key, body).await;
            assert_refused(&answer, StatusCode::UNPROCESSABLE_ENTITY, "invalid_fields");
            let field = &answer.json()["error"]["fields"][IDEMPOTENCY_KEY_HEADER];
            assert_eq!(field["code"], "idempotency_key_invalid");
        }
    }
    assert_eq!(diagram_count(&server).await, count_before);
    let longest = "k".repeat(255);
    diagram_of(&send_with_key(server.state(), &token, &longest, small_body()).await);
}

// AC: AP-06.6, AP-06.7
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ap_06_7_a_key_whose_client_hung_up_is_running_and_then_gives_the_diagram() {
    let server = SharingServer::start("v1-key-running").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let places = Arc::new(ImportPlaces::new(1, LONG_PATIENCE));
    let taken_place = places.take().await.expect("a place");
    let first = start_waiting_request(&server, &places, &token).await;
    // What a closed connection does to a request.
    first.abort();
    assert!(first.await.is_err(), "the first request has no answer");

    let state = state_with_places(&server, &places);
    let second = send_with_key(state.clone(), &token, KEY, small_body()).await;
    assert_refused(&second, StatusCode::CONFLICT, "still_creating");
    assert_eq!(second.header(RETRY_AFTER), Some("5"));
    let other_body = body_of("CREATE TABLE orders (id int);");
    let other = send_with_key(state.clone(), &token, KEY, other_body).await;
    assert_refused(
        &other,
        StatusCode::UNPROCESSABLE_ENTITY,
        "idempotency_key_reused",
    );
    assert_eq!(places.waiting_count(), 1, "neither of them waits");
    assert_eq!(diagram_count(&server).await, count_before);

    drop(taken_place);
    wait_until("the diagram is stored", async || {
        diagram_count(&server).await > count_before
    })
    .await;
    diagram_of(&send_with_key(state, &token, KEY, small_body()).await);
    assert_eq!(diagram_count(&server).await, count_before + 1);
}

// AC: AP-06.6
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn ap_06_6_requests_at_the_same_moment_make_one_diagram() {
    let server = SharingServer::start("v1-key-moment").await;
    let token = read_write_token(&server).await;
    let day = time::Duration::hours(24);
    // On the second day every key is there and too old, which is another way to take it.
    for (round, now) in [fixed_now(), fixed_now() + day].into_iter().enumerate() {
        server.clock.set(now);
        for key in ["first", "second", "third"] {
            let count_before = diagram_count(&server).await;
            let mut requests = JoinSet::new();
            for _ in 0..8 {
                let (state, token) = (server.state(), token.clone());
                requests
                    .spawn(async move { send_with_key(state, &token, key, small_body()).await });
            }
            let answers = requests.join_all().await;
            let last = diagram_of(&send_with_key(server.state(), &token, key, small_body()).await);
            for answer in &answers {
                if answer.status == StatusCode::CONFLICT {
                    assert_eq!(answer.error_code(), "still_creating");
                } else {
                    assert_eq!(diagram_of(answer)["id"], last["id"], "{key} {round}");
                }
            }
            assert!(
                answers
                    .iter()
                    .any(|answer| answer.status == StatusCode::CREATED),
                "{key} {round}: one of them makes it"
            );
            assert_eq!(
                diagram_count(&server).await,
                count_before + 1,
                "{key} {round}"
            );
        }
    }
}

// AC: AP-06.6
#[tokio::test]
async fn ap_06_6_after_24_hours_or_without_its_diagram_a_key_makes_a_new_one() {
    let server = SharingServer::start("v1-key-free").await;
    let token = read_write_token(&server).await;
    let send = async || diagram_of(&send_with_key(server.state(), &token, KEY, small_body()).await);
    let day = time::Duration::hours(24);

    let first = send().await;
    server
        .clock
        .set(fixed_now() + day - time::Duration::seconds(1));
    assert_eq!(send().await["id"], first["id"], "a second too early");
    server.clock.set(fixed_now() + day);
    let second = send().await;
    assert_ne!(second["id"], first["id"], "a day later");
    assert_eq!(send().await["id"], second["id"], "the key is new again");

    let path = format!("/api/diagrams/{}", id_of(&second));
    let deleted = server
        .send(Method::DELETE, &path, None, Some(&server.owner_token))
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let third = send().await;
    assert_ne!(third["id"], second["id"], "its diagram was deleted");
    assert_eq!(send().await["id"], third["id"]);
}

// AC: AP-06.6
#[tokio::test]
async fn ap_06_6_a_request_that_stores_nothing_frees_its_key() {
    let server = SharingServer::start("v1-key-failed").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;

    let unreadable = body_of("SELECT 1;");
    let refused = send_with_key(server.state(), &token, KEY, unreadable).await;
    assert_refused(&refused, StatusCode::UNPROCESSABLE_ENTITY, "invalid_schema");
    assert_eq!(key_count(&server).await, 0, "after a refusal");

    let places = Arc::new(ImportPlaces::new(1, Duration::from_millis(20)));
    let taken_place = places.take().await.expect("a place");
    let state = state_with_places(&server, &places);
    let busy = send_with_key(state, &token, KEY, small_body()).await;
    assert_refused(&busy, StatusCode::SERVICE_UNAVAILABLE, "busy");
    assert_eq!(key_count(&server).await, 0, "after waiting in vain");
    drop(taken_place);

    // The body fits, and the diagram made from it does not.
    let small_state = server.state().with_max_diagram_bytes(small_body().len());
    let too_large = send_with_key(small_state, &token, KEY, small_body()).await;
    assert_refused(
        &too_large,
        StatusCode::PAYLOAD_TOO_LARGE,
        "diagram_too_large",
    );
    assert_eq!(key_count(&server).await, 0, "after storing failed");
    assert_eq!(diagram_count(&server).await, count_before);

    diagram_of(&send_with_key(server.state(), &token, KEY, small_body()).await);
    assert_eq!(diagram_count(&server).await, count_before + 1);
}

// AC: AP-06.6
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ap_06_6_a_request_that_lost_its_key_stores_nothing() {
    let server = SharingServer::start("v1-key-lost").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let places = Arc::new(ImportPlaces::new(1, LONG_PATIENCE));
    let taken_place = places.take().await.expect("a place");
    let first = start_waiting_request(&server, &places, &token).await;
    // What another server on the same database does as it starts.
    let freed = IdempotencyService::from_ref(&server.state())
        .free_left_running()
        .await;
    assert_eq!(freed.expect("the keys are freed"), 1);
    // This one has places of its own, so it is not behind the first.
    let second = diagram_of(&send_with_key(server.state(), &token, KEY, small_body()).await);

    drop(taken_place);
    let answer = first.await.expect("the first request is answered");
    assert_refused(&answer, StatusCode::CONFLICT, "still_creating");
    assert_eq!(diagram_count(&server).await, count_before + 1);
    let again = diagram_of(&send_with_key(server.state(), &token, KEY, small_body()).await);
    assert_eq!(again["id"], second["id"]);
}

// AC: AP-06.6
#[tokio::test]
async fn ap_06_6_a_diagram_that_left_the_tokens_place_is_not_told_and_not_made_again() {
    let team_server = TeamServer::start("v1-key-moved").await;
    let server = &team_server.server;
    let token = read_write_token(server).await;
    let first = diagram_of(&send_with_key(server.state(), &token, KEY, small_body()).await);
    let count_before = diagram_count(server).await;
    team_server
        .change(
            "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
            &[&team_server.team_id, id_of(&first)],
        )
        .await;
    let answer = send_with_key(server.state(), &token, KEY, small_body()).await;
    assert_refused(&answer, StatusCode::NOT_FOUND, "not_found");
    assert!(!String::from_utf8_lossy(&answer.body).contains(id_of(&first)));
    assert_eq!(diagram_count(server).await, count_before);
}

// AC: AP-06.6
#[tokio::test]
async fn ap_06_6_keys_go_with_their_token_and_with_the_daily_clean_up() {
    let server = SharingServer::start("v1-key-clean-up").await;
    let kept = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let revoked = make_api_token(&server, &server.owner_token, None, "read_write").await;
    for made in [&kept, &revoked] {
        diagram_of(&send_with_key(server.state(), &made.token, KEY, small_body()).await);
    }
    // Before the next statement, which SQLite lets wait for a last use that is still being stored.
    server.settle_api_token_uses().await;
    assert_eq!(key_count(&server).await, 2);
    let path = format!("/api/account/tokens/{}", revoked.id);
    let answer = server
        .send(Method::DELETE, &path, None, Some(&server.owner_token))
        .await;
    assert_eq!(answer.status, StatusCode::NO_CONTENT);
    assert_eq!(key_count(&server).await, 1, "the token is gone");

    // A request that was let in just before its token was revoked.
    let late = KeyedRequest {
        token_id: revoked.id,
        key: KEY.to_owned(),
        body_hash: String::new(),
        while_first_runs: WhileFirstRuns::Refuse,
    };
    let keys = server.state().idempotency_keys;
    let refused = keys.take_idempotency_key(&late, fixed_now()).await;
    assert!(
        matches!(refused, Err(AppError::InvalidApiToken)),
        "{refused:?}"
    );

    // The first clean-up is a second too early, and the next one is a day later.
    server
        .clock
        .set(fixed_now() + time::Duration::hours(24) - time::Duration::seconds(1));
    for (days, expected_count) in [(1, 1), (2, 0)] {
        let started_at = server.state().clock.now();
        let timer = Arc::new(ClockAdvancingTimer::new(server.clock.clone(), days * 24));
        let clean_ups = tokio::spawn(run_daily_token_clean_ups(
            ApiTokenService::from_ref(&server.state()),
            IdempotencyService::from_ref(&server.state()),
            timer.clone(),
        ));
        timer.finished.notified().await;
        clean_ups.abort();
        server.clock.set(started_at);
        assert_eq!(key_count(&server).await, expected_count, "{days}");
    }
    let taken = KeyedRequest {
        token_id: kept.id,
        ..late
    };
    let state = keys.take_idempotency_key(&taken, fixed_now()).await;
    assert_eq!(state.expect("the key is free"), KeyState::Taken);
}

/// Sends a proposal for the library with [`KEY`].
async fn send_proposal_with_key(state: AppState, token: &str, body: String) -> Answer {
    send_to_path(state, &proposals_path(LIBRARY_ID), token, KEY, body).await
}

// AC: AP-07.3
#[tokio::test]
async fn ap_07_3_the_same_request_sent_again_gives_the_first_proposal_as_it_is_now() {
    let server = SharingServer::start("v1-key-proposal").await;
    let token = read_write_token(&server).await;
    let body = proposal_body().to_string();
    let send = async |body: String| send_proposal_with_key(server.state(), &token, body).await;
    let first = proposal_of(&send(body.clone()).await);
    assert_eq!(proposal_of(&send(body.clone()).await), first);

    decline(&server, &first, Some("Not this year.")).await;
    let again = proposal_of(&send(body.clone()).await);
    assert_eq!(again["id"], first["id"]);
    assert_eq!(again["state"], "declined");
    assert_eq!(again["decline_reason"], "Not this year.");

    let reused = send(format!("{body} ")).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    assert_refused(&reused, status, "idempotency_key_reused");
    assert_eq!(proposal_count(&server).await, 1);

    let path = proposals_path(LIBRARY_ID);
    let wrong_key = send_to_path(server.state(), &path, &token, "two words", body.clone()).await;
    assert_refused(&wrong_key, status, "invalid_fields");
    let field = &wrong_key.json()["error"]["fields"][IDEMPOTENCY_KEY_HEADER];
    assert_eq!(field["code"], "idempotency_key_invalid");

    // The key goes with its proposal.
    server.database.execute("DELETE FROM proposals", &[]).await;
    let second = proposal_of(&send(body).await);
    assert_ne!(second["id"], first["id"]);
    assert_eq!(proposal_count(&server).await, 1);
}

// AC: AP-07.3
#[tokio::test]
async fn ap_07_3_a_key_of_another_request_is_refused_whatever_its_body() {
    let server = SharingServer::start("v1-key-routes").await;
    let token = read_write_token(&server).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    let code = "idempotency_key_reused";
    let proposal_text = proposal_body().to_string();

    let second_diagram =
        diagram_of(&send_with_key(server.state(), &token, KEY, small_body()).await);
    let of_a_diagram = send_proposal_with_key(server.state(), &token, proposal_text.clone()).await;
    assert_refused(&of_a_diagram, status, code);
    assert_eq!(proposal_count(&server).await, 0);

    // The same bytes, for the library, another diagram and as a new diagram.
    let count_before = diagram_count(&server).await;
    let library_path = proposals_path(LIBRARY_ID);
    let other_path = proposals_path(id_of(&second_diagram));
    let send = async |path: &str| {
        let body = proposal_text.clone();
        send_to_path(server.state(), path, &token, "second", body).await
    };
    proposal_of(&send(&library_path).await);
    assert_refused(&send(&other_path).await, status, code);
    let small = send_with_key(server.state(), &token, "second", small_body()).await;
    assert_refused(&small, status, code);
    assert_eq!(proposal_count(&server).await, 1);
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AP-07.3
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ap_07_3_a_key_is_taken_while_its_proposal_waits_and_free_after_a_refusal() {
    let server = SharingServer::start("v1-key-proposal-running").await;
    let token = read_write_token(&server).await;
    let failing = json!({ "title": "Nothing", "patch": {
        "ops": [{ "op": "table.delete", "id": "nobody" }] } });
    let refused = send_proposal_with_key(server.state(), &token, failing.to_string()).await;
    let status = StatusCode::UNPROCESSABLE_ENTITY;
    assert_refused(&refused, status, "invalid_schema");
    assert_eq!(key_count(&server).await, 0, "after a refusal");

    let places = Arc::new(ImportPlaces::new(1, LONG_PATIENCE));
    let taken_place = places.take().await.expect("a place");
    let state = state_with_places(&server, &places);
    let body = proposal_body().to_string();
    let first = tokio::spawn({
        let (state, token, body) = (state.clone(), token.clone(), body.clone());
        async move { send_proposal_with_key(state, &token, body).await }
    });
    wait_until("the patch waits", async || places.waiting_count() == 1).await;
    // What a closed connection does to a request.
    first.abort();
    assert!(first.await.is_err(), "the first request has no answer");
    let second = send_proposal_with_key(state.clone(), &token, body.clone()).await;
    assert_refused(&second, StatusCode::CONFLICT, "still_creating");
    assert_eq!(second.header(RETRY_AFTER), Some("5"));
    assert_eq!(proposal_count(&server).await, 0);

    drop(taken_place);
    wait_until("the proposal is stored", async || {
        proposal_count(&server).await > 0
    })
    .await;
    proposal_of(&send_proposal_with_key(state, &token, body).await);
    assert_eq!(proposal_count(&server).await, 1);
}

// AC: AP-06.6
#[tokio::test]
async fn ap_06_6_a_server_that_starts_frees_the_keys_the_last_one_left_running() {
    let mut server = SharingServer::start("v1-key-restart").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    // Not of a day that the daily clean-up takes, which also runs at the start.
    let insert_key = "INSERT INTO api_idempotency_keys (token_id, key, body_hash, created_at) \
         VALUES (?, ?, 'hash', '2999-01-01T00:00:00Z')";
    for key in ["running", "made"] {
        let values = [made.id.as_str(), key];
        server.database.execute(insert_key, &values).await;
    }
    let give_diagram = "UPDATE api_idempotency_keys SET diagram_id = (SELECT id FROM diagrams) \
         WHERE key = 'made'";
    server.database.execute(give_diagram, &[]).await;
    server.database.database.close().await;

    let running_server = RunningServer::start(|port| {
        let mut command = server_command();
        command
            .args(["--host", "127.0.0.1", "--port", &port.to_string()])
            .envs(server.database.binary_environment());
        command
    });
    // It answers only once it has freed them.
    let mut connection = TcpStream::connect(running_server.address).expect("a connection");
    connection
        .set_read_timeout(Some(Duration::from_secs(60)))
        .expect("a read timeout");
    write!(
        connection,
        "GET /api/health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
    )
    .expect("the request is sent");
    let mut answer = String::new();
    connection
        .read_to_string(&mut answer)
        .expect("the answer is read");
    assert!(answer.starts_with("HTTP/1.1 200"), "{answer}");
    drop(running_server);

    server.database.reopen().await;
    let keys = server
        .database
        .text_rows("SELECT key FROM api_idempotency_keys", &[])
        .await;
    assert_eq!(keys, [["made"]]);
}
