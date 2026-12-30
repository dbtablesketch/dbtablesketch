//! Bodies nested 100,000 levels deep, sent to the real binary (AP-10.7): each is refused, and the same
//! process answers the next request. A stack that overflows ends a process, which no test inside of it
//! could tell.

mod common;

use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::Duration;

use serde_json::{Value, json};

use common::{RunningServer, server_command, test_database, valid_password};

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

/// Sends a request with this header line, and with a JSON body when one is given.
fn send(
    address: SocketAddr,
    method_and_path: &str,
    header_line: &str,
    body: Option<&str>,
) -> HttpAnswer {
    let body = body.unwrap_or_default();
    let mut stream = TcpStream::connect(address).expect("the server accepts the connection");
    stream
        .set_read_timeout(Some(Duration::from_secs(60)))
        .expect("a read timeout");
    write!(
        stream,
        "{method_and_path} HTTP/1.1\r\nHost: {address}\r\n{header_line}\r\n\
         Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
    .expect("the request is sent");
    let mut answer = String::new();
    stream
        .read_to_string(&mut answer)
        .expect("the answer is read");
    let (head, body) = answer.split_once("\r\n\r\n").expect("a head and a body");
    let status = head
        .split(' ')
        .nth(1)
        .and_then(|status| status.parse().ok());
    HttpAnswer {
        status: status.expect("a status"),
        head: head.to_owned(),
        body: body.to_owned(),
    }
}

/// Makes the first account and a token that may make diagrams.
fn make_token(address: SocketAddr) -> String {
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
        .and_then(|(_, rest)| rest.split(';').next())
        .expect("the answer sets the session cookie");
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

// AC: AP-10.7
#[tokio::test]
async fn ap_10_7_no_deep_body_ends_the_process() {
    let database = test_database("v1-deep-bodies").await;
    database.database.close().await;
    let mut server = RunningServer::start(|port| {
        let mut command = server_command();
        command
            .args(["--host", "127.0.0.1", "--port", &port.to_string()])
            .envs(database.binary_environment());
        command
    });
    let address = server.address;
    let authorization = format!("Authorization: Bearer {}", make_token(address));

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
