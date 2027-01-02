//! A running server whose diagram people edit together, and an editor's end of the live connection:
//! it joins, sends batches and collects what it is told.

use std::net::SocketAddr;
use std::time::Duration;

use axum::body::Body;
use axum::extract::FromRef;
use axum::http::{Method, Request, StatusCode};
use dbtablesketch_server::features::live::service::LiveService;
use dbtablesketch_server::state::AppState;
use dbtablesketch_server::{build_router, serve};
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use tokio::net::{TcpListener, TcpStream};
use tokio_tungstenite::tungstenite::handshake::client::generate_key;
use tokio_tungstenite::tungstenite::{Error as SocketError, Message};
use tokio_tungstenite::{WebSocketStream, client_async};

use super::fixed_now;
use super::sharing_server::{
    Answer, LIBRARY_ID, OWNER_EMAIL, SharingServer, answer_of, own_page_request, send_to,
};
use super::team_server::{MEMBER_USER_ID, grant_path, level_body};

/// How long a test waits for a message before it fails. No test waits for this to pass.
const MESSAGE_TIMEOUT: Duration = Duration::from_secs(30);

/// How long nothing comes from a server that was killed before all it had sent is read.
const SILENCE_OF_A_KILLED_SERVER: Duration = Duration::from_secs(2);

/// The library on a server that listens, its owner and a member who has no level at first.
pub struct LiveServer {
    pub server: SharingServer,
    pub owner_user_id: String,
    address: SocketAddr,
    pub service: LiveService,
    state: AppState,
}

impl LiveServer {
    pub async fn start(test_name: &str) -> Self {
        Self::start_with(test_name, |state| state).await
    }

    /// A server whose state the test changes before it listens.
    pub async fn start_with(
        test_name: &str,
        change_state: impl FnOnce(AppState) -> AppState,
    ) -> Self {
        let server = SharingServer::start(&format!("live-{test_name}")).await;
        Self::over(server, change_state).await
    }

    /// The same over a server whose people have done something already.
    pub async fn over(
        server: SharingServer,
        change_state: impl FnOnce(AppState) -> AppState,
    ) -> Self {
        let owner_user_id = server
            .database
            .text("SELECT id FROM users WHERE email = ?", &[OWNER_EMAIL])
            .await;
        let state = change_state(AppState {
            clock: server.clock.clone(),
            password_hasher: server.password_hasher.clone(),
            ..server.database.state()
        });
        let service = LiveService::from_ref(&state);
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("a free port");
        let address = listener.local_addr().expect("the listener has an address");
        tokio::spawn(serve(
            listener,
            build_router(state.clone()),
            std::future::pending(),
        ));
        Self {
            server,
            owner_user_id,
            address,
            service,
            state,
        }
    }

    /// The state of this server, whose shared parts are the running ones.
    pub fn state(&self) -> AppState {
        self.state.clone()
    }

    /// Sends a request to this server, whose open diagrams it meets. One sent through `server` goes to
    /// another server on the same database.
    pub async fn send(
        &self,
        method: Method,
        path: &str,
        body: Option<&str>,
        session_token: &str,
    ) -> Answer {
        send_to(self.state.clone(), method, path, body, Some(session_token)).await
    }

    /// The same for a request that comes with something else than a session.
    pub async fn send_request(&self, request: Request<Body>) -> Answer {
        answer_of(self.state.clone(), request).await
    }

    /// Gives the member this level, and none with `None`.
    pub async fn grant(&self, level: Option<&str>) {
        let database = &self.server.database;
        database
            .execute(
                "DELETE FROM diagram_user_grants WHERE user_id = ?",
                &[MEMBER_USER_ID],
            )
            .await;
        if let Some(level) = level {
            database
                .execute(
                    "INSERT INTO diagram_user_grants (diagram_id, user_id, level) VALUES (?, ?, ?)",
                    &[LIBRARY_ID, MEMBER_USER_ID, level],
                )
                .await;
        }
    }

