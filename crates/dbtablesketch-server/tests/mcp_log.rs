//! Nothing an agent sends to `/mcp` is in the log (the log's half of MC-02.4): requests that hold a marker
//! in every place that takes a text, over the real router and a real database, with every log line at
//! `trace` captured from every thread.

mod common;

use axum::body::Body;
use axum::http::{HeaderName, HeaderValue, Method, Request, StatusCode};
use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::logging::{REQUEST_LOG_TARGET, log_subscriber};
use serde_json::{Value, json};

use common::captured_logs::CapturedLogs;
use common::mcp_requests::{SPOKEN_REVISIONS, initialize_message, mcp_message, mcp_request};
use common::sharing_server::{LIBRARY_ID, SharingServer};
use common::v1_requests::make_api_token;

const MARKER: &str = "customer-secret-column";

fn with_header(mut request: Request<Body>, name: &'static str, value: &str) -> Request<Body> {
    let value = HeaderValue::from_str(value).expect("the value is a header");
    request
        .headers_mut()
        .insert(HeaderName::from_static(name), value);
    request
}

/// Messages with the marker in one place each, with what they are.
fn marked_messages(revision: &str) -> Vec<(&'static str, Value)> {
    let call = json!({ "name": "get_schema", "arguments": {} });
    let call_of = |tool_name: &str, arguments: Value| {
        let call = json!({ "name": tool_name, "arguments": arguments });
        mcp_message(revision, "tools/call", call)
    };
    let schema_call = |arguments: Value| call_of("visualize_schema", arguments);
    let running_call = |arguments: Value| call_of("get_dialect_rules", arguments);
    let changed = |change: &dyn Fn(&mut Value)| {
        let mut message = mcp_message(revision, "tools/call", call.clone());
        change(&mut message);
        message
    };
    let mut client = initialize_message(revision);
    client["params"]["clientInfo"]["name"] = json!(MARKER);
    let mut opened_revision = initialize_message(revision);
    opened_revision["params"]["protocolVersion"] = json!(MARKER);
    vec![
        ("a client's name", client),
        ("the revision to open", opened_revision),
        (
            "a tool's name",
            changed(&|message| message["params"]["name"] = json!(MARKER)),
        ),
        (
            "an argument",
            changed(&|message| message["params"]["arguments"]["dbml"] = json!(MARKER)),
        ),
        (
            "an argument's name",
            changed(&|message| message["params"]["arguments"][MARKER] = json!(1)),
        ),
        (
            "an argument of a tool that runs",
            running_call(json!({ "dialect": MARKER, "part": MARKER })),
        ),
        (
            "an argument's name of a tool that runs",
            running_call(json!({ "dialect": "mysql", "part": "types", MARKER: MARKER })),
        ),
        // The diagram's name is the marker, so these answers hold it.
        ("a list with the name", call_of("list_diagrams", json!({}))),
        (
            "a link with the name",
            call_of("get_diagram_link", json!({ "diagram_id": LIBRARY_ID })),
        ),
        (
            "SQL",
            schema_call(json!({ "ddl": format!("CREATE TABLE {MARKER} (id int); {MARKER}") })),
        ),
        (
            "SQL that cannot be read",
            schema_call(json!({ "ddl": format!("CREATE TABLE \"{MARKER} (") })),
        ),
        (
            "DBML",
            schema_call(json!({ "dbml": format!("Table \"{MARKER}\" {{\n  id int\n}}") })),
        ),
        (
            "DBML that cannot be read",
            schema_call(json!({ "dbml": format!("Table \"{MARKER}\" {{") })),
        ),
        (
            "a patch",
            schema_call(json!({ "dialect": "mysql", "patch": { "ops": [
                { "op": "table.add", "table": { "id": MARKER, "name": MARKER } },
            ] } })),
        ),
        (
            "a patch that cannot be made",
            schema_call(json!({ "dialect": "mysql", "patch": { "ops": [
                { "op": "table.delete", "id": MARKER },
                { "op": MARKER },
            ] } })),
        ),
        (
            "a new diagram",
            call_of(
                "create_diagram",
                json!({ "name": MARKER, "ddl": format!("CREATE TABLE \"{MARKER}\" (id int);") }),
            ),
        ),
        (
            "a new diagram that cannot be read",
            call_of("create_diagram", json!({ "ddl": MARKER, "name": MARKER })),
        ),
        (
            "a proposal",
            call_of(
                "propose_diagram_changes",
                json!({ "diagram_id": LIBRARY_ID, "title": MARKER, "message": MARKER, "patch": {
                    "ops": [{ "op": "table.add", "table": { "id": MARKER, "name": MARKER } }],
                } }),
            ),
        ),
        (
            "a proposal that does not run",
            call_of(
                "propose_diagram_changes",
                json!({ "diagram_id": LIBRARY_ID, "title": MARKER, "patch": {
                    "ops": [{ "op": "table.delete", "id": MARKER }],
                } }),
            ),
        ),
        (
            "a proposal's id",
            call_of("get_proposal_status", json!({ "proposal_id": MARKER })),
        ),
        (
            "a cursor",
            call_of("list_diagrams", json!({ "cursor": MARKER })),
        ),
        (
            "a diagram's id",
            call_of("get_schema", json!({ "diagram_id": MARKER })),
        ),
        (
            "a table's name",
            call_of(
                "get_schema",
                json!({ "diagram_id": LIBRARY_ID, "tables": [MARKER] }),
            ),
        ),
        (
            "arguments of another form",
            changed(&|message| message["params"]["arguments"] = json!(MARKER)),
        ),
        (
            "the metadata",
            changed(&|message| message["params"]["_meta"][MARKER] = json!(MARKER)),
        ),
        ("the id", changed(&|message| message["id"] = json!(MARKER))),
        (
            "the method",
            changed(&|message| message["method"] = json!(MARKER)),
        ),
        (
            "a field of its own",
            changed(&|message| message[MARKER] = json!(MARKER)),
        ),
        (
            "a notification",
            json!({
                "jsonrpc": "2.0",
                "method": "notifications/cancelled",
                "params": { "requestId": MARKER, "reason": MARKER },
            }),
        ),
        (
            "an answer",
            json!({ "jsonrpc": "2.0", "id": 7, "result": { "text": MARKER } }),
        ),
    ]
}

