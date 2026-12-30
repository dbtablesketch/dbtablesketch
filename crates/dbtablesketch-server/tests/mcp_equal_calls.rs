//! A call of `create_diagram` sent twice (MC-04.5): equal calls of one token within 24 hours make one
//! diagram, also when the first one's client is gone, over the real router and a real database (SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set). No assertion message prints a token.

mod common;

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{Duration, Instant};

use async_trait::async_trait;
use axum::http::{Method, StatusCode};
use dbtablesketch_server::features::auth::clock::Timer;
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::state::AppState;
use dbtablesketch_server::{build_router, serve};
use serde_json::{Value, json};
use tokio::io::AsyncWriteExt;
use tokio::net::{TcpListener, TcpStream};
use tokio::task::{JoinHandle, JoinSet};

use common::fixed_now;
use common::mcp_answers::{
    MarkedAnswer, ToolAnswer, call_tool, call_tool_in_state, marked_answer, quoted_line,
};
use common::mcp_requests::{NEWEST_REVISION, mcp_message};
use common::sharing_server::SharingServer;
use common::team_server::TeamServer;
use common::v1_new_diagrams::diagram_count;
use common::v1_requests::make_api_token;

const TOOL_NAME: &str = "create_diagram";

/// What an answer says when the call made nothing new.
const SENT_BEFORE: &str = "The same call was sent before";

/// Longer than any test waits for its place. No test waits for this to pass.
const LONG_PATIENCE: Duration = Duration::from_secs(600);

/// One table, and a view, which the import leaves out.
const SQL_WITH_A_VIEW: &str =
    "CREATE TABLE users (id int PRIMARY KEY);\nCREATE VIEW names AS SELECT id FROM users;";

fn shop() -> Value {
    json!({ "ddl": SQL_WITH_A_VIEW, "dialect": "mysql", "name": "Shop" })
}

async fn read_write_token(server: &SharingServer) -> String {
    make_api_token(server, &server.owner_token, None, "read_write")
        .await
        .token
}

/// Checks whether the call made the diagram or found it, and gives the answer.
fn assert_made(answer: ToolAnswer, is_new: bool, case: &str) -> MarkedAnswer {
    let answer = marked_answer(&answer.success(case));
    let is_told_as_new = !answer.outside.contains(SENT_BEFORE);
    assert_eq!(is_told_as_new, is_new, "{case}: {}", answer.outside);
    answer
}

/// Calls the tool, and gives the id of the diagram it made or found.
async fn id_from(
    server: &SharingServer,
    token: &str,
    arguments: Value,
    is_new: bool,
    case: &str,
) -> String {
    let answer = call_tool(server, TOOL_NAME, arguments, token).await;
    quoted_line(&assert_made(answer, is_new, case), "id")
}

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

/// Sends the call beside the test, to a server in this state.
fn start_call(state: AppState, token: &str) -> JoinHandle<ToolAnswer> {
    let token = token.to_owned();
    tokio::spawn(async move { call_tool_in_state(state, TOOL_NAME, shop(), Some(&token)).await })
}

/// Counts the waits and ends each at once.
#[derive(Default)]
struct CountingTimer(AtomicUsize);

#[async_trait]
impl Timer for CountingTimer {
    async fn wait(&self, _: Duration) {
        self.0.fetch_add(1, Ordering::Relaxed);
        tokio::task::yield_now().await;
    }
}

// AC: MC-04.5
#[tokio::test]
async fn mc_04_5_the_same_call_gives_the_first_diagram_as_it_is_now() {
    let server = SharingServer::start("mcp-equal-again").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let first = call_tool(&server, TOOL_NAME, shop(), &token).await;
    let first = assert_made(first, true, "the first");
    assert!(first.outside.contains("as you wrote it"));
    let diagram_id = quoted_line(&first, "id");
    server
        .database
        .execute(
            "UPDATE diagrams SET name = 'Renamed' WHERE id = ?",
            &[&diagram_id],
        )
        .await;

    // With an argument that is `null`, which is as good as left out.
    let mut with_null = shop();
    with_null["patch"] = Value::Null;
    for (arguments, case) in [(shop(), "again"), (with_null, "with null")] {
        let again = call_tool(&server, TOOL_NAME, arguments, &token).await;
        let again = assert_made(again, false, case);
        assert_eq!(quoted_line(&again, "id"), diagram_id, "{case}");
        assert_eq!(quoted_line(&again, "name"), "Renamed", "{case}");
        assert!(again.outside.contains("It has 1 table."), "{case}");
    }
    assert_eq!(diagram_count(&server).await, count_before + 1);
}

