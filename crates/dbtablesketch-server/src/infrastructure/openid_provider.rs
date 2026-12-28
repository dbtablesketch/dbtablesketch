//! The provider the binary asks (D25): OpenID Connect through the `openidconnect` crate, over the HTTP
//! client the server already has. It follows no redirect, takes answers up to [`MAX_ANSWER_BYTES`] and
//! within [`REQUEST_TIMEOUT`], and calls only `https` addresses, or `http` ones of this machine for an
//! issuer that is on it too. Nothing the provider answers reaches the log.

use std::borrow::Cow;
use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, LazyLock};
use std::time::{Duration, Instant};

use async_trait::async_trait;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use chrono::{DateTime, Utc};
use http_body_util::{BodyExt, Full, Limited};
use hyper::body::Bytes;
use hyper_rustls::{HttpsConnector, HttpsConnectorBuilder};
use hyper_util::client::legacy::Client;
use hyper_util::client::legacy::connect::HttpConnector;
use hyper_util::rt::TokioExecutor;
use openidconnect::core::{
    CoreAuthPrompt, CoreAuthenticationFlow, CoreClient, CoreClientAuthMethod,
    CoreErrorResponseType, CoreIdToken, CoreIdTokenClaims, CoreIdTokenVerifier,
    CoreJwsSigningAlgorithm,
};
use openidconnect::url::Url;
use openidconnect::{
    AsyncHttpClient, AuthType, AuthorizationCode, ClaimsVerificationError, ClientId, ClientSecret,
    CsrfToken, DiscoveryError, HttpRequest, HttpResponse, IssuerUrl, Nonce, PkceCodeChallenge,
    PkceCodeVerifier, ProviderMetadataWithLogout, RedirectUrl, RequestTokenError, Scope,
    SignatureVerificationError, TokenResponse,
};
use time::OffsetDateTime;
use tokio::sync::Mutex;

use crate::features::single_sign_on::identity::{ProviderClaims, ProviderIdentity};
use crate::features::single_sign_on::provider::{
    AuthorizationRequest, CodeExchange, OpenIdProvider, ProviderProblem,
};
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

/// How long a discovery document and its keys may be used in all, while the provider does not answer
/// when they should be read again. A short failure of that one address keeps nobody out, and a key the
/// provider withdrew does not stay good for long.
pub const DISCOVERY_USABLE_FOR: time::Duration = time::Duration::hours(2);

/// How long after a failure the provider is not asked again, when there is nothing to use instead.
pub const FAILURE_PAUSE: time::Duration = time::Duration::seconds(5);

/// The same while what was read before is still used.
pub const FAILURE_PAUSE_WHILE_USABLE: time::Duration = time::Duration::minutes(1);

/// The longest subject taken: the standard allows 255 characters.
const SUBJECT_MAX_CHARACTERS: usize = 255;

/// The algorithms an ID token may be signed with, whatever the provider's discovery document says: only
/// those with a key pair. With `HS256` the client secret would sign, and `none` signs nothing.
const TOKEN_ALGORITHMS: [CoreJwsSigningAlgorithm; 9] = [
    CoreJwsSigningAlgorithm::RsaSsaPkcs1V15Sha256,
    CoreJwsSigningAlgorithm::RsaSsaPkcs1V15Sha384,
    CoreJwsSigningAlgorithm::RsaSsaPkcs1V15Sha512,
    CoreJwsSigningAlgorithm::RsaSsaPssSha256,
    CoreJwsSigningAlgorithm::RsaSsaPssSha384,
    CoreJwsSigningAlgorithm::RsaSsaPssSha512,
    CoreJwsSigningAlgorithm::EcdsaP256Sha256,
    CoreJwsSigningAlgorithm::EcdsaP384Sha384,
    CoreJwsSigningAlgorithm::EdDsa,
];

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

/// A provider that could not be asked, and since when.
struct KeptFailure {
    issuer: String,
    problem: ProviderProblem,
    failed_at: OffsetDateTime,
}

/// What is remembered of the provider between the sign-ins.
#[derive(Default)]
struct ProviderMemory {
    discovery: Option<KeptDiscovery>,
    failure: Option<KeptFailure>,
}

impl ProviderMemory {
    /// What was read from this issuer less than `max_age` ago.
    fn discovery_within(
        &self,
        issuer: &str,
        now: OffsetDateTime,
        max_age: time::Duration,
    ) -> Option<Arc<ProviderMetadataWithLogout>> {
        self.discovery
            .as_ref()
            .filter(|kept| kept.issuer == issuer && now - kept.read_at < max_age)
            .map(|kept| Arc::clone(&kept.metadata))
    }

