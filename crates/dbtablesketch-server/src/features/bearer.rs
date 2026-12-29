//! The credentials of a request that comes with a token in place of a session.

use std::borrow::Cow;

use axum::http::HeaderMap;
use axum::http::header::AUTHORIZATION;

/// The scheme of the `Authorization` header a token comes in, matched without case (RFC 9110).
const BEARER_SCHEME: &str = "bearer";

/// What stands after `Bearer` in the request's `Authorization` header, whether or not it can be a
/// token; `None` without the header, with another scheme and when nothing stands there. A byte that is
/// no UTF-8 becomes a character no token has.
pub(crate) fn bearer_text(headers: &HeaderMap) -> Option<Cow<'_, str>> {
    let credentials = headers.get(AUTHORIZATION)?.as_bytes();
    let scheme_end = credentials.iter().position(|byte| *byte == b' ')?;
    let (scheme, text) = credentials.split_at(scheme_end);
    let text = text.trim_ascii();
    let has_text = scheme.eq_ignore_ascii_case(BEARER_SCHEME.as_bytes()) && !text.is_empty();
    has_text.then(|| String::from_utf8_lossy(text))
}

#[cfg(test)]
mod tests {
    use axum::http::HeaderValue;

    use super::*;

    fn text_in_header(credentials: &[u8]) -> Option<String> {
        let mut headers = HeaderMap::new();
        let value = HeaderValue::from_bytes(credentials).expect("the header is valid");
        headers.insert(AUTHORIZATION, value);
        bearer_text(&headers).map(Cow::into_owned)
    }

    // AC: AP-01.3
    #[test]
    fn ap_01_3_a_malformed_token_is_told_from_none() {
        assert_eq!(bearer_text(&HeaderMap::new()), None);
        for without_token in [
            "",
            "Bearer",
            "Bearer ",
            "Bearer   ",
            "Basic YWRhOg==",
            "abc",
        ] {
            assert_eq!(
                text_in_header(without_token.as_bytes()),
                None,
                "{without_token:?}"
            );
        }
        for (credentials, text) in [
            (&b"Bearer abc"[..], "abc"),
            (b"bearer  abc ", "abc"),
            (b"BEARER a b", "a b"),
            (b"Bearer \xff", "\u{fffd}"),
        ] {
            assert_eq!(text_in_header(credentials).as_deref(), Some(text));
        }
    }
}