// AC: MC-04.5
#[tokio::test]
async fn mc_04_5_another_name_schema_or_token_makes_another_diagram() {
    let server = SharingServer::start("mcp-equal-other").await;
    let token = read_write_token(&server).await;
    let other_token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let mut ids = vec![id_from(&server, &token, shop(), true, "the first").await];
    let changed = |name: &str, value: Value| {
        let mut arguments = shop();
        arguments[name] = value;
        arguments
    };
    for (arguments, token, case) in [
        (changed("name", json!("Shop 2")), &token, "another name"),
        (changed("name", Value::Null), &token, "no name"),
        (
            changed("dialect", json!("sqlite")),
            &token,
            "another dialect",
        ),
        (
            changed("ddl", json!("CREATE TABLE users (id int);")),
            &token,
            "another schema",
        ),
        (shop(), &other_token, "another token"),
    ] {
        ids.push(id_from(&server, token, arguments, true, case).await);
    }
    ids.sort_unstable();
    ids.dedup();
    assert_eq!(ids.len(), 6);
    assert_eq!(diagram_count(&server).await, count_before + 6);
}

// AC: MC-04.5
#[tokio::test]
async fn mc_04_5_a_day_later_or_without_its_diagram_the_call_makes_a_new_one() {
    let server = SharingServer::start("mcp-equal-later").await;
    let token = read_write_token(&server).await;
    let first = id_from(&server, &token, shop(), true, "the first").await;
    server.clock.set(fixed_now() + time::Duration::hours(23));
    let found = id_from(&server, &token, shop(), false, "after 23 hours").await;
    assert_eq!(found, first);
    server.clock.set(fixed_now() + time::Duration::hours(25));
    let second = id_from(&server, &token, shop(), true, "after 25 hours").await;
    assert_ne!(second, first);

    let path = format!("/api/diagrams/{second}");
    let deleted = server
        .send(Method::DELETE, &path, None, Some(&server.owner_token))
        .await;
    assert_eq!(deleted.status, StatusCode::NO_CONTENT);
    let third = id_from(&server, &token, shop(), true, "after it was deleted").await;
    assert_ne!(third, second);
}

// AC: MC-04.5
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn mc_04_5_calls_at_the_same_moment_make_one_diagram_and_all_get_it() {
    let server = SharingServer::start("mcp-equal-moment").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let mut calls = JoinSet::new();
    for _ in 0..6 {
        let (state, token) = (server.state(), token.clone());
        calls
            .spawn(async move { call_tool_in_state(state, TOOL_NAME, shop(), Some(&token)).await });
    }
    let answers: Vec<MarkedAnswer> = calls
        .join_all()
        .await
        .into_iter()
        .map(|answer| marked_answer(&answer.success("at the same moment")))
        .collect();
    let first_id = quoted_line(&answers[0], "id");
    for answer in &answers {
        assert_eq!(quoted_line(answer, "id"), first_id);
    }
    let new_count = answers
        .iter()
        .filter(|answer| !answer.outside.contains(SENT_BEFORE))
        .count();
    assert_eq!(new_count, 1, "one of them made it");
    assert_eq!(diagram_count(&server).await, count_before + 1);
    server.settle_api_token_uses().await;
}

// AC: MC-04.5
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn mc_04_5_a_call_waits_for_the_first_one_and_does_its_work_when_that_fails() {
    let server = SharingServer::start("mcp-equal-failed").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    // The first one gives up its place in the queue after a second.
    let places = Arc::new(ImportPlaces::new(1, Duration::from_secs(1)));
    let _taken_place = places.take().await.expect("a place");
    let first = start_call(state_with_places(&server, &places), &token);
    wait_until("the first import waits", async || {
        places.waiting_count() == 1
    })
    .await;
    // This one has places of its own, so only the first call keeps it waiting.
    let second = start_call(server.state(), &token);
    let first = first.await.expect("the first call is answered");
    first.refusal("busy", "the first");
    let second = second.await.expect("the second call is answered");
    assert_made(second, true, "the second");
    assert_eq!(diagram_count(&server).await, count_before + 1);
    server.settle_api_token_uses().await;
}

