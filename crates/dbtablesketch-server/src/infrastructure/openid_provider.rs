//! The provider the binary asks (D25): OpenID Connect through the `openidconnect` crate, over the HTTP
//! client the server already has. It follows no redirect, takes answers up to [`MAX_ANSWER_BYTES`] and
//! within [`REQUEST_TIMEOUT`], and calls only `https` addresses, or `http` ones of this machine for an
//! issuer that is on it too. Nothing the provider answers reaches the log.

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, LazyLock};
use std::time::Duration;

use async_trait::async_trait;
use http_body_util::{BodyExt, Full, Limited};
use hyper::body::Bytes;
use hyper_rustls::{HttpsConnector, HttpsConnectorBuilder};
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::TokioExecutor;
use openidconnect::url::Url;
use openidconnect::{
    AsyncHttpClient, DiscoveryError, HttpRequest, HttpResponse, IssuerUrl,
    ProviderMetadataWithLogout,
};
use time::OffsetDateTime;
use tokio::sync::Mutex;

use crate::features::single_sign_on::provider::{OpenIdProvider, ProviderProblem};
use crate::features::single_sign_on::settings::is_loopback;

/// How long one request may take, connecting and reading the answer included.
pub const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// The largest answer taken from the provider. A discovery document and a list of keys are a few
/// kilobytes.
pub const MAX_ANSWER_BYTES: usize = 512 * 1024;

/// How long a discovery document and its keys are used before they are read again.
pub const DISCOVERY_KEPT_FOR: time::Duration = time::Duration::hours(1);

/// How long after reading the keys an unknown one is not looked for again, so that tokens with made-up
/// keys cannot have the provider asked all the time.
pub const UNKNOWN_KEY_PAUSE: time::Duration = time::Duration::minutes(1);

type ProviderConnector = HttpsConnector<HttpConnector>;

/// The connector with the operating system's CA roots, read once per process: `None` when there are
/// none to trust.
static CONNECTOR: LazyLock<Option<ProviderConnector>> = LazyLock::new(|| {
    // Deprecated for having no post-quantum key exchange; `github_releases.rs` says why it is used.
    #[allow(deprecated)]
    let tls_provider = rustls::crypto::ring::default_provider();
    match HttpsConnectorBuilder::new().with_provider_and_native_roots(tls_provider) {
        Ok(connector_builder) => Some(connector_builder.https_or_http().enable_http1().build()),
        Err(error) => {
            tracing::warn!(%error, "no CA roots found; the sign-in provider cannot be reached");
            None
        }
    }
});

/// Why a request to the provider got no answer to read.
#[derive(Clone, Copy, Debug, PartialEq, Eq, thiserror::Error)]
enum RequestProblem {
    #[error("the address is not one this server may call")]
    AddressRefused,
    #[error("the operating system has no CA roots")]
    NoAuthorities,
    #[error("there was no answer in time")]
    TimedOut,
    #[error("the connection failed")]
    ConnectionFailed,
    #[error("the answer is too large or broke off")]
    AnswerRefused,
}

/// What was read from a provider, and when.
struct KeptDiscovery {
    issuer: String,
    metadata: Arc<ProviderMetadataWithLogout>,
    read_at: OffsetDateTime,
    /// When an unknown key last had the provider asked, also when that failed.
    unknown_key_looked_for_at: Option<OffsetDateTime>,
}

/// The provider over HTTP as an [`OpenIdProvider`]. One is shared by every request, since it keeps what
/// it read.
pub struct HttpOpenIdProvider {
    request_timeout: Duration,
    /// Held while the provider is asked, so that sign-ins at the same moment ask once.
    kept: Mutex<Option<KeptDiscovery>>,
}

impl Default for HttpOpenIdProvider {
    fn default() -> Self {
        Self::with_request_timeout(REQUEST_TIMEOUT)
    }
}

impl HttpOpenIdProvider {
    /// The adapter with another request timeout, so a test of the timeout does not wait 10 seconds.
    pub fn with_request_timeout(request_timeout: Duration) -> Self {
        Self {
            request_timeout,
            kept: Mutex::new(None),
        }
    }

    /// The issuer's discovery document with its keys, as read in the last [`DISCOVERY_KEPT_FOR`] or
    /// read now.
    pub async fn discovery(
        &self,
        issuer: &str,
        now: OffsetDateTime,
    ) -> Result<Arc<ProviderMetadataWithLogout>, ProviderProblem> {
        let mut kept = self.kept.lock().await;
        if let Some(kept) = kept.as_ref()
            && kept.issuer == issuer
            && now - kept.read_at < DISCOVERY_KEPT_FOR
        {
            return Ok(Arc::clone(&kept.metadata));
        }
        self.read_and_keep(&mut kept, issuer, now).await
    }

    /// The same for a token whose key [`Self::discovery`] does not have: read again, but not within
    /// [`UNKNOWN_KEY_PAUSE`] of the last time, when what is kept is answered.
    pub async fn discovery_for_unknown_key(
        &self,
        issuer: &str,
        now: OffsetDateTime,
    ) -> Result<Arc<ProviderMetadataWithLogout>, ProviderProblem> {
        let mut kept = self.kept.lock().await;
        if let Some(kept) = kept.as_mut()
            && kept.issuer == issuer
        {
            let last_asked_at = kept
                .unknown_key_looked_for_at
                .map_or(kept.read_at, |looked_for_at| {
                    looked_for_at.max(kept.read_at)
                });
            if now - last_asked_at < UNKNOWN_KEY_PAUSE {
                return Ok(Arc::clone(&kept.metadata));
            }
            kept.unknown_key_looked_for_at = Some(now);
        }
        self.read_and_keep(&mut kept, issuer, now).await
    }