// AC: MC-02.4
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn mc_02_4_no_log_line_holds_anything_of_a_call() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Trace,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");

    let server = SharingServer::start("mcp-log").await;
    let made = make_api_token(&server, &server.owner_token, None, "read_write").await;
    let token = Some(made.token.as_str());
    server
        .database
        .execute(
            "UPDATE diagrams SET name = ? WHERE id = ?",
            &[MARKER, LIBRARY_ID],
        )
        .await;
    let allow_anonymous = json!({ "mcp_anonymous": true }).to_string();
    let saved = server
        .send(
            Method::PUT,
            "/api/instance/settings",
            Some(&allow_anonymous),
            Some(&server.owner_token),
        )
        .await;
    assert_eq!(saved.status, StatusCode::OK);
    let mut request_count = 0;
    for revision in SPOKEN_REVISIONS {
        for (case, message) in marked_messages(revision) {
            // Without a token too, where one tool runs (MC-02.5).
            for token in [token, None] {
                let request = mcp_request(Some(revision), &message, token);
                let answer = server.send_request(request).await;
                request_count += 1;
                assert_ne!(answer.status, StatusCode::UNAUTHORIZED, "{case}");
                assert_ne!(answer.status, StatusCode::INTERNAL_SERVER_ERROR, "{case}");
            }
        }
        let right = || {
            let message = mcp_message(revision, "tools/list", json!({}));
            mcp_request(Some(revision), &message, token)
        };
        let mut broken = right();
        *broken.body_mut() = Body::from(format!("{{\"{MARKER}\": {MARKER}"));
        let mut in_the_address = right();
        *in_the_address.uri_mut() = format!("/mcp?schema={MARKER}")
            .parse()
            .expect("the address is valid");
        for request in [
            broken,
            in_the_address,
            with_header(right(), "mcp-protocol-version", MARKER),
            with_header(right(), "mcp-method", MARKER),
            with_header(right(), "mcp-name", MARKER),
            with_header(right(), "mcp-session-id", MARKER),
            with_header(right(), "last-event-id", MARKER),
            with_header(right(), "user-agent", MARKER),
            with_header(right(), "host", MARKER),
            // No host at all: `rmcp` writes it down at `warn`, and refuses it.
            with_header(right(), "host", &format!("{MARKER} {MARKER}")),
        ] {
            server.send_request(request).await;
            request_count += 1;
        }
        let opening = initialize_message(revision);
        let opening = mcp_request(Some(revision), &opening, token);
        let opening = with_header(opening, "mcp-protocol-version", MARKER);
        server.send_request(opening).await;
        request_count += 1;
    }

    let answered = captured_logs.lines_with(REQUEST_LOG_TARGET);
    let to_mcp = answered.iter().filter(|line| line.contains("/mcp"));
    assert_eq!(to_mcp.count(), request_count, "every request is captured");
    let below_info = ["TRACE", "DEBUG"].map(|level| captured_logs.lines_with(level).len());
    assert!(
        below_info.iter().sum::<usize>() > 0,
        "the capture runs below info"
    );
    let holding: Vec<String> = captured_logs.lines_with(MARKER);
    assert!(holding.is_empty(), "{holding:#?}");

    // What the SDK writes besides errors is left out, whatever it says.
    assert!(captured_logs.lines_with("rmcp").is_empty());
    tracing::trace!(target: "rmcp::service", "a whole message");
    tracing::warn!(target: "rmcp::transport::streamable_http_server::tower", "a refused header");
    tracing::error!(target: "rmcp::service", "a broken server");
    assert_eq!(captured_logs.lines_with("rmcp").len(), 1);
    assert_eq!(captured_logs.lines_with("a broken server").len(), 1);
}
