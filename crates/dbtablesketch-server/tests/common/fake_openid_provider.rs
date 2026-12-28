//! An OpenID Connect provider that runs inside a test (TM-08): a real HTTP server on a free local port
//! with a discovery document and its keys, which a test can change to anything wrong. It signs any
//! claims with ES256, also with a key it does not name, with the client secret, or not at all. It gives
//! the token a test chose for every code, and keeps the requests for one. Beside it a provider for the
//! tests that are not about one.

use std::collections::HashMap;
use std::net::Ipv4Addr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use async_trait::async_trait;
use axum::Router;
use axum::body::Body;
use axum::extract::State;
use axum::http::header::{AUTHORIZATION, CONTENT_TYPE, LOCATION};
use axum::http::{HeaderMap, Response, StatusCode, Uri};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use dbtablesketch_server::features::single_sign_on::identity::ProviderIdentity;
use dbtablesketch_server::features::single_sign_on::provider::{
    AuthorizationRequest, CodeExchange, OpenIdProvider, ProviderProblem,
};
use openidconnect::url::Url;
use ring::hmac;
use ring::rand::SystemRandom;
use ring::signature::{ECDSA_P256_SHA256_FIXED_SIGNING, EcdsaKeyPair, KeyPair};
use serde_json::{Value, json};
use time::OffsetDateTime;
use tokio::net::TcpListener;

/// The path of the discovery document below the issuer.
pub const DISCOVERY_PATH: &str = "/.well-known/openid-configuration";

/// The path of the keys.
pub const KEYS_PATH: &str = "/keys";

/// The path that changes a code into a token.
pub const TOKEN_PATH: &str = "/token";

/// The path a browser is sent to.
pub const AUTHORIZE_PATH: &str = "/authorize";

/// A provider whose discovery document can always be read.
pub struct ReadableOpenIdProvider;

#[async_trait]
impl OpenIdProvider for ReadableOpenIdProvider {
    async fn read_discovery(
        &self,
        _issuer: &str,
        _now: OffsetDateTime,
    ) -> Result<(), ProviderProblem> {
        Ok(())
    }

    async fn authorization_address(
        &self,
        _request: &AuthorizationRequest<'_>,
        _now: OffsetDateTime,
    ) -> Result<String, ProviderProblem> {
        Err(ProviderProblem::Unreachable)
    }

    async fn sign_out_address(
        &self,
        _issuer: &str,
        _client_id: &str,
        _now: OffsetDateTime,
    ) -> Result<Option<String>, ProviderProblem> {
        Ok(None)
    }

    async fn exchange_code(
        &self,
        _exchange: &CodeExchange<'_>,
        _now: OffsetDateTime,
    ) -> Result<ProviderIdentity, ProviderProblem> {
        Err(ProviderProblem::SignInRefused)
    }
}

/// A key pair that signs tokens.
pub struct SigningKey {
    key_id: String,
    key_pair: EcdsaKeyPair,
}

impl SigningKey {
    pub fn new(key_id: &str) -> Self {
        let random = SystemRandom::new();
        let document = EcdsaKeyPair::generate_pkcs8(&ECDSA_P256_SHA256_FIXED_SIGNING, &random)
            .expect("a new key");
        let key_pair =
            EcdsaKeyPair::from_pkcs8(&ECDSA_P256_SHA256_FIXED_SIGNING, document.as_ref(), &random)
                .expect("the key is read");
        Self {
            key_id: key_id.to_owned(),
            key_pair,
        }
    }

    /// The public half, as the provider lists it.
    fn public_json(&self) -> Value {
        // One byte that says the point is written in full, then its two halves.
        let point = &self.key_pair.public_key().as_ref()[1..];
        let (x, y) = point.split_at(32);
        json!({
            "kty": "EC",
            "crv": "P-256",
            "use": "sig",
            "alg": "ES256",
            "kid": self.key_id,
            "x": URL_SAFE_NO_PAD.encode(x),
            "y": URL_SAFE_NO_PAD.encode(y),
        })
    }

    /// A token with these claims, signed with this key.
    pub fn token(&self, claims: &Value) -> String {
        let header = json!({ "alg": "ES256", "typ": "JWT", "kid": self.key_id });
        let signed_part = format!("{}.{}", encoded(&header), encoded(claims));
        let signature = self
            .key_pair
            .sign(&SystemRandom::new(), signed_part.as_bytes())
            .expect("the key signs");
        format!("{signed_part}.{}", URL_SAFE_NO_PAD.encode(signature))
    }
}

/// A token with these claims, the algorithm `none` and no signature.
pub fn unsigned_token(claims: &Value) -> String {
    let header = json!({ "alg": "none", "typ": "JWT" });
    format!("{}.{}.", encoded(&header), encoded(claims))
}

/// A token with these claims that the client secret signs, with `HS256`.
pub fn token_signed_with_secret(claims: &Value, client_secret: &str) -> String {
    let header = json!({ "alg": "HS256", "typ": "JWT" });
    let signed_part = format!("{}.{}", encoded(&header), encoded(claims));
    let key = hmac::Key::new(hmac::HMAC_SHA256, client_secret.as_bytes());
    let signature = hmac::sign(&key, signed_part.as_bytes());
    format!("{signed_part}.{}", URL_SAFE_NO_PAD.encode(signature))
}

fn encoded(value: &Value) -> String {
    URL_SAFE_NO_PAD.encode(value.to_string())
}

/// What the provider does at a path instead of answering its JSON.
#[derive(Clone, Debug)]
pub enum OtherProviderAnswer {
    Status(StatusCode),
    /// A redirect to this address.
    Redirect(String),
    /// These bytes as JSON.
    Text(String),
    /// Nothing, with the connection left open.
    Nothing,
}

