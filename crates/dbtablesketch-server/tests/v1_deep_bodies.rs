//! Bodies nested 100,000 levels deep, sent to the real binary at `/v1` (AP-10.7) and at `/mcp` (MC-06.3):
//! each is refused, and the same process answers the next request. A stack that overflows ends a process, which no test inside of it
//! could tell.

mod common;

use std::io::{Read, Write};
use std::net::{Shutdown, SocketAddr, TcpStream};
use std::time::Duration;

use dbtablesketch_server::features::mcp::revisions::LARGEST_MESSAGE_WITHOUT_A_TOKEN;
use dbtablesketch_server::features::mcp::tool_list::{ToolDefinition, tool_definitions};
use serde_json::{Value, json};

use common::mcp_requests::{REVISIONS_WITH_INITIALIZE, example_arguments, mcp_message};
use common::{RunningServer, TestDatabase, server_command, test_database, valid_password};

const LEVELS: usize = 100_000;

/// `opening` and `closing` around `inside`, 100,000 times.
fn nested(opening: &str, inside: &str, closing: &str) -> String {
    format!(
        "{}{inside}{}",
        opening.repeat(LEVELS),
        closing.repeat(LEVELS)
    )
}

/// An answer: its status, its head and its body.
struct HttpAnswer {
    status: u16,
    head: String,
    body: String,
}

impl HttpAnswer {
    fn json(&self) -> Value {
        serde_json::from_str(&self.body).expect("the body is JSON")
    }
}

/// How often a request is sent whose answer got lost.
const SEND_ATTEMPTS: usize = 10;

/// Sends a request with this header line, and with a JSON body when one is given. A body that is too
/// large is refused before all of it is read, and the connection then ends. macOS throws away what was
/// not read by then, so the answer is read while the body is sent, as HTTP clients do, and the request
/// is sent again when the answer got lost all the same. A process that has ended accepts none.
fn send(
    address: SocketAddr,
    method_and_path: &str,
    header_line: &str,
    body: Option<&str>,
) -> HttpAnswer {
    let body = body.unwrap_or_default();
    let request = format!(
        "{method_and_path} HTTP/1.1\r\nHost: {address}\r\n{header_line}\r\n\
         Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    for _ in 0..SEND_ATTEMPTS {
        if let Some(answer) = whole_answer(&answer_bytes(address, &request)) {
            return answer;
        }
    }
    panic!("{method_and_path} got no whole answer in {SEND_ATTEMPTS} attempts");
}

/// What comes back until the connection ends, however it ends.
fn answer_bytes(address: SocketAddr, request: &str) -> Vec<u8> {
    let stream = TcpStream::connect(address).expect("the server accepts the connection");
    stream
        .set_read_timeout(Some(Duration::from_secs(60)))
        .expect("a read timeout");
    let mut answer = Vec::new();
    std::thread::scope(|scope| {
        // Fails when the server closes before it has read everything; the answer says why.
        scope.spawn(|| (&stream).write_all(request.as_bytes()));
        let mut part = [0; 4096];
        while let Ok(length @ 1..) = (&stream).read(&mut part) {
            answer.extend_from_slice(&part[..length]);
        }
        // Ends the writing too when the server reads no more and says nothing.
        let _ = stream.shutdown(Shutdown::Both);
    });
    answer
}

/// The answer in these bytes, unless its head or a part of its body is missing.
fn whole_answer(bytes: &[u8]) -> Option<HttpAnswer> {
    let text = std::str::from_utf8(bytes).ok()?;
    let (head, body) = text.split_once("\r\n\r\n")?;
    let body_length = head.lines().find_map(|line| {
        let (name, value) = line.split_once(':')?;
        let is_length = name.eq_ignore_ascii_case("content-length");
        is_length.then(|| value.trim().parse::<usize>().expect("a length"))
    });
    if body_length.is_some_and(|length| body.len() < length) {
        return None;
    }
    let status = head.split(' ').nth(1)?.parse().ok()?;
    Some(HttpAnswer {
        status,
        head: head.to_owned(),
        body: body.to_owned(),
    })
}

