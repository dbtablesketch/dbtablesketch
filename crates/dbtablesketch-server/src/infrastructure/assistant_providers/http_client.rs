//! The HTTP client of the assistant's providers (AI-11.2): one `POST` on a connection of its own, over
//! HTTPS with the operating system's CA roots or over plain HTTP. It follows no redirect, sends nothing
//! that says who asks, never sends a request twice, and logs nothing of a request or an answer.

use std::future::Future;
use std::io;
use std::sync::{Arc, LazyLock};
use std::time::Duration;

use http_body_util::{BodyExt, Full, Limited};
use hyper::body::{Bytes, Incoming};
use hyper::client::conn::http1::{SendRequest, handshake};
use hyper::header::{
    ACCEPT, CONTENT_TYPE, HOST, HeaderMap, HeaderName, HeaderValue, RETRY_AFTER, USER_AGENT,
};
use hyper::rt::{Read, Write};
use hyper::{Method, Request, Response, StatusCode, Uri};
use hyper_rustls::ConfigBuilderExt;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::TokioIo;
use rustls::pki_types::{CertificateDer, ServerName};
use rustls::{ClientConfig, ConfigBuilder, RootCertStore, WantsVerifier};
use serde_json::Value;
use tokio::net::TcpStream;
use tokio::task::JoinHandle;
use tokio::time::timeout;
use tokio_rustls::TlsConnector;
use tower_service::Service;

use crate::features::assistant::provider::{FailureKind, ProviderFailure};

/// The media type of an answer that comes as a stream.
const EVENT_STREAM: &str = "text/event-stream";

/// The largest error answer read for its code.
const MAX_ERROR_BYTES: usize = 64 * 1024;

/// The longest error code taken from a provider.
const MAX_CODE_CHARACTERS: usize = 64;

/// How long the client waits (AI-11.5).
#[derive(Clone, Copy, Debug)]
pub struct TimeLimits {
    /// For a connection, its TLS handshake included.
    pub connecting: Duration,
    /// For the next byte, from the request on.
    pub silence: Duration,
}

impl Default for TimeLimits {
    fn default() -> Self {
        Self {
            connecting: Duration::from_secs(10),
            silence: Duration::from_secs(120),
        }
    }
}

/// TLS with the operating system's CA roots, read once per process: `None` when there are none to
/// trust.
static SYSTEM_TLS: LazyLock<Option<Arc<ClientConfig>>> = LazyLock::new(|| {
    match tls_versions().and_then(ConfigBuilderExt::with_native_roots) {
        Ok(tls_builder) => Some(Arc::new(tls_builder.with_no_client_auth())),
        Err(error) => {
            tracing::warn!(%error, "no CA roots found; the assistant's provider cannot be reached over HTTPS");
            None
        }
    }
});

/// The beginning of every TLS configuration here.
fn tls_versions() -> io::Result<ConfigBuilder<ClientConfig, WantsVerifier>> {
    // Deprecated for having no post-quantum key exchange; `github_releases.rs` says why it is used.
    #[allow(deprecated)]
    let tls_provider = rustls::crypto::ring::default_provider();
    ClientConfig::builder_with_provider(Arc::new(tls_provider))
        .with_safe_default_protocol_versions()
        .map_err(io::Error::other)
}

/// Sends the requests of the adapters. It knows no provider and no key.
#[derive(Clone)]
pub struct ProviderHttpClient {
    user_agent: String,
    time_limits: TimeLimits,
    /// In place of [`SYSTEM_TLS`].
    own_tls: Option<Arc<ClientConfig>>,
}

impl ProviderHttpClient {
    /// The client with the server's `User-Agent`.
    pub fn new(user_agent: String) -> Self {
        Self {
            user_agent,
            time_limits: TimeLimits::default(),
            own_tls: None,
        }
    }

    /// The same client with other time limits, so that a test does not wait for minutes.
    pub fn with_time_limits(self, time_limits: TimeLimits) -> Self {
        Self {
            time_limits,
            ..self
        }
    }

