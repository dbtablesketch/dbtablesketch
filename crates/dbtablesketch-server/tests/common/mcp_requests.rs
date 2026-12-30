//! Requests to `/mcp` as an agent's program sends them in each revision of the protocol, and what every
//! answer there has in common. The names of the protocol are written out here, so that a wrong one in
//! the server cannot agree with itself.

use axum::body::Body;
use axum::http::header::{ACCEPT, AUTHORIZATION, CONTENT_TYPE, HOST, SET_COOKIE};
use axum::http::{Request, StatusCode};
use serde_json::{Value, json};

use super::mcp_answers::assert_tool_answer;
use super::sharing_server::{Answer, LIBRARY_ID, SharingServer};
use super::v1_proposals::{EXAMPLE_PROPOSAL_ID, proposal_body};

pub const MCP_PATH: &str = "/mcp";

/// The revision without `initialize`, where each request says everything about itself.
pub const NEWEST_REVISION: &str = "2026-07-28";

/// The revisions that open with `initialize`, the newest first.
pub const REVISIONS_WITH_INITIALIZE: [&str; 2] = ["2025-11-25", "2025-06-18"];

/// Every revision the server speaks, as it lists them.
pub const SPOKEN_REVISIONS: [&str; 3] = ["2026-07-28", "2025-11-25", "2025-06-18"];

/// The id of every request made here.
pub const REQUEST_ID: u64 = 7;

/// The metadata a request of the newest revision has, naming this revision.
pub fn request_meta(revision: &str) -> Value {
    json!({
        "io.modelcontextprotocol/protocolVersion": revision,
        "io.modelcontextprotocol/clientInfo": { "name": "Example agent", "version": "1.0.0" },
        "io.modelcontextprotocol/clientCapabilities": {},
    })
}

/// A request of this method as a client of the revision writes it: the newest one adds its metadata.
pub fn mcp_message(revision: &str, method: &str, mut parameters: Value) -> Value {
    if revision == NEWEST_REVISION {
        parameters["_meta"] = request_meta(revision);
    }
    json!({ "jsonrpc": "2.0", "id": REQUEST_ID, "method": method, "params": parameters })
}

/// What a client of the older revisions opens with.
pub fn initialize_message(revision: &str) -> Value {
    let parameters = json!({
        "protocolVersion": revision,
        "capabilities": {},
        "clientInfo": { "name": "Example agent", "version": "1.0.0" },
    });
    json!({
        "jsonrpc": "2.0",
        "id": REQUEST_ID,
        "method": "initialize",
        "params": parameters,
    })
}

/// A message to `/mcp` with this revision in its header, `None` for no such header. In the newest
/// revision the headers repeat the method and the tool's name. It names a host, as every client does:
/// `rmcp` refuses a request without one.
pub fn mcp_request(revision: Option<&str>, message: &Value, token: Option<&str>) -> Request<Body> {
    let mut request = Request::post(MCP_PATH)
        .header(HOST, "localhost")
        .header(CONTENT_TYPE, "application/json")
        .header(ACCEPT, "application/json, text/event-stream");
    if let Some(revision) = revision {
        request = request.header("MCP-Protocol-Version", revision);
    }
    if revision == Some(NEWEST_REVISION) {
        if let Some(method) = message["method"].as_str() {
            request = request.header("Mcp-Method", method);
        }
        if let Some(name) = message["params"]["name"].as_str() {
            request = request.header("Mcp-Name", name);
        }
    }
    if let Some(token) = token {
        request = request.header(AUTHORIZATION, format!("Bearer {token}"));
    }
    request
        .body(Body::from(message.to_string()))
        .expect("the request is valid")
}

/// The arguments of a call that succeeds with a token that may send it. A new tool needs its example here,
/// or every test that goes over `mcp/tools.json` fails. The proposal is there once a test has called
/// [`add_example_proposal`](super::v1_proposals::add_example_proposal).
pub fn example_arguments(tool_name: &str) -> Value {
    match tool_name {
        "visualize_schema" | "create_diagram" => {
            json!({ "ddl": "CREATE TABLE examples (id int PRIMARY KEY);" })
        }
        "list_diagrams" => json!({}),
        "get_schema" | "get_diagram_link" => json!({ "diagram_id": LIBRARY_ID }),
        "get_dialect_rules" => json!({ "dialect": "postgresql", "part": "types" }),
        "get_proposal_status" => json!({ "proposal_id": EXAMPLE_PROPOSAL_ID }),
        "propose_diagram_changes" => {
            let mut arguments = proposal_body();
            arguments["diagram_id"] = json!(LIBRARY_ID);
            arguments
        }
        _ => panic!("{tool_name} lacks an example"),
    }
}

/// Asks for the list of the tools in the newest revision, which every token may.
pub fn tool_list_request(token: Option<&str>) -> Request<Body> {
    let message = mcp_message(NEWEST_REVISION, "tools/list", json!({}));
    mcp_request(Some(NEWEST_REVISION), &message, token)
}

/// Sends a request of this method in this revision, and checks what every answer has, a tool's too.
pub async fn send_mcp(
    server: &SharingServer,
    revision: &str,
    method: &str,
    parameters: Value,
    token: Option<&str>,
) -> Answer {
    let message = mcp_message(revision, method, parameters);
    let request = mcp_request(Some(revision), &message, token);
    let answer = server.send_request(request).await;
    assert_mcp_answer(&answer, &format!("{method} in {revision}"));
    assert_tool_answer(&message, &answer);
    answer
}

/// The answer to a request is one JSON object with its id, never a stream, and opens no session
/// (MC-01.1).
pub fn assert_mcp_answer(answer: &Answer, case: &str) {
    assert_eq!(
        answer.header(CONTENT_TYPE),
        Some("application/json"),
        "{case}"
    );
    assert_without_session(answer, case);
    let body = answer.json();
    assert_eq!(body["jsonrpc"], "2.0", "{case}");
    assert_eq!(body["id"], REQUEST_ID, "{case}");
    assert!(
        body["result"].is_object() != body["error"].is_object(),
        "{case}: a result or an error"
    );
}

/// No answer opens a session, sets a cookie or lets a page of another site read it.
pub fn assert_without_session(answer: &Answer, case: &str) {
    assert_eq!(answer.header("Mcp-Session-Id"), None, "{case}");
    assert_eq!(answer.header(SET_COOKIE), None, "{case}");
    for name in answer.headers.keys() {
        assert!(
            !name.as_str().starts_with("access-control-"),
            "{case}: {name}"
        );
    }
}

/// The status and the code of an answer that is an error of the protocol.
pub fn assert_mcp_error(answer: &Answer, status: StatusCode, code: i64, case: &str) {
    assert_mcp_answer(answer, case);
    assert_eq!(answer.status, status, "{case}");
    assert_eq!(answer.json()["error"]["code"], code, "{case}");
}