/// Makes the first account and answers its session token.
fn set_up(address: SocketAddr) -> String {
    let account = json!({
        "name": "Ada Lovelace",
        "email": "ada@example.com",
        "password": valid_password(),
    });
    let account = account.to_string();
    let setup = send(address, "POST /api/setup", "Accept: */*", Some(&account));
    assert_eq!(setup.status, 201, "{}", setup.body);
    let session_token = setup
        .head
        .split_once("dbtablesketch_session=")
        .and_then(|(_, rest)| rest.split(';').next());
    session_token
        .expect("the answer sets the session cookie")
        .to_owned()
}

/// Makes a token of this session's person that may make diagrams.
fn make_token(address: SocketAddr, session_token: &str) -> String {
    let token = json!({
        "name": "Schema script",
        "team_id": null,
        "scope": "read_write",
        "expires_in_days": 90,
        "current_password": valid_password(),
    });
    let made = send(
        address,
        "POST /api/account/tokens",
        &format!("Cookie: dbtablesketch_session={session_token}"),
        Some(&token.to_string()),
    );
    assert_eq!(made.status, 201, "{}", made.body);
    made.json()["token"].as_str().expect("a token").to_owned()
}

/// Starts the binary over this database.
fn start_binary(database: &TestDatabase) -> RunningServer {
    RunningServer::start(|port| {
        let mut command = server_command();
        command
            .args(["--host", "127.0.0.1", "--port", &port.to_string()])
            .envs(database.binary_environment());
        command
    })
}

