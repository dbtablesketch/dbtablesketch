//! `Idempotency-Key` (AP-06.6): a program that lost the answer sends the same request again and gets what
//! the first one made. A key belongs to its token and is kept for [`KEYS_KEPT_FOR`].

use std::borrow::Cow;
use std::future::Future;
use std::sync::Arc;

use async_trait::async_trait;
use axum::extract::{FromRef, FromRequestParts};
use axum::http::HeaderMap;
use axum::http::request::Parts;
use sha2::{Digest, Sha256};
use time::{Duration, OffsetDateTime};

use crate::error::{AppError, FieldError};
use crate::features::auth::clock::{Clock, Timer};
use crate::state::AppState;

/// The header a program sends its key in.
pub const IDEMPOTENCY_KEY_HEADER: &str = "Idempotency-Key";

/// How long a key gives what it made. After that it is a new one.
pub const KEYS_KEPT_FOR: Duration = Duration::hours(24);

/// When a program is told to ask again while the first request with its key still runs.
pub const STILL_CREATING_RETRY_SECONDS: u64 = 5;

/// How long a call at `/mcp` waits for the first one like it, as long as an import waits for its place
/// (AP-10.6).
const PATIENCE_WITH_THE_FIRST: std::time::Duration = std::time::Duration::from_secs(30);

/// How often it looks whether the first one is done.
const LOOK_AGAIN_AFTER: std::time::Duration = std::time::Duration::from_millis(250);

/// The most characters of a key.
const LONGEST_KEY: usize = 255;

const IDEMPOTENCY_KEY_INVALID: FieldError = FieldError {
    field: Cow::Borrowed(IDEMPOTENCY_KEY_HEADER),
    code: "idempotency_key_invalid",
    message: "Give one key of 1 to 255 visible ASCII characters, without spaces, or leave the header out.",
};

/// The key a request came with, `None` without the header. It is read before the body, and one that
/// breaks its rule answers 422 `invalid_fields`. Not `Debug`, so the key stays out of every log line.
pub struct GivenIdempotencyKey(pub Option<String>);

impl<RouterState: Send + Sync> FromRequestParts<RouterState> for GivenIdempotencyKey {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _state: &RouterState) -> Result<Self, AppError> {
        read_key(&parts.headers)
            .map(Self)
            .map_err(|error| AppError::InvalidFields(vec![error]))
    }
}

fn read_key(headers: &HeaderMap) -> Result<Option<String>, FieldError> {
    let mut values = headers.get_all(IDEMPOTENCY_KEY_HEADER).iter();
    let Some(value) = values.next() else {
        return Ok(None);
    };
    let key = value.as_bytes();
    let is_valid = values.next().is_none()
        && (1..=LONGEST_KEY).contains(&key.len())
        && key.iter().all(u8::is_ascii_graphic);
    if !is_valid {
        return Err(IDEMPOTENCY_KEY_INVALID);
    }
    Ok(Some(key.iter().copied().map(char::from).collect()))
}

/// What a request does while the first one with its key still runs.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WhileFirstRuns {
    /// It is refused with 409 `still_creating` at once, and the program asks again (AP-06.6).
    Refuse,
    /// It waits for the first one, and is refused so only after [`PATIENCE_WITH_THE_FIRST`]: a model would
    /// not ask again (MC-04.5).
    Wait,
}

/// A request that came with a key, or that got one from [`crate::features::mcp::equal_calls`]. Not
/// `Debug`, so the key stays out of every log line.
#[derive(Clone)]
pub struct KeyedRequest {
    /// The token it came with: another token's key is another key.
    pub token_id: String,
    /// The key.
    pub key: String,
    /// What tells whether the same request is sent again, as lowercase hex: the SHA-256 of the body as it
    /// was sent, and [`hash_of_request`] where the path says a part of what is asked for.
    pub body_hash: String,
    /// What it does while the first one with the key runs.
    pub while_first_runs: WhileFirstRuns,
}