    /// Changes the member's level through the API, which tells their connection.
    pub async fn change_level(&self, level: Option<&str>) {
        let path = grant_path(&format!("users/{MEMBER_USER_ID}"));
        let body = level.map(level_body);
        let method = if level.is_some() {
            Method::PUT
        } else {
            Method::DELETE
        };
        let owner_token = &self.server.owner_token;
        let changed = self.send(method, &path, body.as_deref(), owner_token).await;
        assert!(changed.status.is_success(), "{}", changed.status);
    }

    /// Opens a connection to the library, which has not joined yet.
    pub async fn connect(&self, session_token: &str) -> LiveClient {
        self.connect_to(LIBRARY_ID, session_token).await
    }

    /// Opens a connection to another diagram than the library.
    pub async fn connect_to(&self, diagram_id: &str, session_token: &str) -> LiveClient {
        LiveClient::open(self.address, diagram_id, session_token)
            .await
            .expect("the connection opens")
    }

    /// The status of the answer to a connection to the library that is not opened.
    pub async fn refused_status(&self, session_token: &str) -> StatusCode {
        match LiveClient::open(self.address, LIBRARY_ID, session_token).await {
            Err(SocketError::Http(answer)) => answer.status(),
            Err(error) => panic!("no answer but {error}"),
            Ok(_) => panic!("the connection opened"),
        }
    }

    /// Opens a connection that has every change up to this revision, and its `joined` message.
    pub async fn join(&self, session_token: &str, revision: i64) -> (LiveClient, Value) {
        let mut client = self.connect(session_token).await;
        client.send(join_message(revision)).await;
        let joined = client.receive().await;
        assert_eq!(joined["type"], "joined", "{joined}");
        (client, joined)
    }

    pub async fn owner_joins(&self, revision: i64) -> LiveClient {
        self.join(&self.server.owner_token, revision).await.0
    }

    pub async fn member_joins(&self, revision: i64) -> LiveClient {
        self.join(&self.server.member_token, revision).await.0
    }

    /// Does what is due at this many seconds after the start of the test.
    pub async fn tend_at(&self, seconds: i64) {
        let now = fixed_now() + time::Duration::seconds(seconds);
        self.server.clock.set(now);
        self.service.tend_open_diagrams().await;
    }

    /// The diagram's revision and its document with every batch, as every reader gets it.
    pub async fn stored(&self) -> (i64, Value) {
        let diagrams = &self.server.database.database.diagrams;
        let stored = diagrams
            .find(LIBRARY_ID)
            .await
            .expect("the diagram is read")
            .expect("the diagram is there");
        let document = serde_json::from_str(&stored.document).expect("the document is JSON");
        (stored.revision, document)
    }
}

/// The handshake that a page of this server sends.
pub fn handshake_request(diagram_id: &str, session_token: &str) -> Request<()> {
    own_page_request(&format!("/api/diagrams/{diagram_id}/live"), session_token)
        .header("connection", "Upgrade")
        .header("upgrade", "websocket")
        .header("sec-websocket-version", "13")
        .header("sec-websocket-key", generate_key())
        .body(())
        .expect("the request is valid")
}

pub fn join_message(revision: i64) -> Value {
    json!({ "type": "join", "revision": revision, "app_version": env!("CARGO_PKG_VERSION") })
}

/// A batch id of its own for each number.
pub fn batch_id(number: i64) -> String {
    format!("0193b8a0-0000-7000-8000-{number:012x}")
}

pub fn batch_message(number: i64, base_revision: i64, operations: Value) -> Value {
    json!({ "type": "batch", "batch_id": batch_id(number), "base_revision": base_revision,
        "created_ids": [], "operations": operations })
}

/// A batch of typed code, whose edits are `dbml.edit`'s changes.
pub fn code_message(number: i64, base_revision: i64, changes: Value) -> Value {
    json!({ "type": "batch", "batch_id": batch_id(number), "base_revision": base_revision,
        "code_changes": changes, "own_waiting": [], "created_objects": [] })
}

pub fn rename_diagram(name: &str) -> Value {
    json!([{ "op": "diagram.update", "set": { "name": name } }])
}