    /// The same client trusting one authority in place of the operating system's, so that a test can
    /// make its own certificates. Code, never a setting.
    pub fn trusting_only(self, authority: CertificateDer<'static>) -> Self {
        let mut roots = RootCertStore::empty();
        roots.add(authority).expect("a certificate of an authority");
        let tls = tls_versions()
            .expect("the provider has the default versions")
            .with_root_certificates(roots)
            .with_no_client_auth();
        Self {
            own_tls: Some(Arc::new(tls)),
            ..self
        }
    }

    /// Sends the JSON to the address with these headers beside its own, and answers once the provider
    /// began a stream of events.
    pub async fn post_for_events(
        &self,
        address: &str,
        headers: Vec<(HeaderName, HeaderValue)>,
        json: Vec<u8>,
    ) -> Result<EventBody, ProviderFailure> {
        let address: Uri = address.parse().map_err(|_| FailureKind::NotConnected)?;
        let request = self
            .request(&address, headers, json)
            .ok_or(FailureKind::NotConnected)?;
        let mut connection = timeout(self.time_limits.connecting, self.connect(address))
            .await
            .map_err(|_| FailureKind::NotConnected)??;
        let response = timeout(
            self.time_limits.silence,
            connection.sender.send_request(request),
        )
        .await
        .map_err(|_| FailureKind::TimedOut)?
        .map_err(|_| FailureKind::BrokenOff)?;
        self.event_body(response, connection).await
    }

    fn request(
        &self,
        address: &Uri,
        headers: Vec<(HeaderName, HeaderValue)>,
        json: Vec<u8>,
    ) -> Option<Request<Full<Bytes>>> {
        let mut request = Request::builder()
            .method(Method::POST)
            .uri(address.path())
            .header(HOST, address.authority()?.as_str())
            .header(USER_AGENT, &self.user_agent)
            .header(CONTENT_TYPE, "application/json")
            .header(ACCEPT, EVENT_STREAM)
            .body(Full::new(Bytes::from(json)))
            .ok()?;
        request.headers_mut().extend(headers);
        Some(request)
    }

    async fn connect(&self, address: Uri) -> Result<OpenConnection, FailureKind> {
        let host = address.host().unwrap_or_default();
        let host = host
            .trim_start_matches('[')
            .trim_end_matches(']')
            .to_owned();
        let is_https = address.scheme_str() == Some("https");
        let mut connector = HttpConnector::new();
        connector.enforce_http(false);
        connector.set_nodelay(true);
        let connection = connector
            .call(address)
            .await
            .map_err(|_| FailureKind::NotConnected)?;
        if !is_https {
            return OpenConnection::start(connection).await;
        }
        let encrypted = self.encrypt(connection.into_inner(), host).await?;
        OpenConnection::start(TokioIo::new(encrypted)).await
    }

    async fn encrypt(
        &self,
        connection: TcpStream,
        host: String,
    ) -> Result<tokio_rustls::client::TlsStream<TcpStream>, FailureKind> {
        let tls = self
            .own_tls
            .as_ref()
            .or(SYSTEM_TLS.as_ref())
            .ok_or(FailureKind::TlsRefused)?;
        let server_name = ServerName::try_from(host).map_err(|_| FailureKind::TlsRefused)?;
        TlsConnector::from(Arc::clone(tls))
            .connect(server_name, connection)
            .await
            .map_err(|_| FailureKind::TlsRefused)
    }

    /// The body of an answer that is a stream of events, else why it is none.
    async fn event_body(
        &self,
        response: Response<Incoming>,
        connection: OpenConnection,
    ) -> Result<EventBody, ProviderFailure> {
        let status = response.status();
        if status.is_redirection() {
            return Err(ProviderFailure {
                status: Some(status.as_u16()),
                ..FailureKind::Redirected.into()
            });
        }
        if status != StatusCode::OK {
            let retry_after = retry_after(response.headers());
            let error = timeout(self.time_limits.silence, error_of(response)).await;
            return Err(ProviderFailure {
                status: Some(status.as_u16()),
                retry_after,
                ..refusal(&error.unwrap_or_default())
            });
        }
        if !may_be_event_stream(response.headers()) {
            return Err(FailureKind::NotUnderstood.into());
        }
        Ok(EventBody {
            incoming: response.into_body(),
            silence_limit: self.time_limits.silence,
            _connection: connection,
        })
    }
}