/// The SHA-256, as lowercase hex, of a request's path and the hash of its body: the same body sent to
/// another path is another request (AP-07.3).
pub fn hash_of_request(path: &str, body_hash: &str) -> String {
    Sha256::digest(format!("{path}\n{body_hash}"))
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// What the first request with a key made.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum MadeByKey {
    /// The diagram with this id.
    Diagram(String),
    /// The proposal with this id (AP-07.3).
    Proposal(String),
}

/// What came of a request with a key.
#[derive(Debug)]
pub enum MadeOnce<Made> {
    /// It was the first, and made this now.
    Now(Made),
    /// The first one made this before.
    Before(MadeByKey),
}

/// What a key is when a request comes with it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum KeyState {
    /// It was free and is this request's now, which either stores what it makes with it or frees it.
    Taken,
    /// The first request with it still runs.
    Running,
    /// The first request with it made this.
    Made(MadeByKey),
    /// The first request with it had another body.
    OtherBody,
}

/// A key as it is stored.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredKey {
    /// The hash of the first request's body.
    pub body_hash: String,
    /// What the first request made, `None` while it runs.
    pub made: Option<MadeByKey>,
    /// When the first request came.
    pub created_at: OffsetDateTime,
}

impl StoredKey {
    /// What the key is for a request with this body at this time, `None` when it is too old to count.
    pub fn state_for(self, body_hash: &str, now: OffsetDateTime) -> Option<KeyState> {
        if now - self.created_at >= KEYS_KEPT_FOR {
            return None;
        }
        Some(if self.body_hash != body_hash {
            KeyState::OtherBody
        } else if let Some(made) = self.made {
            KeyState::Made(made)
        } else {
            KeyState::Running
        })
    }
}

/// Where keys are stored. They go with their token and with what they made. A key gets that in the
/// transaction that stores it, by
/// [`crate::features::diagrams::repository::DiagramRepository::create_for_key`] or
/// [`crate::features::proposals::repository::ProposalRepository::add_proposal`].
#[async_trait]
pub trait IdempotencyKeyRepository: Send + Sync {
    /// Takes the key when it is free or too old to count, and answers what it was. Of two requests at the
    /// same moment one alone takes it. A token that is gone answers 401 `invalid_token`.
    async fn take_idempotency_key(
        &self,
        request: &KeyedRequest,
        now: OffsetDateTime,
    ) -> Result<KeyState, AppError>;

    /// Frees the key of a request that made nothing. One that made something stays.
    async fn free_idempotency_key(&self, request: &KeyedRequest) -> Result<(), AppError>;

    /// Frees every key whose request has made nothing so far, and answers how many.
    async fn free_running_idempotency_keys(&self) -> Result<u64, AppError>;

    /// Deletes the keys of this time and before, and answers how many.
    async fn delete_idempotency_keys_made_by(
        &self,
        made_by: OffsetDateTime,
    ) -> Result<u64, AppError>;
}

/// Takes and frees keys.
#[derive(Clone)]
pub struct IdempotencyService {
    keys: Arc<dyn IdempotencyKeyRepository>,
    clock: Arc<dyn Clock>,
    timer: Arc<dyn Timer>,
}

impl FromRef<AppState> for IdempotencyService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            keys: state.idempotency_keys.clone(),
            clock: state.clock.clone(),
            timer: state.timer.clone(),
        }
    }
}

impl IdempotencyService {
    /// Takes the key for this request: `None` when it is the first and has to do its work, and else what
    /// the first one made. 409 `still_creating` while that runs, for one that waits only when it runs too
    /// long, and 422 `idempotency_key_reused` when it had another body. One that waits takes the key when
    /// the first one fails, and then does the work itself.
    pub async fn take(&self, request: &KeyedRequest) -> Result<Option<MadeByKey>, AppError> {
        let mut patience = match request.while_first_runs {
            WhileFirstRuns::Refuse => std::time::Duration::ZERO,
            WhileFirstRuns::Wait => PATIENCE_WITH_THE_FIRST,
        };
        loop {
            let now = self.clock.now();
            match self.keys.take_idempotency_key(request, now).await? {
                KeyState::Taken => return Ok(None),
                KeyState::Made(made) => return Ok(Some(made)),
                KeyState::OtherBody => return Err(AppError::IdempotencyKeyReused),
                KeyState::Running if patience.is_zero() => return Err(AppError::still_creating()),
                KeyState::Running => {
                    self.timer.wait(LOOK_AGAIN_AFTER).await;
                    patience = patience.saturating_sub(LOOK_AGAIN_AFTER);
                }
            }
        }
    }

