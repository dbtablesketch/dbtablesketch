//! The secret a program sends to `/v1`, and what it may do there (AP-01.2).

use std::fmt;

use crate::error::AppError;
use crate::features::auth::session_service::{
    SESSION_TOKEN_BYTES, random_token_text, session_token_hash,
};

/// What every token starts with, so a secret scanner finds one with a single pattern.
pub const API_TOKEN_PREFIX: &str = "dbts_pat_";

/// How many characters of a token stay readable, to tell tokens apart.
const LAST_CHARACTER_COUNT: usize = 4;

/// A token as its owner holds it: [`API_TOKEN_PREFIX`] and 32 random bytes from the operating system
/// as 64 lowercase hex characters.
pub struct ApiToken(String);

/// Shows that there is a token and nothing of it.
impl fmt::Debug for ApiToken {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("ApiToken").finish_non_exhaustive()
    }
}

impl ApiToken {
    /// A new random token.
    pub fn generate() -> Result<Self, AppError> {
        Ok(Self(format!("{API_TOKEN_PREFIX}{}", random_token_text()?)))
    }

    /// The token a text is, `None` when it cannot be one, so it never reaches the database.
    pub fn parse(text: &str) -> Option<Self> {
        let digits = text.strip_prefix(API_TOKEN_PREFIX)?;
        let is_token = digits.len() == SESSION_TOKEN_BYTES * 2
            && digits
                .bytes()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'));
        is_token.then(|| Self(text.to_owned()))
    }

    /// The token as the one answer that holds it writes it.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// The SHA-256 of the whole token as lowercase hex: what the `api_tokens` table stores.
    pub fn hash(&self) -> String {
        session_token_hash(&self.0)
    }

    /// The end of the token, which the table stores beside the hash.
    pub fn last_characters(&self) -> &str {
        &self.0[self.0.len() - LAST_CHARACTER_COUNT..]
    }
}

/// What a token may do. Each scope may do what the one before it may, so the order of the variants is
/// the order of the scopes.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum ApiTokenScope {
    /// Read the diagrams of its place.
    Read,
    /// Also create diagrams and send proposals.
    ReadWrite,
}

impl ApiTokenScope {
    /// The scope as the API and the database write it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Read => "read",
            Self::ReadWrite => "read_write",
        }
    }

    /// The scope this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Read, Self::ReadWrite]
            .into_iter()
            .find(|scope| scope.as_str() == text)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: AP-01.2
    #[test]
    fn ap_01_2_a_token_is_its_prefix_and_32_random_bytes() {
        let first = ApiToken::generate().expect("the system gives random bytes");
        let second = ApiToken::generate().expect("the system gives random bytes");
        assert!(first.as_str() != second.as_str(), "two tokens differ");
        let digits = first
            .as_str()
            .strip_prefix("dbts_pat_")
            .expect("the token has its prefix");
        assert_eq!(digits.len(), 64);
        assert!(
            digits
                .bytes()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
        );
        assert!(digits.ends_with(first.last_characters()));
        assert_eq!(first.last_characters().len(), 4);
        let read_back = ApiToken::parse(first.as_str()).expect("a new token is well-formed");
        assert!(read_back.hash() == first.hash(), "one token has one hash");
        assert_eq!(first.hash().len(), 64);
        assert!(first.hash() != digits, "the hash is another text");
    }

    // AC: AP-01.2
    #[test]
    fn ap_01_2_the_debug_output_shows_nothing_of_a_token() {
        let token = ApiToken::generate().expect("the system gives random bytes");
        assert_eq!(format!("{token:?}"), "ApiToken { .. }");
    }

    // AC: AP-01.2
    #[test]
    fn ap_01_2_only_the_exact_form_is_a_token() {
        let digits = "0a".repeat(32);
        assert!(ApiToken::parse(&format!("dbts_pat_{digits}")).is_some());
        let malformed_texts = [
            String::new(),
            "dbts_pat_".to_owned(),
            digits.clone(),
            format!("DBTS_PAT_{digits}"),
            format!("dbts_pat_{}", digits.to_uppercase()),
            format!("dbts_pat_{}", &digits[1..]),
            format!("dbts_pat_{digits}0"),
            format!("dbts_pat_{}", "0g".repeat(32)),
            format!("dbts_pat_{}", "é".repeat(32)),
            format!(" dbts_pat_{digits}"),
            format!("dbts_pat_{digits}\n"),
        ];
        for (index, text) in malformed_texts.iter().enumerate() {
            assert!(ApiToken::parse(text).is_none(), "text {index}");
        }
    }

    #[test]
    fn a_scope_reads_back_and_the_second_one_holds_the_first() {
        for scope in [ApiTokenScope::Read, ApiTokenScope::ReadWrite] {
            assert_eq!(ApiTokenScope::parse(scope.as_str()), Some(scope));
        }
        assert_eq!(ApiTokenScope::parse("write"), None);
        assert!(ApiTokenScope::ReadWrite > ApiTokenScope::Read);
    }
}
