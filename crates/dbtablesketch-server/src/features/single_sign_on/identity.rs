//! Who somebody is at the provider (TM-08.4), and what it says about them.

use serde_json::{Map, Value};
use time::OffsetDateTime;

/// An identity the provider vouched for in a token that passed every check. The issuer and the subject
/// together name the person, never an email. Not `Debug`: neither may reach the log.
pub struct ProviderIdentity {
    /// The provider's issuer.
    pub issuer: String,
    /// The provider's name for the person, which it never gives to another one.
    pub subject: String,
    /// When the person signed in there (`auth_time`), `None` when the provider does not say.
    pub authenticated_at: Option<OffsetDateTime>,
    /// Everything the token says.
    pub claims: ProviderClaims,
}

/// The claims of a checked token by their names. Not `Debug`: none may reach the log.
pub struct ProviderClaims(Map<String, Value>);

impl ProviderClaims {
    /// The claims of a token's payload.
    pub fn new(claims: Map<String, Value>) -> Self {
        Self(claims)
    }

    /// The claim as the provider wrote it, `None` when the token does not have it.
    pub fn value(&self, name: &str) -> Option<&Value> {
        self.0.get(name)
    }

    /// The claim when it is a text.
    pub fn text(&self, name: &str) -> Option<&str> {
        self.0.get(name)?.as_str()
    }

    /// Whether the claim is the JSON value `true`. The text `"true"`, which some providers write, does
    /// not count: what is unclear is not confirmed.
    pub fn is_true(&self, name: &str) -> bool {
        self.0.get(name) == Some(&Value::Bool(true))
    }

    /// Whether the claim is this text or a list with this text in it, letter for letter.
    pub fn has_value(&self, name: &str, value: &str) -> bool {
        match self.0.get(name) {
            Some(Value::String(text)) => text == value,
            Some(Value::Array(entries)) => entries.iter().any(|entry| entry == value),
            _ => false,
        }
    }
}