    /// Runs `make` for the first request with this key alone, which has to store the key with what it
    /// makes. The key is free again whenever `make` fails.
    pub async fn make_once<Made, Error>(
        &self,
        request: &KeyedRequest,
        make: impl Future<Output = Result<Made, Error>> + Send + 'static,
    ) -> Result<MadeOnce<Made>, Error>
    where
        Made: Send + 'static,
        Error: From<AppError> + Send + 'static,
    {
        if let Some(made) = self.take(request).await? {
            return Ok(MadeOnce::Before(made));
        }
        // In a task of its own, so that a panic frees the key too.
        let outcome = tokio::spawn(make)
            .await
            .unwrap_or_else(|error| Err(AppError::internal(error).into()));
        if outcome.is_err() {
            self.free(request).await;
        }
        outcome.map(MadeOnce::Now)
    }

    /// Frees the key of a request that made nothing. A failure is logged, without the key, which then
    /// answers `still_creating` until the server starts again or the key is too old.
    pub async fn free(&self, request: &KeyedRequest) {
        if let Err(error) = self.keys.free_idempotency_key(request).await {
            tracing::error!(%error, "the idempotency key of a request that failed could not be freed");
        }
    }

    /// Frees the keys whose requests a server that stopped left running. Only for the start, before the
    /// first request.
    pub async fn free_left_running(&self) -> Result<u64, AppError> {
        self.keys.free_running_idempotency_keys().await
    }

    /// Deletes the keys that are too old to count, and answers how many.
    pub async fn delete_old(&self) -> Result<u64, AppError> {
        self.keys
            .delete_idempotency_keys_made_by(self.clock.now() - KEYS_KEPT_FOR)
            .await
    }
}

#[cfg(test)]
mod tests {
    use axum::http::HeaderValue;

    use super::*;

    fn headers_with(values: &[&[u8]]) -> HeaderMap {
        let mut headers = HeaderMap::new();
        for value in values {
            let value = HeaderValue::from_bytes(value).expect("the value fits a header");
            headers.append(IDEMPOTENCY_KEY_HEADER, value);
        }
        headers
    }

    // AC: AP-07.3
    #[test]
    fn ap_07_3_the_same_body_to_another_path_is_another_request() {
        let hash = hash_of_request("/v1/diagrams/a/proposals", "0a");
        assert_eq!(hash, hash_of_request("/v1/diagrams/a/proposals", "0a"));
        assert_eq!(hash.len(), 64);
        for (path, body_hash) in [
            ("/v1/diagrams/b/proposals", "0a"),
            ("/v1/diagrams/a/proposals", "0b"),
        ] {
            assert_ne!(hash, hash_of_request(path, body_hash), "{path} {body_hash}");
        }
    }

    // AC: AP-06.6
    #[test]
    fn ap_06_6_a_key_has_1_to_255_visible_ascii_characters() {
        assert_eq!(read_key(&HeaderMap::new()), Ok(None));
        let longest = "k".repeat(255);
        for key in ["k", "!~", longest.as_str()] {
            let headers = headers_with(&[key.as_bytes()]);
            assert_eq!(read_key(&headers), Ok(Some(key.to_owned())));
        }
        let too_long = "k".repeat(256);
        let refused: [&[&[u8]]; 6] = [
            &[b""],
            &[too_long.as_bytes()],
            &[b"two words"],
            &[b"tab\tbetween"],
            &["cl\u{e9}".as_bytes()],
            &[b"one", b"two"],
        ];
        for values in refused {
            assert_eq!(
                read_key(&headers_with(values)),
                Err(IDEMPOTENCY_KEY_INVALID),
                "{values:?}"
            );
        }
    }
}