// AC: MC-04.5
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn mc_04_5_a_call_that_waited_thirty_seconds_for_the_first_one_is_told_to_ask_again() {
    let server = SharingServer::start("mcp-equal-patience").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let places = Arc::new(ImportPlaces::new(1, LONG_PATIENCE));
    let taken_place = places.take().await.expect("a place");
    let first = start_call(state_with_places(&server, &places), &token);
    wait_until("the first import waits", async || {
        places.waiting_count() == 1
    })
    .await;

    let timer = Arc::new(CountingTimer::default());
    let state = AppState {
        timer: timer.clone(),
        ..server.state()
    };
    let second = call_tool_in_state(state, TOOL_NAME, shop(), Some(&token)).await;
    let text = second.refusal("busy", "the second");
    assert!(text.contains("still running"), "{text}");
    // Four times a second.
    assert_eq!(timer.0.load(Ordering::Relaxed), 120);
    assert_eq!(diagram_count(&server).await, count_before);

    drop(taken_place);
    let first = first.await.expect("the first call is answered");
    let first_id = quoted_line(&assert_made(first, true, "the first"), "id");
    let found = id_from(&server, &token, shop(), false, "asked again").await;
    assert_eq!(found, first_id);
    assert_eq!(diagram_count(&server).await, count_before + 1);
}

// AC: MC-04.5
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn mc_04_5_a_client_that_hangs_up_finds_its_diagram_with_the_same_call() {
    let server = SharingServer::start("mcp-equal-hang-up").await;
    let token = read_write_token(&server).await;
    let count_before = diagram_count(&server).await;
    let places = Arc::new(ImportPlaces::new(1, LONG_PATIENCE));
    let taken_place = places.take().await.expect("a place");
    let listener = TcpListener::bind("127.0.0.1:0").await.expect("a free port");
    let address = listener.local_addr().expect("the listener has an address");
    tokio::spawn(serve(
        listener,
        build_router(state_with_places(&server, &places)),
        std::future::pending(),
    ));

    let call = json!({ "name": TOOL_NAME, "arguments": shop() });
    let body = mcp_message(NEWEST_REVISION, "tools/call", call).to_string();
    let request = format!(
        "POST /mcp HTTP/1.1\r\nHost: {address}\r\nAuthorization: Bearer {token}\r\n\
         Accept: application/json, text/event-stream\r\nContent-Type: application/json\r\n\
         MCP-Protocol-Version: {NEWEST_REVISION}\r\nMcp-Method: tools/call\r\n\
         Mcp-Name: {TOOL_NAME}\r\nContent-Length: {}\r\n\r\n{body}",
        body.len()
    );
    let mut connection = TcpStream::connect(address).await.expect("a connection");
    connection
        .write_all(request.as_bytes())
        .await
        .expect("the request is sent");
    wait_until("the import waits", async || places.waiting_count() == 1).await;
    drop(connection);
    // Time for the server to see it. Without it the test checks less, but never fails.
    tokio::time::sleep(Duration::from_millis(200)).await;
    assert_eq!(
        places.waiting_count(),
        1,
        "the import ended with its client"
    );
    assert_eq!(diagram_count(&server).await, count_before);

    drop(taken_place);
    id_from(&server, &token, shop(), false, "asked again").await;
    assert_eq!(diagram_count(&server).await, count_before + 1);
}

// AC: MC-04.5
#[tokio::test]
async fn mc_04_5_a_diagram_that_left_the_tokens_place_is_not_made_again() {
    let team_server = TeamServer::start("mcp-equal-moved").await;
    let server = &team_server.server;
    let token = read_write_token(server).await;
    let diagram_id = id_from(server, &token, shop(), true, "the first").await;
    let count_before = diagram_count(server).await;
    team_server
        .change(
            "UPDATE diagrams SET team_id = ?, owner_user_id = NULL WHERE id = ?",
            &[&team_server.team_id, &diagram_id],
        )
        .await;
    let answer = call_tool(server, TOOL_NAME, shop(), &token).await;
    let text = answer.refusal("not_found", "moved into a team");
    assert!(text.contains(SENT_BEFORE), "{text}");
    assert!(text.ends_with("with another name."), "{text}");
    assert!(!text.contains(&diagram_id), "{text}");
    assert_eq!(diagram_count(server).await, count_before);
}