/// Whether the frame tells what the other people do or draw.
fn is_about_the_others(frame: &Message) -> bool {
    matches!(frame, Message::Text(text) if text.starts_with(r#"{"type":"presence""#)
        || text.starts_with(r#"{"type":"drawings""#))
}

/// An editor's end of a connection. It answers pings while it receives, and passes over what the other
/// people do unless a test asks for that.
pub struct LiveClient {
    socket: WebSocketStream<TcpStream>,
}

impl LiveClient {
    /// Opens a connection to a diagram of the server at this address, which has not joined yet.
    pub async fn open(
        address: SocketAddr,
        diagram_id: &str,
        session_token: &str,
    ) -> Result<Self, SocketError> {
        let stream = TcpStream::connect(address)
            .await
            .expect("the server listens");
        let mut request = handshake_request(diagram_id, session_token);
        // The client takes only a whole address, of which it sends the path.
        *request.uri_mut() = format!("ws://localhost{}", request.uri())
            .parse()
            .expect("the address is valid");
        let (socket, _) = client_async(request, stream).await?;
        Ok(Self { socket })
    }

    pub async fn send(&mut self, message: Value) {
        self.send_text(&message.to_string()).await;
    }

    pub async fn send_text(&mut self, text: &str) {
        self.send_frame(Message::text(text)).await;
    }

    pub async fn send_frame(&mut self, frame: Message) {
        self.socket.send(frame).await.expect("the message is sent");
    }

    /// The next frame of any kind; `None` when the connection has ended.
    pub async fn next_frame(&mut self) -> Option<Message> {
        let frame = tokio::time::timeout(MESSAGE_TIMEOUT, self.socket.next())
            .await
            .expect("a frame comes in time");
        frame.and_then(Result::ok)
    }

    /// The next frame of those that a server sent before it was killed; `None` after the last one. It
    /// does not wait for the connection to end: while the server had not read everything, macOS says
    /// so only once it sends the rest again, which can take longer than a test waits.
    pub async fn next_frame_of_a_killed_server(&mut self) -> Option<Message> {
        tokio::time::timeout(SILENCE_OF_A_KILLED_SERVER, self.socket.next())
            .await
            .ok()
            .flatten()
            .and_then(Result::ok)
    }

    async fn next_but_pings(&mut self) -> Option<Message> {
        loop {
            match self.next_frame().await {
                Some(Message::Ping(_)) => {}
                Some(frame) if is_about_the_others(&frame) => {}
                frame => return frame,
            }
        }
    }

    /// The next message, also when it tells what the other people do.
    pub async fn receive_any(&mut self) -> Value {
        loop {
            match self.next_frame().await {
                Some(Message::Ping(_)) => {}
                Some(Message::Text(text)) => {
                    return serde_json::from_str(&text).expect("a message is JSON");
                }
                frame => panic!("no message but {frame:?}"),
            }
        }
    }

    /// The next message but what the other people do; the test fails when the connection ends instead.
    pub async fn receive(&mut self) -> Value {
        match self.next_but_pings().await {
            Some(Message::Text(text)) => serde_json::from_str(&text).expect("a message is JSON"),
            frame => panic!("no message but {frame:?}"),
        }
    }

    /// The next batches, in the order they come.
    pub async fn receive_batches(&mut self, count: usize) -> Vec<Value> {
        let mut batches = Vec::new();
        while batches.len() < count {
            let message = self.receive().await;
            assert_eq!(message["type"], "batch", "{message}");
            batches.push(message);
        }
        batches
    }

    /// The code the server closes with, which is the next thing it says.
    pub async fn receive_close_code(&mut self) -> u16 {
        self.receive_close().await.0
    }

    /// The code and the text the server closes with, which is the next thing it says.
    pub async fn receive_close(&mut self) -> (u16, String) {
        match self.next_but_pings().await {
            Some(Message::Close(Some(frame))) => (frame.code.into(), frame.reason.to_string()),
            frame => panic!("not closed but {frame:?}"),
        }
    }

    /// Joins again and checks that nothing came before the answer, so whatever the server did until
    /// now said nothing to this editor.
    pub async fn assert_was_told_nothing(&mut self, revision: i64) {
        self.send(join_message(revision)).await;
        let message = self.receive().await;
        assert_eq!(message["type"], "joined", "{message}");
    }

    /// The bare network connection, for an editor that answers nothing any more.
    pub fn into_stream(self) -> TcpStream {
        self.socket.into_inner()
    }
}