    /// Why this issuer could not be asked less than `pause` ago. A failure that came after `now` counts
    /// too: whoever waited for it is answered with it.
    fn failure_within(
        &self,
        issuer: &str,
        now: OffsetDateTime,
        pause: time::Duration,
    ) -> Option<ProviderProblem> {
        self.failure
            .as_ref()
            .filter(|failure| failure.issuer == issuer && now - failure.failed_at < pause)
            .map(|failure| failure.problem)
    }
}

/// The provider over HTTP as an [`OpenIdProvider`]. One is shared by every request, since it keeps what
/// it read.
pub struct HttpOpenIdProvider {
    request_timeout: Duration,
    /// Held while the provider is asked, so that sign-ins at the same moment ask once.
    memory: Mutex<ProviderMemory>,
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
            memory: Mutex::new(ProviderMemory::default()),
        }
    }

    /// The issuer's discovery document with its keys, as read in the last [`DISCOVERY_KEPT_FOR`] or
    /// read now. When it cannot be read now, what is kept is used for up to [`DISCOVERY_USABLE_FOR`]
    /// in all. Everybody who waited for a provider that does not answer gets that one failure, and so
    /// does whoever comes shortly after, so nobody waits for more than the request that is under way
    /// and one of their own.
    pub async fn discovery(
        &self,
        issuer: &str,
        now: OffsetDateTime,
    ) -> Result<Arc<ProviderMetadataWithLogout>, ProviderProblem> {
        let mut memory = self.memory.lock().await;
        if let Some(metadata) = memory.discovery_within(issuer, now, DISCOVERY_KEPT_FOR) {
            return Ok(metadata);
        }
        let usable_metadata = memory.discovery_within(issuer, now, DISCOVERY_USABLE_FOR);
        let pause = if usable_metadata.is_some() {
            FAILURE_PAUSE_WHILE_USABLE
        } else {
            FAILURE_PAUSE
        };
        let read = match memory.failure_within(issuer, now, pause) {
            Some(problem) => Err(problem),
            None => self.read_and_keep(&mut memory, issuer, now).await,
        };
        match (read, usable_metadata) {
            // A document that names another issuer is an answer, and one to refuse.
            (Err(ProviderProblem::Unreachable), Some(metadata)) => Ok(metadata),
            (read, _) => read,
        }
    }

    /// The same for a token whose key [`Self::discovery`] does not have: read again, but not within
    /// [`UNKNOWN_KEY_PAUSE`] of the last time, when what is kept is answered.
    pub async fn discovery_for_unknown_key(
        &self,
        issuer: &str,
        now: OffsetDateTime,
    ) -> Result<Arc<ProviderMetadataWithLogout>, ProviderProblem> {
        let mut memory = self.memory.lock().await;
        if let Some(kept) = memory.discovery.as_mut()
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
        self.read_and_keep(&mut memory, issuer, now).await
    }

    /// Asks the provider and keeps what it answers, or that it failed. After a failure what was kept
    /// stays.
    async fn read_and_keep(
        &self,
        memory: &mut ProviderMemory,
        issuer: &str,
        now: OffsetDateTime,
    ) -> Result<Arc<ProviderMetadataWithLogout>, ProviderProblem> {
        let started = Instant::now();
        match self.ask(issuer).await {
            Ok(metadata) => {
                let metadata = Arc::new(metadata);
                memory.failure = None;
                memory.discovery = Some(KeptDiscovery {
                    issuer: issuer.to_owned(),
                    metadata: Arc::clone(&metadata),
                    read_at: now,
                    unknown_key_looked_for_at: None,
                });
                Ok(metadata)
            }
            Err(problem) => {
                memory.failure = Some(KeptFailure {
                    issuer: issuer.to_owned(),
                    problem,
                    // Not `now`: a timeout would use up the pause before it begins.
                    failed_at: now + started.elapsed(),
                });
                Err(problem)
            }
        }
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
        let http_client = self.http_client_for(&issuer_url);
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

    fn http_client_for(&self, issuer: &IssuerUrl) -> BoundedHttpClient {
        BoundedHttpClient {
            request_timeout: self.request_timeout,
            is_issuer_on_this_machine: is_loopback(issuer.url()),
        }
    }

    /// The ID token the provider gives for the code, not checked yet.
    async fn token_for_code(
        &self,
        metadata: &ProviderMetadataWithLogout,
        exchange: &CodeExchange<'_>,
    ) -> Result<CoreIdToken, ProviderProblem> {
        let client = CoreClient::from_provider_metadata(
            metadata.clone(),
            ClientId::new(exchange.client.client_id.to_owned()),
            Some(ClientSecret::new(exchange.client_secret.value().to_owned())),
        )
        .set_auth_type(client_authentication(metadata))
        .set_redirect_uri(redirect_url(exchange.client.redirect_address)?);
        let http_client = self.http_client_for(metadata.issuer());
        let answer = client
            .exchange_code(AuthorizationCode::new(exchange.code.to_owned()))
            .map_err(|_| refused("the provider names no address to get tokens at"))?
            .set_pkce_verifier(PkceCodeVerifier::new(exchange.pkce_verifier.to_owned()))
            .request_async(&http_client)
            .await
            .map_err(|error| match error {
                RequestTokenError::ServerResponse(response) => refused(match response.error() {
                    CoreErrorResponseType::InvalidClient => {
                        "the provider does not take this server's client id and secret"
                    }
                    CoreErrorResponseType::InvalidGrant => {
                        "the provider does not take the code or the redirect address"
                    }
                    _ => "the provider refuses to give a token",
                }),
                RequestTokenError::Request(problem) => {
                    tracing::warn!(%problem, "the sign-in provider cannot be asked for a token");
                    ProviderProblem::SignInRefused
                }
                // The other kinds hold parts of the answer.
                _ => refused("the provider's answer is no token"),
            })?;
        answer
            .id_token()
            .cloned()
            .ok_or_else(|| refused("the provider's answer has no ID token"))
    }
}

