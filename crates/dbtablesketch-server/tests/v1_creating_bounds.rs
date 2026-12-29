//! What keeps the server up while programs make diagrams with `POST /v1/diagrams`: the sizes (AP-10.5),
//! the places of the imports (AP-10.6) and a client that hangs up (AP-06.7), over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set).

mod common;

use std::fmt::Write;
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::http::header::RETRY_AFTER;
use axum::http::{Method, StatusCode};
use dbtablesketch_core::import::LARGEST_IMPORT_BYTES;
use dbtablesketch_server::features::diagram_making::import_places::ImportPlaces;
use dbtablesketch_server::state::AppState;
use dbtablesketch_server::{build_router, serve};
use serde_json::{Value, json};
use tokio::io::AsyncWriteExt;
use tokio::net::{TcpListener, TcpStream};

use common::sharing_server::{Answer, SharingServer, answer_of, send_to};
use common::v1_new_diagrams::{CREATE_PATH, diagram_count};
use common::v1_requests::{assert_v1_answer, make_api_token, v1_request_with_body};

/// Longer than any test waits for its place. No test waits for this to pass.
const LONG_PATIENCE: Duration = Duration::from_secs(600);

const SMALL_SQL: &str = "CREATE TABLE users (id int PRIMARY KEY);";

/// The server's state with these places, which all its requests share.
fn state_with_places(server: &SharingServer, places: &Arc<ImportPlaces>) -> AppState {
    AppState {
        import_places: places.clone(),
        ..server.state()
    }
}

async fn send_to_state(state: AppState, token: &str, body: &Value) -> Answer {
    let request = v1_request_with_body(Method::POST, CREATE_PATH, Some(token), body.to_string());
    let answer = answer_of(state, request).await;
    assert_v1_answer(&answer, CREATE_PATH);
    answer
}

