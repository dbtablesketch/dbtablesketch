//! The admin's limit on the requests to `/v1` (AP-10.3, AP-10.4), off until the setting
//! `api_requests_per_minute` has a number. Each working token has its own count, and a request without
//! one counts for its client address. A window of one minute begins with a key's first request. The
//! counts are only in memory, and no key is logged.

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Arc, Mutex, PoisonError};

use axum::extract::{FromRef, Request};
use axum::http::{HeaderMap, HeaderName};
use axum::response::Response;
use time::{Duration, OffsetDateTime};

use crate::error::AppError;
use crate::features::auth::client_address::ClientAddress;
use crate::features::auth::clock::Clock;
use crate::features::auth::session_service::seconds_until;
use crate::state::AppState;

/// How long the requests of a key count together.
const WINDOW: Duration = Duration::minutes(1);

/// How many requests a minute may have.
pub const LIMIT_HEADER: HeaderName = HeaderName::from_static("x-ratelimit-limit");

/// How many of them are left.
pub const REMAINING_HEADER: HeaderName = HeaderName::from_static("x-ratelimit-remaining");

/// When the count begins anew, as Unix time in seconds.
pub const RESET_HEADER: HeaderName = HeaderName::from_static("x-ratelimit-reset");

/// The setting `api_requests_per_minute` as [`super::closed_api::refuse_while_closed`] read it, which
/// leaves it in the request so that nothing reads the settings twice.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RequestsPerMinute(pub Option<u32>);

/// Whose count a request belongs to.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub enum CountedKey {
    /// The id of a token that works.
    Token(String),
    /// Where a request without such a token came from (SV-04.12).
    ClientAddress(IpAddr),
}

/// Where a key stands, as the headers of its answer say it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RequestCount {
    limit: u32,
    remaining: u32,
    resets_at: OffsetDateTime,
}

impl RequestCount {
    /// Adds the three `X-RateLimit-` headers.
    pub fn add_headers(&self, headers: &mut HeaderMap) {
        // Rounded up, so that a request at that second is counted anew.
        let resets_at =
            self.resets_at.unix_timestamp() + i64::from(self.resets_at.nanosecond() > 0);
        headers.insert(LIMIT_HEADER, self.limit.into());
        headers.insert(REMAINING_HEADER, self.remaining.into());
        headers.insert(RESET_HEADER, resets_at.into());
    }

    /// When the key is counted anew.
    pub fn resets_at(&self) -> OffsetDateTime {
        self.resets_at
    }
}

struct Window {
    request_count: u32,
    ends_at: OffsetDateTime,
}

#[derive(Default)]
struct Windows {
    by_key: HashMap<CountedKey, Window>,
    /// When the windows that ended are dropped next, `None` before the first request.
    next_clean_up_at: Option<OffsetDateTime>,
}

/// The windows of every key, shared by every request. One number for each, since a minute may have
/// 100,000 requests.
#[derive(Default)]
pub struct RequestLimiter {
    windows: Mutex<Windows>,
}

impl RequestLimiter {
    /// Counts a request of this key, or answers where the key stands when it is at its limit, and
    /// counts nothing. The limit is the one of now, also for a window that began under another.
    pub fn count(
        &self,
        key: CountedKey,
        limit: u32,
        now: OffsetDateTime,
    ) -> Result<RequestCount, RequestCount> {
        let mut windows = self.windows.lock().unwrap_or_else(PoisonError::into_inner);
        if windows.next_clean_up_at.is_none_or(|at| at <= now) {
            windows.by_key.retain(|_, window| window.ends_at > now);
            windows.next_clean_up_at = Some(now + WINDOW);
        }
        let new_window = || Window {
            request_count: 0,
            ends_at: now + WINDOW,
        };
        let window = windows.by_key.entry(key).or_insert_with(new_window);
        if window.ends_at <= now {
            *window = new_window();
        }
        let is_at_limit = window.request_count >= limit;
        if !is_at_limit {
            window.request_count += 1;
        }
        let count = RequestCount {
            limit,
            remaining: limit.saturating_sub(window.request_count),
            resets_at: window.ends_at,
        };
        if is_at_limit { Err(count) } else { Ok(count) }
    }

    /// Where this key stands when it is at its limit, `None` when it has a request left. Counts
    /// nothing.
    pub fn at_limit(
        &self,
        key: &CountedKey,
        limit: u32,
        now: OffsetDateTime,
    ) -> Option<RequestCount> {
        let windows = self.windows.lock().unwrap_or_else(PoisonError::into_inner);
        let window = windows.by_key.get(key)?;
        (window.ends_at > now && window.request_count >= limit).then_some(RequestCount {
            limit,
            remaining: 0,
            resets_at: window.ends_at,
        })
    }
}

/// Makes the [`RequestCounter`] of each request.
#[derive(Clone)]
pub struct RequestLimitService {
    limiter: Arc<RequestLimiter>,
    clock: Arc<dyn Clock>,
    trust_proxy: bool,
}

impl FromRef<AppState> for RequestLimitService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            limiter: state.api_request_limiter.clone(),
            clock: state.clock.clone(),
            trust_proxy: state.trust_proxy,
        }
    }
}