// AC: AP-10.7
#[tokio::test]
async fn ap_10_7_no_deep_body_ends_the_process() {
    let database = test_database("v1-deep-bodies").await;
    database.database.close().await;
    let mut server = start_binary(&database);
    let address = server.address;
    let token = make_token(address, &set_up(address));
    let authorization = format!("Authorization: Bearer {token}");

    let brackets = nested("(", "1", ")");
    let sql = format!("CREATE TABLE deep (id int, total int DEFAULT {brackets});");
    let arrays = nested("[", "", "]");
    let making = "POST /v1/diagrams";
    for (request, input, body, status, code) in [
        (
            making,
            "ddl",
            json!({ "ddl": sql }).to_string(),
            422,
            "invalid_schema",
        ),
        (
            making,
            "dbml",
            json!({ "dbml": nested("Table deep {\n", "", "}\n") }).to_string(),
            422,
            "invalid_schema",
        ),
        // JSON itself is read to 127 levels only.
        (
            making,
            "document",
            format!(r#"{{"document": {{"format": "dbtablesketch", "schema": {arrays}}}}}"#),
            400,
            "invalid_json",
        ),
        (
            making,
            "patch",
            format!(r#"{{"patch": {{"ops": {arrays}}}, "dialect": "mysql"}}"#),
            400,
            "invalid_json",
        ),
        // The body is read before anybody looks for the diagram.
        (
            "POST /v1/diagrams/some-diagram/proposals",
            "patch",
            format!(r#"{{"title": "Deep", "patch": {{"ops": {arrays}}}}}"#),
            400,
            "invalid_json",
        ),
    ] {
        let answer = send(address, request, &authorization, Some(&body));
        assert_eq!(answer.status, status, "{input}: {}", answer.body);
        assert_eq!(answer.json()["error"]["code"], code, "{input}");

        let next = send(address, "GET /v1/diagrams", &authorization, None);
        assert_eq!(next.status, 200, "after {input}: {}", next.body);
        assert_eq!(next.json()["data"], json!([]), "after {input}");
        // It is the process of the start: nothing starts another one.
        assert!(server.is_running(), "after {input}");
    }
}

/// Stands in a message for what is nested too deep to be built as JSON here.
const NESTED_PLACE: &str = "nested";

/// The one tool there is without a token (MC-02.5).
const OPEN_TOOL: &str = "visualize_schema";

fn argument_names(definition: &ToolDefinition) -> Vec<&str> {
    let properties = definition.input_schema["properties"].as_object();
    let names = properties.expect("the schema has properties").keys();
    names.map(String::as_str).collect()
}

/// Calls a tool as a client of a revision with `initialize`, which repeats nothing in its headers.
fn call_message(tool_name: &str, arguments: &Value) -> String {
    let call = json!({ "name": tool_name, "arguments": arguments });
    mcp_message(REVISIONS_WITH_INITIALIZE[0], "tools/call", call).to_string()
}

// AC: MC-06.3, AP-10.7
#[tokio::test]
async fn mc_06_3_no_deep_argument_ends_the_process() {
    let database = test_database("mcp-deep-arguments").await;
    database.database.close().await;
    let mut server = start_binary(&database);
    let address = server.address;
    let session_token = set_up(address);
    let token = make_token(address, &session_token);
    let allowed = send(
        address,
        "PUT /api/instance/settings",
        &format!("Cookie: dbtablesketch_session={session_token}"),
        Some(&json!({ "mcp_anonymous": true }).to_string()),
    );
    assert_eq!(allowed.status, 200, "{}", allowed.body);

    let client = format!(
        "Accept: application/json, text/event-stream\r\nMCP-Protocol-Version: {}",
        REVISIONS_WITH_INITIALIZE[0]
    );
    let with_token = format!("{client}\r\nAuthorization: Bearer {token}");
    let mut send_message = |header_lines: &str, message: &str, case: &str| {
        let answer = send(address, "POST /mcp", header_lines, Some(message));
        let next = send(address, "GET /api/health", "Accept: */*", None);
        assert_eq!(next.status, 200, "after {case}: {}", next.body);
        // It is the process of the start: nothing starts another one.
        assert!(server.is_running(), "after {case}");
        answer
    };

    let arrays = nested("[", "", "]");
    let brackets = nested("(", "1", ")");
    let deep_texts = [
        (
            "ddl",
            format!("CREATE TABLE deep (id int, total int DEFAULT {brackets});"),
        ),
        ("dbml", nested("Table deep {\n", "", "}\n")),
    ];
    // As deep as a link can hold, so that the reader of the schema gets it.
    let levels = "(".repeat(7_000);
    let within_a_link = format!("CREATE TABLE deep (id int DEFAULT {levels}");
    for (header_lines, has_token) in [(&with_token, true), (&client, false)] {
        for definition in tool_definitions() {
            let tool_name = definition.name.as_str();
            let names = argument_names(definition);
            // JSON itself is read to 127 levels only, whichever argument it stands in.
            for name in &names {
                let case = format!("{tool_name}, {name}, with a token: {has_token}");
                let mut arguments = example_arguments(tool_name);
                arguments[*name] = json!(NESTED_PLACE);
                let message = call_message(tool_name, &arguments);
                let message = message.replace(&format!("\"{NESTED_PLACE}\""), &arrays);
                let answer = send_message(header_lines, &message, &case);
                assert_eq!(answer.status, 400, "{case}: {}", answer.body);
                assert_eq!(answer.json()["error"]["code"], -32700, "{case}");
            }
            if !has_token && tool_name != OPEN_TOOL {
                continue;
            }
            for (name, text) in &deep_texts {
                if names.contains(name) {
                    let case = format!("{tool_name}, deep {name}, with a token: {has_token}");
                    let message = call_message(tool_name, &json!({ *name: text }));
                    let answer = send_message(header_lines, &message, &case);
                    if !has_token && message.len() > LARGEST_MESSAGE_WITHOUT_A_TOKEN {
                        assert_eq!(answer.status, 413, "{case}: {}", answer.body);
                        let code = &answer.json()["error"]["code"];
                        assert_eq!(code, "diagram_too_large", "{case}");
                        continue;
                    }
                    assert_eq!(answer.status, 200, "{case}: {}", answer.body);
                    assert_eq!(answer.json()["result"]["isError"], true, "{case}");
                }
            }
        }
        let message = call_message(OPEN_TOOL, &json!({ "ddl": within_a_link }));
        let answer = send_message(header_lines, &message, "a deep link");
        assert_eq!(answer.status, 200, "{}", answer.body);
        let text = &answer.json()["result"]["content"][0]["text"];
        let text = text.as_str().expect("a text");
        assert!(text.starts_with("invalid_schema: "), "{text}");
    }
}
