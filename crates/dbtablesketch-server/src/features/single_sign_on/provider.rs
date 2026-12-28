//! The port the provider is asked through (decision D2 of the single-sign-on plan). The adapter that
//! speaks OpenID Connect lives in `infrastructure/openid_provider.rs`.

use async_trait::async_trait;
use time::OffsetDateTime;

/// Why the provider cannot be used. No kind holds anything the provider said.
#[derive(Clone, Copy, Debug, PartialEq, Eq, thiserror::Error)]
pub enum ProviderProblem {
    /// There was no answer in time, or one that is no discovery document this server can use.
    #[error("the provider's discovery document cannot be read")]
    Unreachable,
    /// The discovery document names another issuer than the one it was asked for.
    #[error("the provider's discovery document names another issuer")]
    IssuerMismatch,
}

/// The organization's OpenID Connect provider.
#[async_trait]
pub trait OpenIdProvider: Send + Sync {
    /// Reads the issuer's discovery document and its keys now, whatever was read before, and keeps
    /// them for the sign-ins that follow.
    async fn read_discovery(
        &self,
        issuer: &str,
        now: OffsetDateTime,
    ) -> Result<(), ProviderProblem>;
}