/// How this server proves to the provider who it is: with HTTP Basic, the standard's default, unless the
/// provider takes the client secret only in the request's body.
fn client_authentication(metadata: &ProviderMetadataWithLogout) -> AuthType {
    let takes_only_the_body = metadata
        .token_endpoint_auth_methods_supported()
        .is_some_and(|methods| {
            methods.contains(&CoreClientAuthMethod::ClientSecretPost)
                && !methods.contains(&CoreClientAuthMethod::ClientSecretBasic)
        });
    if takes_only_the_body {
        AuthType::RequestBody
    } else {
        AuthType::BasicAuth
    }
}

fn redirect_url(redirect_address: &str) -> Result<RedirectUrl, ProviderProblem> {
    RedirectUrl::new(redirect_address.to_owned())
        .map_err(|_| refused("the public URL of this server is no address"))
}

/// Writes why a sign-in is refused. The reason is this server's own text and never the provider's, which
/// could hold the code, a claim or the token.
fn refused(reason: &'static str) -> ProviderProblem {
    tracing::warn!(reason, "a sign-in at the provider is refused");
    ProviderProblem::SignInRefused
}

/// The token's claims once every check has passed (TM-08.3).
fn checked_claims<'token>(
    token: &'token CoreIdToken,
    metadata: &ProviderMetadataWithLogout,
    exchange: &CodeExchange<'_>,
    now: OffsetDateTime,
) -> Result<&'token CoreIdTokenClaims, ClaimsVerificationError> {
    let client_id = ClientId::new(exchange.client.client_id.to_owned());
    let now = DateTime::<Utc>::from_timestamp(now.unix_timestamp(), 0)
        .ok_or_else(|| ClaimsVerificationError::Expired(String::new()))?;
    // As for a client without a secret, so that no secret can be a key here, and with this server's own
    // algorithms. The token's other audiences are looked at below, with the authorized party.
    let verifier = CoreIdTokenVerifier::new_public_client(
        client_id.clone(),
        metadata.issuer().clone(),
        metadata.jwks().clone(),
    )
    .set_allowed_algs(TOKEN_ALGORITHMS)
    .set_other_audience_verifier_fn(|_| true)
    .set_time_fn(move || now);
    let claims = token.claims(&verifier, &Nonce::new(exchange.nonce.to_owned()))?;
    // The crate leaves this check out. A token for several must say that it was made for this server.
    let is_made_for_this_server = match claims.authorized_party() {
        Some(authorized_party) => *authorized_party == client_id,
        None => claims.audiences().len() == 1,
    };
    if !is_made_for_this_server {
        return Err(ClaimsVerificationError::InvalidAudience(String::new()));
    }
    Ok(claims)
}

/// Every claim of a token that passed [`checked_claims`], as the provider wrote them: the crate's own type
/// knows only the standard ones and reads the text `"true"` as `true`. They come from the very text the
/// signature is over.
fn written_claims(token: &CoreIdToken) -> Option<ProviderClaims> {
    let token_text = token.to_string();
    let payload = URL_SAFE_NO_PAD.decode(token_text.split('.').nth(1)?).ok()?;
    serde_json::from_slice(&payload)
        .ok()
        .map(ProviderClaims::new)
}