/// A header with a secret in it, which no debug output shows.
pub fn secret_header(
    name: HeaderName,
    text: &str,
) -> Result<(HeaderName, HeaderValue), FailureKind> {
    let mut value = HeaderValue::from_str(text).map_err(|_| FailureKind::NotConnected)?;
    value.set_sensitive(true);
    Ok((name, value))
}

/// A connection that is served until this is dropped.
struct OpenConnection {
    sender: SendRequest<Full<Bytes>>,
    serving: JoinHandle<()>,
}

impl OpenConnection {
    async fn start<Connection>(connection: Connection) -> Result<Self, FailureKind>
    where
        Connection: Read + Write + Unpin + Send + 'static,
    {
        let (sender, connection) = handshake(connection)
            .await
            .map_err(|_| FailureKind::NotConnected)?;
        let serving = tokio::spawn(async move {
            // What goes wrong here is seen by the one who reads the answer.
            let _ = connection.await;
        });
        Ok(Self { sender, serving })
    }
}

impl Drop for OpenConnection {
    fn drop(&mut self) {
        self.serving.abort();
    }
}

/// The body of an answer while it comes. Dropping it closes the connection.
pub struct EventBody {
    incoming: Incoming,
    silence_limit: Duration,
    _connection: OpenConnection,
}

impl EventBody {
    /// The next bytes, `None` at the end.
    pub async fn next_bytes(&mut self) -> Result<Option<Bytes>, FailureKind> {
        loop {
            let frame = within(self.silence_limit, self.incoming.frame()).await?;
            match frame {
                None => return Ok(None),
                Some(Err(_)) => return Err(FailureKind::BrokenOff),
                Some(Ok(frame)) => {
                    if let Ok(bytes) = frame.into_data() {
                        return Ok(Some(bytes));
                    }
                }
            }
        }
    }
}

async fn within<Answer>(
    silence_limit: Duration,
    answer: impl Future<Output = Answer>,
) -> Result<Answer, FailureKind> {
    timeout(silence_limit, answer)
        .await
        .map_err(|_| FailureKind::TimedOut)
}

/// The failure an error of the provider is, from the JSON it came in: `{"error": {"code", "type"}}` in
/// both kinds of API, some servers without the outer object. A number as the code is a status. The
/// Messages API has its code in `details.error_code`
/// (<https://platform.claude.com/docs/en/api/errors>, read on 2026-12-30).
pub fn refusal(body: &Value) -> ProviderFailure {
    let error = body.get("error").unwrap_or(body);
    let status = error
        .get("code")
        .and_then(Value::as_u64)
        .and_then(|code| u16::try_from(code).ok())
        .filter(|code| (400..=599).contains(code));
    let code = ["/code", "/details/error_code", "/type"]
        .iter()
        .filter_map(|field| error.pointer(field)?.as_str())
        .find(|text| is_error_code(text));
    ProviderFailure {
        status,
        code: code.map(str::to_owned),
        ..FailureKind::Refused.into()
    }
}

/// Whether the text is an error code and no sentence and no key: letters and `_` only.
fn is_error_code(text: &str) -> bool {
    (1..=MAX_CODE_CHARACTERS).contains(&text.len())
        && text
            .bytes()
            .all(|byte| byte.is_ascii_alphabetic() || byte == b'_')
}

/// The JSON of an error answer, `null` when it is none or too large.
async fn error_of(response: Response<Incoming>) -> Value {
    let body = Limited::new(response.into_body(), MAX_ERROR_BYTES);
    match body.collect().await {
        Ok(body) => serde_json::from_slice(&body.to_bytes()).unwrap_or_default(),
        Err(_) => Value::Null,
    }
}

/// `Retry-After` in seconds. A date there counts as none.
fn retry_after(headers: &HeaderMap) -> Option<Duration> {
    let seconds = headers.get(RETRY_AFTER)?.to_str().ok()?.trim().parse();
    seconds.ok().map(Duration::from_secs)
}

/// Whether the answer says that it is a stream of events, or does not say what it is.
fn may_be_event_stream(headers: &HeaderMap) -> bool {
    headers.get(CONTENT_TYPE).is_none_or(|content_type| {
        content_type
            .as_bytes()
            .get(..EVENT_STREAM.len())
            .is_some_and(|start| start.eq_ignore_ascii_case(EVENT_STREAM.as_bytes()))
    })
}