impl RequestLimitService {
    /// What counts this request, `None` while the admin has set no limit.
    pub fn counter_of(&self, request: &Request) -> Result<Option<RequestCounter<'_>>, AppError> {
        let RequestsPerMinute(limit) = request
            .extensions()
            .get()
            .ok_or_else(|| AppError::internal("a route of /v1 does not ask whether it is open"))?;
        let Some(limit) = *limit else {
            return Ok(None);
        };
        let ClientAddress(address) =
            ClientAddress::of_request(request.extensions(), request.headers(), self.trust_proxy);
        Ok(Some(RequestCounter {
            limiter: &self.limiter,
            limit,
            address: CountedKey::ClientAddress(address),
            now: self.clock.now(),
        }))
    }
}

/// Counts one request, once it is known whose it is.
pub struct RequestCounter<'service> {
    limiter: &'service RequestLimiter,
    limit: u32,
    address: CountedKey,
    now: OffsetDateTime,
}

impl RequestCounter<'_> {
    /// 429 `rate_limited` when the client address is at its limit. Asked before a token is looked up:
    /// whoever tries out tokens then learns nothing more within the minute.
    pub fn check_address(&self) -> Result<(), AppError> {
        match self.limiter.at_limit(&self.address, self.limit, self.now) {
            Some(count) => Err(self.refusal(count)),
            None => Ok(()),
        }
    }

    /// Counts the request for its client address, since no token of it works.
    pub fn count_for_address(&self) -> Result<RequestCount, AppError> {
        self.count(self.address.clone())
    }

    /// Counts the request for its token, which works.
    pub fn count_for_token(&self, token_id: &str) -> Result<RequestCount, AppError> {
        self.count(CountedKey::Token(token_id.to_owned()))
    }

    fn count(&self, key: CountedKey) -> Result<RequestCount, AppError> {
        self.limiter
            .count(key, self.limit, self.now)
            .map_err(|count| self.refusal(count))
    }

    fn refusal(&self, count: RequestCount) -> AppError {
        AppError::RateLimited {
            count,
            retry_after_seconds: seconds_until(self.now, count.resets_at()),
        }
    }
}

/// The answer with the headers of its count, or as it is when nothing counted it.
pub fn with_count(mut answer: Response, count: Option<RequestCount>) -> Response {
    if let Some(count) = count {
        count.add_headers(answer.headers_mut());
    }
    answer
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A time with a part of a second, ten minutes after the first second of Unix time.
    const NOW: OffsetDateTime =
        OffsetDateTime::UNIX_EPOCH.saturating_add(Duration::milliseconds(600_250));

    fn token_key(token_id: &str) -> CountedKey {
        CountedKey::Token(token_id.to_owned())
    }

    fn standing(limit: u32, remaining: u32, resets_at: OffsetDateTime) -> RequestCount {
        RequestCount {
            limit,
            remaining,
            resets_at,
        }
    }

    // AC: AP-10.4
    #[test]
    fn ap_10_4_a_window_begins_with_the_first_request_and_ends_after_a_minute() {
        let limiter = RequestLimiter::default();
        let count = |now| limiter.count(token_key("a"), 2, now);
        let end = NOW + WINDOW;
        assert_eq!(count(NOW), Ok(standing(2, 1, end)));
        let last_moment = end - Duration::nanoseconds(1);
        assert_eq!(limiter.at_limit(&token_key("a"), 2, last_moment), None);
        assert_eq!(count(last_moment), Ok(standing(2, 0, end)));
        assert_eq!(count(last_moment), Err(standing(2, 0, end)));
        assert_eq!(
            limiter.at_limit(&token_key("a"), 2, last_moment),
            Some(standing(2, 0, end))
        );
        assert_eq!(limiter.at_limit(&token_key("a"), 2, end), None);
        assert_eq!(count(end), Ok(standing(2, 1, end + WINDOW)));
    }

    // AC: AP-10.4
    #[test]
    fn ap_10_4_a_changed_limit_holds_for_the_window_that_runs() {
        let limiter = RequestLimiter::default();
        let count = |limit| limiter.count(token_key("a"), limit, NOW);
        let end = NOW + WINDOW;
        for remaining in [2, 1, 0] {
            assert_eq!(count(3), Ok(standing(3, remaining, end)));
        }
        assert_eq!(count(1), Err(standing(1, 0, end)));
        assert_eq!(count(5), Ok(standing(5, 1, end)));
    }

    // AC: AP-10.4
    #[test]
    fn ap_10_4_windows_that_ended_are_dropped_when_a_minute_has_passed() {
        let limiter = RequestLimiter::default();
        let count = |token_id: &str, now| {
            let _ = limiter.count(token_key(token_id), 9, now);
            let windows = limiter.windows.lock().expect("nothing panicked");
            windows.by_key.len()
        };
        assert_eq!(count("a", NOW), 1);
        assert_eq!(count("b", NOW + Duration::seconds(30)), 2);
        assert_eq!(count("c", NOW + WINDOW), 2, "a has ended, b has not");
        assert_eq!(count("d", NOW + WINDOW * 2), 1);
    }

    // AC: AP-10.4
    #[test]
    fn ap_10_4_the_reset_is_the_first_whole_second_that_counts_anew() {
        let mut headers = HeaderMap::new();
        standing(5, 3, NOW).add_headers(&mut headers);
        assert_eq!(headers[LIMIT_HEADER], "5");
        assert_eq!(headers[REMAINING_HEADER], "3");
        assert_eq!(headers[RESET_HEADER], "601");
        let whole_second = NOW + Duration::milliseconds(750);
        standing(5, 3, whole_second).add_headers(&mut headers);
        assert_eq!(headers[RESET_HEADER], "601");
    }
}