/// The reason for the log. The crate's own texts quote the token.
fn reason_of(error: &ClaimsVerificationError) -> &'static str {
    match error {
        ClaimsVerificationError::Expired(_) => "the ID token has expired",
        ClaimsVerificationError::InvalidAudience(_) => "the ID token is for another client",
        ClaimsVerificationError::InvalidIssuer(_) => "the ID token is from another issuer",
        ClaimsVerificationError::InvalidNonce(_) => "the ID token is for another sign-in",
        ClaimsVerificationError::SignatureVerification(_) => {
            "the ID token's signature or algorithm is not accepted"
        }
        _ => "the ID token is not accepted",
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
        let mut memory = self.memory.lock().await;
        self.read_and_keep(&mut memory, issuer, now).await?;
        Ok(())
    }

    async fn authorization_address(
        &self,
        request: &AuthorizationRequest<'_>,
        now: OffsetDateTime,
    ) -> Result<String, ProviderProblem> {
        let metadata = self.discovery(request.client.issuer, now).await?;
        let redirect_url = redirect_url(request.client.redirect_address)?;
        let client = CoreClient::from_provider_metadata(
            metadata.as_ref().clone(),
            ClientId::new(request.client.client_id.to_owned()),
            None,
        );
        let state = CsrfToken::new(request.state.to_owned());
        let nonce = Nonce::new(request.nonce.to_owned());
        let mut authorization = client
            .authorize_url(
                CoreAuthenticationFlow::AuthorizationCode,
                move || state,
                move || nonce,
            )
            .add_scope(Scope::new("email".to_owned()))
            .add_scope(Scope::new("profile".to_owned()))
            .set_pkce_challenge(PkceCodeChallenge::from_code_verifier_sha256(
                &PkceCodeVerifier::new(request.pkce_verifier.to_owned()),
            ))
            .set_redirect_uri(Cow::Owned(redirect_url));
        if request.asks_to_sign_in_again {
            authorization = authorization
                .add_prompt(CoreAuthPrompt::Login)
                .set_max_age(Duration::ZERO);
        }
        let (address, _, _) = authorization.url();
        Ok(address.into())
    }

    async fn sign_out_address(
        &self,
        issuer: &str,
        client_id: &str,
        now: OffsetDateTime,
    ) -> Result<Option<String>, ProviderProblem> {
        let metadata = self.discovery(issuer, now).await?;
        let endpoint = metadata.additional_metadata().end_session_endpoint.as_ref();
        Ok(endpoint.map(|endpoint| {
            let mut address = endpoint.url().clone();
            address
                .query_pairs_mut()
                .append_pair("client_id", client_id);
            address.into()
        }))
    }

    async fn exchange_code(
        &self,
        exchange: &CodeExchange<'_>,
        now: OffsetDateTime,
    ) -> Result<ProviderIdentity, ProviderProblem> {
        let issuer = exchange.client.issuer;
        let metadata = self.discovery(issuer, now).await?;
        let token = self.token_for_code(&metadata, exchange).await?;
        let mut checked = checked_claims(&token, &metadata, exchange, now);
        let is_key_unknown = matches!(
            checked,
            Err(ClaimsVerificationError::SignatureVerification(
                SignatureVerificationError::NoMatchingKey
            ))
        );
        if is_key_unknown {
            // The provider may have a new key since its list was read.
            let metadata = self.discovery_for_unknown_key(issuer, now).await?;
            checked = checked_claims(&token, &metadata, exchange, now);
        }
        let claims = checked.map_err(|error| refused(reason_of(&error)))?;
        let subject = claims.subject().as_str();
        if subject.is_empty() || subject.chars().count() > SUBJECT_MAX_CHARACTERS {
            return Err(refused("the ID token names nobody"));
        }
        let authenticated_at = claims
            .auth_time()
            .map(|authenticated_at| {
                OffsetDateTime::from_unix_timestamp(authenticated_at.timestamp())
                    .map_err(|_| refused("the ID token's time of signing in is no time"))
            })
            .transpose()?;
        let claims =
            written_claims(&token).ok_or_else(|| refused("the ID token's claims are no object"))?;
        Ok(ProviderIdentity {
            issuer: issuer.to_owned(),
            subject: subject.to_owned(),
            authenticated_at,
            claims,
        })
    }
}
