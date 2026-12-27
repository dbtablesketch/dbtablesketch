//! The secret in an invitation's link (decision D24).

use crate::error::AppError;
use crate::features::auth::session_service::{random_token_text, session_token_hash};

/// An invitation's token: 32 random bytes from the operating system as 64 lowercase hex
/// characters, as a session's. Whoever has it can use the invitation, so it is not `Debug`.
pub struct InvitationToken(String);

impl InvitationToken {
    /// A new random token.
    pub fn generate() -> Result<Self, AppError> {
        Ok(Self(random_token_text()?))
    }

    /// The token a request names, whatever text it is: one that no invitation has is found nowhere.
    pub fn from_request(text: String) -> Self {
        Self(text)
    }

    /// The token as the link holds it.
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// The link below the app's address. The token stands after `#`, which a browser sends to no
    /// server.
    pub fn link(&self, app_url: &str) -> String {
        format!("{}/invite#{}", app_url.trim_end_matches('/'), self.0)
    }

    /// The SHA-256 of the token as lowercase hex: all that the `invitations` table stores.
    pub fn hash(&self) -> String {
        session_token_hash(&self.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: TM-01.2
    #[test]
    fn tm_01_2_a_token_has_32_random_bytes_and_a_hash_that_does_not_show_it() {
        let first = InvitationToken::generate().expect("the system gives random bytes");
        let second = InvitationToken::generate().expect("the system gives random bytes");
        assert!(first.as_str() != second.as_str(), "two tokens differ");
        assert_eq!(first.as_str().len(), 64);
        assert!(first.as_str().bytes().all(|byte| byte.is_ascii_hexdigit()));
        assert!(first.hash() != first.as_str(), "the hash is another text");
        let read_back = InvitationToken::from_request(first.as_str().to_owned());
        assert!(read_back.hash() == first.hash(), "one token has one hash");
    }
}