#[derive(Default)]
struct ProviderState {
    documents: HashMap<String, Value>,
    other_answers: HashMap<String, OtherProviderAnswer>,
    requested_paths: Vec<String>,
    token_requests: Vec<TokenRequest>,
}

/// A request for a token, as the server sent it.
#[derive(Clone)]
pub struct TokenRequest {
    /// The `Authorization` header, empty without one.
    pub authorization: String,
    /// The form in its body.
    pub form: HashMap<String, String>,
}

type SharedState = Arc<Mutex<ProviderState>>;

/// A running fake provider. It runs until the test ends.
pub struct FakeOpenIdProvider {
    pub issuer: String,
    pub signing_key: SigningKey,
    state: SharedState,
}

impl FakeOpenIdProvider {
    pub async fn start() -> Self {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
            .await
            .expect("a free port");
        let address = listener.local_addr().expect("its address");
        let issuer = format!("http://{address}");
        let state = SharedState::default();
        let router = Router::new().fallback(answer).with_state(state.clone());
        tokio::spawn(async move { axum::serve(listener, router).await });
        let provider = Self {
            signing_key: SigningKey::new("first-key"),
            state,
            issuer,
        };
        provider.set_document(
            DISCOVERY_PATH,
            json!({
                "issuer": provider.issuer,
                "authorization_endpoint": provider.address(AUTHORIZE_PATH),
                "token_endpoint": provider.address(TOKEN_PATH),
                "jwks_uri": provider.address(KEYS_PATH),
                "end_session_endpoint": provider.address("/sign-out"),
                "response_types_supported": ["code"],
                "subject_types_supported": ["public"],
                "id_token_signing_alg_values_supported": ["ES256"],
            }),
        );
        provider.list_keys(&[&provider.signing_key]);
        provider
    }

    pub fn address(&self, path: &str) -> String {
        format!("{}{path}", self.issuer)
    }

    /// Gives the discovery document another value, or leaves the field out for null.
    pub fn change_discovery(&self, field: &str, value: Value) {
        let mut state = self.locked_state();
        let document = state
            .documents
            .get_mut(DISCOVERY_PATH)
            .and_then(Value::as_object_mut)
            .expect("the document is an object");
        if value.is_null() {
            document.remove(field);
        } else {
            document.insert(field.to_owned(), value);
        }
    }

    /// Lists these keys and no other.
    pub fn list_keys(&self, keys: &[&SigningKey]) {
        let public_keys: Vec<Value> = keys.iter().map(|key| key.public_json()).collect();
        self.set_document(KEYS_PATH, json!({ "keys": public_keys }));
    }

    /// Answers the path in another way, or as usual again for `None`.
    pub fn answer_otherwise(&self, path: &str, other_answer: Option<OtherProviderAnswer>) {
        let mut state = self.locked_state();
        match other_answer {
            Some(other_answer) => state.other_answers.insert(path.to_owned(), other_answer),
            None => state.other_answers.remove(path),
        };
    }

    /// Gives this ID token for every code from now on.
    pub fn give_token(&self, id_token: &str) {
        self.set_document(
            TOKEN_PATH,
            json!({
                "access_token": "access-of-the-fake-provider",
                "token_type": "Bearer",
                "id_token": id_token,
            }),
        );
    }

    /// Every request for a token so far, in their order.
    pub fn token_requests(&self) -> Vec<TokenRequest> {
        self.locked_state().token_requests.clone()
    }

    /// The path of every request so far, in their order.
    pub fn requested_paths(&self) -> Vec<String> {
        self.locked_state().requested_paths.clone()
    }

    fn set_document(&self, path: &str, document: Value) {
        self.locked_state()
            .documents
            .insert(path.to_owned(), document);
    }

    fn locked_state(&self) -> std::sync::MutexGuard<'_, ProviderState> {
        self.state.lock().expect("the state lock is not poisoned")
    }
}

/// The query of an address, or of a form after a `?`, by its names.
pub fn query_of(address: &str) -> HashMap<String, String> {
    Url::parse("http://localhost")
        .and_then(|base| base.join(address))
        .expect("an address")
        .query_pairs()
        .into_owned()
        .collect()
}

async fn answer(
    State(state): State<SharedState>,
    uri: Uri,
    headers: HeaderMap,
    body: String,
) -> Response<Body> {
    let path = uri.path().to_owned();
    let (document, other_answer) = {
        let mut state = state.lock().expect("the state lock is not poisoned");
        state.requested_paths.push(path.clone());
        if path == TOKEN_PATH {
            let authorization = headers
                .get(AUTHORIZATION)
                .and_then(|value| value.to_str().ok())
                .unwrap_or_default();
            state.token_requests.push(TokenRequest {
                authorization: authorization.to_owned(),
                form: query_of(&format!("?{body}")),
            });
        }
        (
            state.documents.get(&path).cloned(),
            state.other_answers.get(&path).cloned(),
        )
    };
    let response = Response::builder();
    let response = match (other_answer, document) {
        (Some(OtherProviderAnswer::Nothing), _) => {
            tokio::time::sleep(Duration::from_secs(600)).await;
            response.status(StatusCode::OK).body(Body::empty())
        }
        (Some(OtherProviderAnswer::Status(status)), _) => {
            response.status(status).body(Body::empty())
        }
        (Some(OtherProviderAnswer::Redirect(address)), _) => response
            .status(StatusCode::FOUND)
            .header(LOCATION, address)
            .body(Body::empty()),
        (Some(OtherProviderAnswer::Text(text)), _) => response
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(text)),
        (None, Some(document)) => response
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(document.to_string())),
        (None, None) => response.status(StatusCode::NOT_FOUND).body(Body::empty()),
    };
    response.expect("a valid answer")
}