    /// Asks the provider and keeps what it answers. After a failure what was kept stays.
    async fn read_and_keep(
        &self,
        kept: &mut Option<KeptDiscovery>,
        issuer: &str,
        now: OffsetDateTime,
    ) -> Result<Arc<ProviderMetadataWithLogout>, ProviderProblem> {
        let metadata = Arc::new(self.ask(issuer).await?);
        *kept = Some(KeptDiscovery {
            issuer: issuer.to_owned(),
            metadata: Arc::clone(&metadata),
            read_at: now,
            unknown_key_looked_for_at: None,
        });
        Ok(metadata)
    }

    /// Reads the discovery document and the keys, and checks that this server can use them.
    async fn ask(&self, issuer: &str) -> Result<ProviderMetadataWithLogout, ProviderProblem> {
        let refuse = |reason: &'static str| {
            tracing::warn!(reason, "the sign-in provider cannot be used");
            ProviderProblem::Unreachable
        };
        let issuer_url =
            IssuerUrl::new(issuer.to_owned()).map_err(|_| refuse("the issuer is no address"))?;
        let is_on_this_machine = is_loopback(issuer_url.url());
        let http_client = BoundedHttpClient {
            request_timeout: self.request_timeout,
            is_issuer_on_this_machine: is_on_this_machine,
        };
        let metadata = ProviderMetadataWithLogout::discover_async(issuer_url, &http_client)
            .await
            .map_err(|error| match error {
                DiscoveryError::Validation(_) => {
                    tracing::warn!("the sign-in provider names another issuer");
                    ProviderProblem::IssuerMismatch
                }
                DiscoveryError::Request(problem) => {
                    tracing::warn!(%problem, "the sign-in provider cannot be reached");
                    ProviderProblem::Unreachable
                }
                // The other kinds hold parts of the answer.
                _ => refuse("its answer is no discovery document or no list of keys"),
            })?;
        let Some(token_endpoint) = metadata.token_endpoint() else {
            return Err(refuse("it names no address to get tokens at"));
        };
        let end_session_endpoint = metadata
            .additional_metadata()
            .end_session_endpoint
            .as_ref()
            .map(|endpoint| endpoint.url());
        let used_addresses = [
            metadata.authorization_endpoint().url(),
            token_endpoint.url(),
        ];
        let are_addresses_allowed = used_addresses
            .into_iter()
            .chain(end_session_endpoint)
            .all(|address| is_allowed_address(address, is_on_this_machine));
        if !are_addresses_allowed {
            return Err(refuse("it names an address without https"));
        }
        if metadata.jwks().keys().is_empty() {
            return Err(refuse("it has no key this server can use"));
        }
        Ok(metadata)
    }
}

/// The requests of the `openidconnect` crate for one issuer, within this server's bounds.
struct BoundedHttpClient {
    request_timeout: Duration,
    is_issuer_on_this_machine: bool,
}

impl<'client> AsyncHttpClient<'client> for BoundedHttpClient {
    type Error = RequestProblem;
    type Future =
        Pin<Box<dyn Future<Output = Result<HttpResponse, RequestProblem>> + Send + 'client>>;

    fn call(&'client self, request: HttpRequest) -> Self::Future {
        Box::pin(self.send(request))
    }
}

impl BoundedHttpClient {
    /// One request to the provider and its whole answer, whatever its status.
    async fn send(&self, request: HttpRequest) -> Result<HttpResponse, RequestProblem> {
        let address =
            Url::parse(&request.uri().to_string()).map_err(|_| RequestProblem::AddressRefused)?;
        if !is_allowed_address(&address, self.is_issuer_on_this_machine) {
            return Err(RequestProblem::AddressRefused);
        }
        let connector = CONNECTOR.clone().ok_or(RequestProblem::NoAuthorities)?;
        // A client for each request: there are few, and none may wait in a pool between them.
        let client: Client<_, Full<Bytes>> = Client::builder(TokioExecutor::new()).build(connector);
        let request = request.map(|body| Full::new(Bytes::from(body)));
        let answer = async {
            let response = client
                .request(request)
                .await
                .map_err(|_| RequestProblem::ConnectionFailed)?;
            let (parts, body) = response.into_parts();
            let body = Limited::new(body, MAX_ANSWER_BYTES)
                .collect()
                .await
                .map_err(|_| RequestProblem::AnswerRefused)?
                .to_bytes();
            Ok(HttpResponse::from_parts(parts, body.to_vec()))
        };
        tokio::time::timeout(self.request_timeout, answer)
            .await
            .map_err(|_| RequestProblem::TimedOut)?
    }
}

/// Whether the server may call the address or send a browser there: `https`, or `http` on this machine
/// when the issuer is on it as well.
fn is_allowed_address(address: &Url, is_issuer_on_this_machine: bool) -> bool {
    match address.scheme() {
        "https" => true,
        "http" => is_issuer_on_this_machine && is_loopback(address),
        _ => false,
    }
}

#[async_trait]
impl OpenIdProvider for HttpOpenIdProvider {
    async fn read_discovery(
        &self,
        issuer: &str,
        now: OffsetDateTime,
    ) -> Result<(), ProviderProblem> {
        let mut kept = self.kept.lock().await;
        self.read_and_keep(&mut kept, issuer, now).await?;
        Ok(())
    }
}
