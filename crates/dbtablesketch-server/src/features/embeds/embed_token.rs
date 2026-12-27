//! The secret a private embed reads its diagram with (SH-05.4).

use axum::http::HeaderMap;
use axum::http::header::AUTHORIZATION;

use crate::error::AppError;
use crate::features::auth::session_service::{
    SESSION_TOKEN_BYTES, random_token_text, session_token_hash,
};

/// The scheme of the `Authorization` header a token comes in, matched without case (RFC 9110).
const BEARER_SCHEME: &str = "bearer";

/// An embed's token: 32 random bytes from the operating system as 64 lowercase hex characters, as a
/// session's. Whoever has it can read the diagram, so it is not `Debug`.
pub struct EmbedToken(String);

impl EmbedToken {
    /// A new random token.
    pub fn generate() -> Result<Self, AppError> {
        Ok(Self(random_token_text()?))
    }

    /// The token a text is, `None` when it cannot be one, so it never reaches the database.
    pub fn parse(text: &str) -> Option<Self> {
        let is_token = text.len() == SESSION_TOKEN_BYTES * 2
            && text
                .bytes()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'));
        is_token.then(|| Self(text.to_owned()))
    }

    /// The token in the request's `Authorization: Bearer <token>`, `None` without one.
    pub fn from_headers(headers: &HeaderMap) -> Option<Self> {
        let credentials = headers.get(AUTHORIZATION)?.to_str().ok()?;
        let (scheme, token) = credentials.split_once(' ')?;
        if !scheme.eq_ignore_ascii_case(BEARER_SCHEME) {
            return None;
        }
        Self::parse(token.trim())
    }

    /// The token as the frame sends it.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// The SHA-256 of the token as lowercase hex: all that the `embed_tokens` table stores.
    pub fn hash(&self) -> String {
        session_token_hash(&self.0)
    }
}

#[cfg(test)]
mod tests {
    use axum::http::HeaderValue;

    use super::*;

    fn token_in_header(credentials: &str) -> Option<EmbedToken> {
        let mut headers = HeaderMap::new();
        let value = HeaderValue::from_str(credentials).expect("the header is valid");
        headers.insert(AUTHORIZATION, value);
        EmbedToken::from_headers(&headers)
    }

    // AC: SH-05.4
    #[test]
    fn sh_05_4_a_token_has_32_random_bytes_and_a_hash_that_does_not_show_it() {
        let first = EmbedToken::generate().expect("the system gives random bytes");
        let second = EmbedToken::generate().expect("the system gives random bytes");
        assert!(first.as_str() != second.as_str(), "two tokens differ");
        assert_eq!(first.as_str().len(), 64);
        assert!(first.hash() != first.as_str(), "the hash is another text");
        let read_back = EmbedToken::parse(first.as_str()).expect("a new token is well-formed");
        assert!(read_back.hash() == first.hash(), "one token has one hash");
    }

    // AC: SH-05.5
    #[test]
    fn sh_05_5_only_a_well_formed_bearer_token_is_read_from_the_header() {
        let text = "0a".repeat(32);
        for scheme in ["Bearer", "bearer", "BEARER"] {
            let token = token_in_header(&format!("{scheme} {text}"));
            assert!(token.is_some_and(|token| token.as_str() == text));
        }
        let malformed_headers = [
            String::new(),
            "Bearer".to_owned(),
            "Bearer ".to_owned(),
            text.clone(),
            format!("Basic {text}"),
            format!("Bearer {}", &text[1..]),
            format!("Bearer {text}0"),
            format!("Bearer {}", text.to_uppercase()),
            format!("Bearer {}", "0g".repeat(32)),
        ];
        for (index, credentials) in malformed_headers.iter().enumerate() {
            assert!(token_in_header(credentials).is_none(), "header {index}");
        }
        assert!(EmbedToken::from_headers(&HeaderMap::new()).is_none());
    }
}
