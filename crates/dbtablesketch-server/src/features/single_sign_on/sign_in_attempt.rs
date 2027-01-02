//! A sign-in at the provider that is under way (TM-08.3): what the server remembers between sending the
//! browser there and its way back.

use openidconnect::url::{Position, Url};
use time::{Duration, OffsetDateTime};

use crate::error::AppError;
use crate::features::auth::session_service::{random_token_text, session_token_hash};
use crate::routes::START_PAGE_PATH;

/// How long somebody may take at the provider (TM-08.3).
pub const ATTEMPT_LIFETIME: Duration = Duration::minutes(10);

/// The most attempts kept for one client address. One more takes the place of its oldest, so nobody
/// pushes out the attempts of others; an office behind one address is far below it.
pub const MAX_ATTEMPTS_OF_ADDRESS: i64 = 200;

/// The most attempts kept in all, for requests that come from many addresses.
pub const MAX_ATTEMPTS: i64 = 10_000;

const NEXT_MAX_BYTES: usize = 2000;

/// An address that stands for this server while `next` is read. Nothing is ever sent there.
const OWN_ORIGIN: &str = "https://this-server.invalid";

/// The random texts of one attempt, 32 bytes each as lowercase hex, which is also a valid PKCE verifier.
/// Not `Debug`: none may reach the log.
pub struct AttemptSecrets {
    /// Goes to the provider and comes back with the browser.
    pub state: String,
    /// In the cookie of the browser that started.
    pub browser_token: String,
    /// Comes back inside the ID token.
    pub nonce: String,
    /// Proves to the provider that the one who gets the token is the one who started.
    pub pkce_verifier: String,
}

impl AttemptSecrets {
    /// New ones from the operating system.
    pub fn generate() -> Result<Self, AppError> {
        Ok(Self {
            state: random_token_text()?,
            browser_token: random_token_text()?,
            nonce: random_token_text()?,
            pkce_verifier: random_token_text()?,
        })
    }
}

/// What the identity the browser comes back with is for. Not `Debug`: it holds a session's hash.
#[derive(Clone, PartialEq, Eq)]
pub enum AttemptPurpose {
    /// Starting a session.
    SignIn,
    /// Connecting it to the account of a session (TM-08.6).
    Connect {
        /// The SHA-256 of the session's token.
        session_token_hash: String,
    },
    /// Showing that whoever has a session is still its person (TM-08.9).
    SignInAgain {
        /// The SHA-256 of the session's token.
        session_token_hash: String,
    },
}

impl AttemptPurpose {
    /// The purpose as the database writes it.
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::SignIn => "sign_in",
            Self::Connect { .. } => "connect",
            Self::SignInAgain { .. } => "sign_in_again",
        }
    }

    /// The session it started from, `None` for signing in.
    pub fn session_token_hash(&self) -> Option<&str> {
        match self {
            Self::SignIn => None,
            Self::Connect { session_token_hash } | Self::SignInAgain { session_token_hash } => {
                Some(session_token_hash)
            }
        }
    }

    /// The purpose of a stored attempt, `None` for a text or a session that does not fit one.
    pub fn parse(name: &str, session_token_hash: Option<String>) -> Option<Self> {
        match (name, session_token_hash) {
            ("sign_in", None) => Some(Self::SignIn),
            ("connect", Some(session_token_hash)) => Some(Self::Connect { session_token_hash }),
            ("sign_in_again", Some(session_token_hash)) => {
                Some(Self::SignInAgain { session_token_hash })
            }
            _ => None,
        }
    }
}

/// An attempt as the database keeps it, with only the hashes of what the browser brings back. Not
/// `Debug`: it holds the nonce and the verifier.
pub struct SignInAtProvider {
    /// The SHA-256 of the state.
    pub state_hash: String,
    /// The SHA-256 of the cookie's token.
    pub browser_token_hash: String,
    /// The provider the browser was sent to.
    pub issuer: String,
    /// The nonce the ID token must have.
    pub nonce: String,
    /// The PKCE verifier.
    pub pkce_verifier: String,
    /// The page to open afterwards, a path on this server.
    pub next: String,
    /// What it is for.
    pub purpose: AttemptPurpose,
    /// The SHA-256 of the token of the invitation it started from, `None` without one.
    pub invitation_token_hash: Option<String>,
    /// Where the request came from, for [`MAX_ATTEMPTS_OF_ADDRESS`].
    pub client_address: String,
    /// When it is too late to come back.
    pub expires_at: OffsetDateTime,
}

