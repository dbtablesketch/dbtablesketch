//! An assistant's provider that runs inside a test (AI-11.9), on a free local port, over HTTP or HTTPS.
//! It gives the answers of its script in turn, byte for byte, and keeps the requests it gets. It knows
//! no kind of API: what it says is in the tests, copied from the providers' documentation.

use std::collections::{BTreeMap, VecDeque};
use std::net::Ipv4Addr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use rustls::pki_types::CertificateDer;
use serde_json::Value;
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::Semaphore;
use tokio_rustls::TlsAcceptor;

use super::fake_smtp_server::certificate_for;

/// A step of an answer, after its head.
#[derive(Clone)]
enum AnswerStep {
    Bytes(Vec<u8>),
    Wait(Duration),
    /// Waits for [`FakeAssistantProvider::release`].
    Hold,
    /// Closes the connection in the middle of the answer.
    BreakOff,
    /// Keeps the connection open and says nothing more.
    Silence,
}

/// Reads a text from the body of a request.
type ReadFromBody = fn(&Value) -> String;

/// An answer of the script.
#[derive(Clone)]
pub struct FakeAnswer {
    /// `None` to never answer.
    status: Option<u16>,
    headers: Vec<(&'static str, String)>,
    steps: Vec<AnswerStep>,
    /// A text in the steps, and what reads from the request what stands there instead.
    filled_in: Option<(&'static str, ReadFromBody)>,
}

impl FakeAnswer {
    /// A stream of events that begins with this text.
    pub fn stream(text: &str) -> Self {
        Self {
            status: Some(200),
            headers: vec![("content-type", "text/event-stream".to_owned())],
            steps: Vec::new(),
            filled_in: None,
        }
        .then(text)
    }

    /// The same stream in pieces of this many bytes, so that characters are split.
    pub fn stream_in_pieces(text: &str, piece_bytes: usize) -> Self {
        let mut answer = Self::stream("");
        answer.steps = text
            .as_bytes()
            .chunks(piece_bytes)
            .map(|piece| AnswerStep::Bytes(piece.to_vec()))
            .collect();
        answer
    }

    /// Another answer than a stream.
    pub fn json(status: u16, body: &Value) -> Self {
        Self {
            status: Some(status),
            headers: vec![("content-type", "application/json".to_owned())],
            steps: Vec::new(),
            filled_in: None,
        }
        .then(&body.to_string())
    }

    /// Takes the request and never answers.
    pub fn never() -> Self {
        Self {
            status: None,
            headers: Vec::new(),
            steps: vec![AnswerStep::Silence],
            filled_in: None,
        }
    }

    pub fn with_header(mut self, name: &'static str, value: &str) -> Self {
        self.headers.retain(|(other_name, _)| *other_name != name);
        self.headers.push((name, value.to_owned()));
        self
    }

    /// Puts what this reads from the request in place of a text, which no step may split.
    pub fn filling_in(mut self, text: &'static str, read: ReadFromBody) -> Self {
        self.filled_in = Some((text, read));
        self
    }

    pub fn then(self, text: &str) -> Self {
        self.with_step(AnswerStep::Bytes(text.as_bytes().to_vec()))
    }

    pub fn then_wait(self, pause: Duration) -> Self {
        self.with_step(AnswerStep::Wait(pause))
    }

    /// Holds what follows back until the test releases it.
    pub fn then_hold(self) -> Self {
        self.with_step(AnswerStep::Hold)
    }

    pub fn then_break_off(self) -> Self {
        self.with_step(AnswerStep::BreakOff)
    }

    pub fn then_silence(self) -> Self {
        self.with_step(AnswerStep::Silence)
    }

    fn filled_in_from(mut self, question_body: &Value) -> Self {
        let Some((text, read)) = self.filled_in else {
            return self;
        };
        let replacement = read(question_body);
        for step in &mut self.steps {
            if let AnswerStep::Bytes(bytes) = step {
                let filled_in = String::from_utf8_lossy(bytes).replace(text, &replacement);
                *bytes = filled_in.into_bytes();
            }
        }
        self
    }

    fn with_step(mut self, step: AnswerStep) -> Self {
        self.steps.push(step);
        self
    }
}

/// A request as it arrived. Not `Debug`: it holds the key.
#[derive(Clone)]
pub struct ReceivedQuestion {
    pub method: String,
    pub path: String,
    /// By name in small letters.
    pub headers: BTreeMap<String, String>,
    pub body: Value,
}

/// How a connection is answered before the request.
#[derive(Clone)]
enum Protection {
    Unprotected,
    Tls(TlsAcceptor),
    /// Takes the connection and never begins the handshake.
    SilentHandshake,
}

/// What the connections share.
struct Script {
    answers: Mutex<VecDeque<FakeAnswer>>,
    questions: Mutex<Vec<ReceivedQuestion>>,
    releases: Semaphore,
    /// One permit for each connection the client closed before its answer was over.
    hang_ups: Semaphore,
}

/// A running provider. It runs until the test ends.
pub struct FakeAssistantProvider {
    /// The address for the settings, without a path.
    pub address: String,
    authority: Option<CertificateDer<'static>>,
    script: Arc<Script>,
}

impl FakeAssistantProvider {
    /// A provider over plain HTTP that gives these answers in turn, then answers 500.
    pub async fn start(answers: impl IntoIterator<Item = FakeAnswer>) -> Self {
        Self::serve(answers, Protection::Unprotected, None, "http").await
    }

    /// The same over HTTPS, with a certificate for this host from an authority of its own.
    pub async fn start_with_certificate_for(
        host: &str,
        answers: impl IntoIterator<Item = FakeAnswer>,
    ) -> Self {
        let (authority, acceptor) = certificate_for(host);
        Self::serve(answers, Protection::Tls(acceptor), Some(authority), "https").await
    }

    /// A provider that takes connections and never begins the handshake.
    pub async fn start_with_silent_handshake() -> Self {
        Self::serve([], Protection::SilentHandshake, None, "https").await
    }

    async fn serve(
        answers: impl IntoIterator<Item = FakeAnswer>,
        protection: Protection,
        authority: Option<CertificateDer<'static>>,
        scheme: &str,
    ) -> Self {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
            .await
            .expect("a free port");
        let port = listener.local_addr().expect("its address").port();
        let script = Arc::new(Script {
            answers: Mutex::new(answers.into_iter().collect()),
            questions: Mutex::new(Vec::new()),
            releases: Semaphore::new(0),
            hang_ups: Semaphore::new(0),
        });
        let served_script = Arc::clone(&script);
        tokio::spawn(async move {
            while let Ok((connection, _)) = listener.accept().await {
                let script = Arc::clone(&served_script);
                let protection = protection.clone();
                tokio::spawn(async move { script.take_connection(connection, protection).await });
            }
        });
        Self {
            address: format!("{scheme}://localhost:{port}"),
            authority,
            script,
        }
    }

    /// The authority of the certificate.
    pub fn authority(&self) -> CertificateDer<'static> {
        self.authority.clone().expect("a provider over HTTPS")
    }

    /// The requests so far.
    pub fn questions(&self) -> Vec<ReceivedQuestion> {
        let questions = self.script.questions.lock();
        questions.expect("the record is not poisoned").clone()
    }

    /// Lets one held answer go on.
    pub fn release(&self) {
        self.script.releases.add_permits(1);
    }

    /// Waits until the client closed a connection before its answer was over.
    pub async fn hang_up(&self) {
        let hang_up = self.script.hang_ups.acquire().await;
        hang_up.expect("never closed").forget();
    }
}

impl Script {
    async fn take_connection(&self, connection: TcpStream, protection: Protection) {
        // A connection or a handshake that breaks only ends it.
        match protection {
            Protection::Unprotected => {
                self.answer(connection).await;
            }
            Protection::Tls(acceptor) => {
                if let Ok(encrypted) = acceptor.accept(connection).await {
                    self.answer(encrypted).await;
                }
            }
            Protection::SilentHandshake => {
                let _connection = connection;
                std::future::pending::<()>().await;
            }
        }
    }