/// Waits until the condition holds, and fails the test when it never does.
async fn wait_until(what: &str, is_reached: impl AsyncFn() -> bool) {
    let started_at = Instant::now();
    while !is_reached().await {
        assert!(started_at.elapsed() < Duration::from_secs(60), "{what}");
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
}

// AC: AP-10.5
#[tokio::test]
async fn ap_10_5_an_input_over_the_import_limit_is_refused_before_it_waits_or_is_read() {
    let server = SharingServer::start("v1-bounds-inputs").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    // With no place left, whatever gets as far as the import is answered `busy`.
    let places = Arc::new(ImportPlaces::new(1, Duration::from_millis(20)));
    let taken_place = places.take().await.expect("a place");

    let over_the_limit = "a".repeat(LARGEST_IMPORT_BYTES + 1);
    let operation = json!({ "op": "diagram.update", "set": { "description": over_the_limit } });
    for body in [
        json!({ "ddl": over_the_limit }),
        json!({ "dbml": over_the_limit }),
        json!({ "patch": { "ops": [operation] }, "dialect": "mysql" }),
    ] {
        let answer = send_to_state(state_with_places(&server, &places), &made.token, &body).await;
        assert_eq!(answer.status, StatusCode::PAYLOAD_TOO_LARGE);
        assert_eq!(answer.error_code(), "schema_too_large");
    }
    assert_eq!(diagram_count(&server).await, count_before);
    drop(taken_place);

    // One comment fills the text up to the limit, to the byte.
    for (field, table, comment) in [
        ("ddl", SMALL_SQL, "\n-- "),
        ("dbml", "Table users {\n  id int [pk]\n}\n", "// "),
    ] {
        let start = format!("{table}{comment}");
        let filling = "a".repeat(LARGEST_IMPORT_BYTES - start.len());
        let body = json!({ field: format!("{start}{filling}") });
        let answer = send_to_state(server.state(), &made.token, &body).await;
        assert_eq!(answer.status, StatusCode::CREATED, "{field}");
    }
    assert_eq!(diagram_count(&server).await, count_before + 2);
}

// AC: AP-10.5
#[tokio::test]
async fn ap_10_5_a_body_or_a_diagram_over_the_servers_limit_is_refused() {
    let server = SharingServer::start("v1-bounds-diagrams").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    let body = json!({ "ddl": SMALL_SQL });
    let body_bytes = body.to_string().len();
    // The second one takes the body, but the diagram made from it is longer.
    for max_diagram_bytes in [body_bytes - 1, body_bytes] {
        let state = server.state().with_max_diagram_bytes(max_diagram_bytes);
        let answer = send_to_state(state, &made.token, &body).await;
        assert_eq!(answer.status, StatusCode::PAYLOAD_TOO_LARGE);
        assert_eq!(answer.error_code(), "diagram_too_large");
    }
    assert_eq!(diagram_count(&server).await, count_before);
}

// AC: AP-10.6
#[tokio::test]
async fn ap_10_6_an_import_that_waits_too_long_is_told_to_come_back_and_stores_nothing() {
    let server = SharingServer::start("v1-bounds-busy").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let count_before = diagram_count(&server).await;
    let places = Arc::new(ImportPlaces::new(1, Duration::from_millis(20)));
    let taken_place = places.take().await.expect("a place");

    let body = json!({ "ddl": SMALL_SQL });
    let busy = send_to_state(state_with_places(&server, &places), &made.token, &body).await;
    assert_eq!(busy.status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(busy.error_code(), "busy");
    assert_eq!(busy.header(RETRY_AFTER), Some("30"));

    drop(taken_place);
    let created = send_to_state(state_with_places(&server, &places), &made.token, &body).await;
    assert_eq!(created.status, StatusCode::CREATED);
    assert_eq!(diagram_count(&server).await, count_before + 1);
}

/// A script of 1 MB: tables with a key, some columns and a relationship each.
fn one_megabyte_of_sql() -> String {
    let mut sql = String::new();
    let mut table_number = 0;
    while sql.len() < 1_000_000 {
        write!(
            sql,
            "CREATE TABLE table_{table_number} (\n  id bigint PRIMARY KEY,\n  \
             name varchar(255) NOT NULL,\n  note text,\n  price decimal(10, 2) DEFAULT 0,\n  \
             parent_id bigint REFERENCES table_{} (id)\n);\n",
            table_number / 2
        )
        .expect("a text takes every write");
        table_number += 1;
    }
    sql
}

// AC: AP-10.6
// Two imports and four threads stand for a machine with four processors.
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn ap_10_6_health_answers_within_a_second_while_ten_large_imports_wait() {
    let server = SharingServer::start("v1-bounds-health").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let places = Arc::new(ImportPlaces::new(2, LONG_PATIENCE));
    let taken_places = [places.take().await, places.take().await];
    let body = json!({ "dialect": "postgresql", "ddl": one_megabyte_of_sql() });
    for _ in 0..10 {
        let state = state_with_places(&server, &places);
        let request = v1_request_with_body(
            Method::POST,
            CREATE_PATH,
            Some(&made.token),
            body.to_string(),
        );
        tokio::spawn(answer_of(state, request));
    }
    wait_until("ten imports wait", async || places.waiting_count() == 10).await;

    let assert_health_is_quick = async || {
        let started_at = Instant::now();
        let health = send_to(server.state(), Method::GET, "/api/health", None, None).await;
        let answered_after = started_at.elapsed();
        assert_eq!(health.status, StatusCode::OK);
        assert!(
            answered_after < Duration::from_secs(1),
            "{answered_after:?}"
        );
    };
    assert_health_is_quick().await;

    // Two of them run now, and the others go on waiting.
    drop(taken_places);
    wait_until("two imports run", async || places.waiting_count() == 8).await;
    for _ in 0..20 {
        assert_health_is_quick().await;
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}

// AC: AP-06.7
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn ap_06_7_a_client_that_hangs_up_still_gets_its_diagram_once() {
    let server = SharingServer::start("v1-bounds-hang-up").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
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

    let body = json!({ "ddl": SMALL_SQL }).to_string();
    let request = format!(
        "POST {CREATE_PATH} HTTP/1.1\r\nHost: {address}\r\nAuthorization: Bearer {}\r\n\
         Content-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
        made.token,
        body.len()
    );
    let mut connection = TcpStream::connect(address).await.expect("a connection");
    connection
        .write_all(request.as_bytes())
        .await
        .expect("the request is sent");
    wait_until("the import has begun", async || places.waiting_count() == 1).await;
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
    wait_until("the diagram is stored", async || {
        diagram_count(&server).await > count_before
    })
    .await;
    // The place is free again only once the import is over.
    let _place = places.take().await.expect("a place");
    assert_eq!(diagram_count(&server).await, count_before + 1);
}