impl SignInAtProvider {
    /// Whether the browser with this cookie started the attempt.
    pub fn is_of_browser(&self, browser_token: &str) -> bool {
        session_token_hash(browser_token) == self.browser_token_hash
    }
}

/// The page with the code of a refusal in its query, for a page of this server.
pub fn page_with_error(page: &str, code: &str) -> String {
    let (page, fragment) = match page.split_once('#') {
        Some((page, fragment)) => (page, format!("#{fragment}")),
        None => (page, String::new()),
    };
    let separator = if page.contains('?') { '&' } else { '?' };
    format!("{page}{separator}error={code}{fragment}")
}

/// The page to open after signing in, by SV-04.1's rule for `next`: a path on this server, else the
/// start page. A browser drops tabs and dots from an address, so the path is read as one would read it,
/// and what is left is looked at once more.
pub fn page_after_sign_in(next: Option<&str>) -> String {
    next.and_then(path_on_this_server)
        .unwrap_or_else(|| START_PAGE_PATH.to_owned())
}

fn path_on_this_server(next: &str) -> Option<String> {
    if next.len() > NEXT_MAX_BYTES || !next.starts_with('/') {
        return None;
    }
    let own_address = Url::parse(OWN_ORIGIN).ok()?;
    let address = own_address.join(next).ok()?;
    if address.origin() != own_address.origin() {
        return None;
    }
    let path = &address[Position::BeforePath..];
    // `/.//example.com` becomes `//example.com`, which names another host.
    (!path.starts_with("//")).then(|| path.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: TM-08.2
    #[test]
    fn tm_08_2_next_is_followed_only_to_a_path_on_this_server() {
        for (next, page) in [
            ("/d/some-id", "/d/some-id"),
            ("/?team=shop&view=all#top", "/?team=shop&view=all#top"),
            ("/a/../d/some-id", "/d/some-id"),
            ("/d/b\u{fc}cher", "/d/b%C3%BCcher"),
            ("", "/"),
            ("d/some-id", "/"),
            ("https://example.com", "/"),
            ("//example.com", "/"),
            ("/\\example.com", "/"),
            ("\\\\example.com", "/"),
            ("/\t/example.com", "/"),
            ("/\n/example.com", "/"),
            ("/.//example.com", "/"),
            ("/a/..//example.com", "/"),
            ("/%2e//example.com", "/"),
            ("javascript:alert(1)", "/"),
        ] {
            assert_eq!(page_after_sign_in(Some(next)), page, "{next:?}");
        }
        assert_eq!(page_after_sign_in(None), "/");
        let too_long = format!("/{}", "a".repeat(NEXT_MAX_BYTES));
        assert_eq!(page_after_sign_in(Some(&too_long)), "/");
    }

    // AC: TM-08.6
    #[test]
    fn tm_08_6_the_code_of_a_refusal_goes_into_the_query_of_the_page() {
        for (page, page_with_code) in [
            ("/settings/account", "/settings/account?error=no_account"),
            (
                "/d/some-id?view=all",
                "/d/some-id?view=all&error=no_account",
            ),
            ("/d/some-id#top", "/d/some-id?error=no_account#top"),
            ("/?view=all#a?b", "/?view=all&error=no_account#a?b"),
        ] {
            assert_eq!(page_with_error(page, "no_account"), page_with_code);
        }
    }

    // AC: TM-08.6, TM-08.9
    #[test]
    fn tm_08_6_a_stored_purpose_is_read_only_with_the_session_it_needs() {
        let session = || Some("hash".to_owned());
        for (name, session_token_hash, is_read) in [
            ("sign_in", None, true),
            ("connect", session(), true),
            ("sign_in_again", session(), true),
            ("sign_in", session(), false),
            ("connect", None, false),
            ("sign_in_again", None, false),
            ("other", None, false),
        ] {
            let purpose = AttemptPurpose::parse(name, session_token_hash);
            assert_eq!(purpose.is_some(), is_read, "{name}");
            if let Some(purpose) = purpose {
                assert_eq!(purpose.as_str(), name);
            }
        }
    }

    // AC: TM-08.3
    #[test]
    fn tm_08_3_the_secrets_of_an_attempt_are_four_different_ones() {
        let secrets = AttemptSecrets::generate().expect("the system gives random bytes");
        let mut texts = vec![
            secrets.state,
            secrets.browser_token,
            secrets.nonce,
            secrets.pkce_verifier,
        ];
        assert!(texts.iter().all(|text| text.len() == 64));
        texts.sort();
        texts.dedup();
        assert_eq!(texts.len(), 4);
    }
}