    /// Answers one request, `None` when the connection is gone.
    async fn answer<Connection>(&self, mut connection: Connection) -> Option<()>
    where
        Connection: AsyncRead + AsyncWrite + Unpin,
    {
        let question = read_question(&mut connection).await?;
        let question_body = question.body.clone();
        self.questions
            .lock()
            .expect("the record is not poisoned")
            .push(question);
        let next_answer = self
            .answers
            .lock()
            .expect("the script is not poisoned")
            .pop_front();
        let answer = next_answer
            .unwrap_or_else(|| FakeAnswer::json(500, &Value::Null))
            .filled_in_from(&question_body);

        let (mut reading, mut writing) = tokio::io::split(connection);
        let mut unexpected = [0; 1];
        tokio::select! {
            written = self.write_answer(&mut writing, answer) => written,
            _ = reading.read(&mut unexpected) => {
                self.hang_ups.add_permits(1);
                None
            }
        }
    }

    async fn write_answer<Connection>(
        &self,
        connection: &mut Connection,
        answer: FakeAnswer,
    ) -> Option<()>
    where
        Connection: AsyncWrite + Unpin,
    {
        if let Some(status) = answer.status {
            let mut head = format!("HTTP/1.1 {status} Answer\r\ntransfer-encoding: chunked\r\n");
            for (name, value) in &answer.headers {
                head.push_str(&format!("{name}: {value}\r\n"));
            }
            head.push_str("\r\n");
            connection.write_all(head.as_bytes()).await.ok()?;
            connection.flush().await.ok()?;
        }
        for step in answer.steps {
            match step {
                // An empty chunk would end the answer.
                AnswerStep::Bytes(bytes) if bytes.is_empty() => {}
                AnswerStep::Bytes(bytes) => {
                    let mut chunk = format!("{:x}\r\n", bytes.len()).into_bytes();
                    chunk.extend_from_slice(&bytes);
                    chunk.extend_from_slice(b"\r\n");
                    connection.write_all(&chunk).await.ok()?;
                    connection.flush().await.ok()?;
                }
                AnswerStep::Wait(pause) => tokio::time::sleep(pause).await,
                AnswerStep::Hold => self.releases.acquire().await.ok()?.forget(),
                AnswerStep::BreakOff => return None,
                AnswerStep::Silence => std::future::pending().await,
            }
        }
        connection.write_all(b"0\r\n\r\n").await.ok()?;
        connection.flush().await.ok()
    }
}

/// Reads a request with a JSON body of a known length.
async fn read_question<Connection>(connection: &mut Connection) -> Option<ReceivedQuestion>
where
    Connection: AsyncRead + Unpin,
{
    let mut received = Vec::new();
    let head_length = loop {
        let end = received.windows(4).position(|bytes| bytes == b"\r\n\r\n");
        if let Some(end) = end {
            break end;
        }
        if connection.read_buf(&mut received).await.ok()? == 0 {
            return None;
        }
    };
    let mut body = received.split_off(head_length + 4);
    let head = String::from_utf8(received).ok()?;
    let mut lines = head.trim_end().split("\r\n");
    let mut request_line = lines.next()?.split(' ');
    let headers: BTreeMap<String, String> = lines
        .filter_map(|line| line.split_once(':'))
        .map(|(name, value)| (name.to_lowercase(), value.trim().to_owned()))
        .collect();
    let body_length: usize = headers.get("content-length")?.parse().ok()?;
    while body.len() < body_length {
        if connection.read_buf(&mut body).await.ok()? == 0 {
            return None;
        }
    }
    Some(ReceivedQuestion {
        method: request_line.next()?.to_owned(),
        path: request_line.next()?.to_owned(),
        headers,
        body: serde_json::from_slice(&body).ok()?,
    })
}
