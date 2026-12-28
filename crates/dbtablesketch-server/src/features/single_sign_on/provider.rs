//! The port the provider is asked through (decision D2 of the single-sign-on plan). The adapter that
//! speaks OpenID Connect lives in `infrastructure/openid_provider.rs`.

use async_trait::async_trait;
use time::OffsetDateTime;

use super::identity::ProviderIdentity;
use crate::config::SecretSetting;

/// Why the provider cannot be used. No kind holds anything the provider said.
#[derive(Clone, Copy, Debug, PartialEq, Eq, thiserror::Error)]
pub enum ProviderProblem {
    /// There was no answer in time, or one that is no discovery document this server can use.
    #[error("the provider's discovery document cannot be read")]
    Unreachable,
    /// The discovery document names another issuer than the one it was asked for.
    #[error("the provider's discovery document names another issuer")]
    IssuerMismatch,
    /// The provider gave no token for the code, or one that fails a check (TM-08.3).
    #[error("the provider's answer to a sign-in is refused")]
    SignInRefused,
}

/// This server as the provider knows it, for one sign-in.
pub struct ClientAtProvider<'a> {
    /// The provider's issuer.
    pub issuer: &'a str,
    /// The client id.
    pub client_id: &'a str,
    /// Where the provider sends the browser back to.
    pub redirect_address: &'a str,
}

/// What a browser is sent to the provider with. Not `Debug`: it holds secrets of the attempt.
pub struct AuthorizationRequest<'a> {
    /// This server there.
    pub client: ClientAtProvider<'a>,
    /// Comes back with the browser.
    pub state: &'a str,
    /// Comes back inside the ID token.
    pub nonce: &'a str,
    /// Only its SHA-256 goes along (PKCE `S256`).
    pub pkce_verifier: &'a str,
    /// Whether the provider has to ask the person to sign in, also when they are signed in there.
    pub asks_to_sign_in_again: bool,
}

/// What a code is changed into an identity with. Not `Debug`: it holds secrets.
pub struct CodeExchange<'a> {
    /// This server there, with the same redirect address as the request had.
    pub client: ClientAtProvider<'a>,
    /// The client secret.
    pub client_secret: &'a SecretSetting,
    /// The code the browser brought back.
    pub code: &'a str,
    /// The nonce the ID token must have.
    pub nonce: &'a str,
    /// The verifier behind the request's challenge.
    pub pkce_verifier: &'a str,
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

    /// The address at the provider where the person signs in, for the authorization code flow.
    async fn authorization_address(
        &self,
        request: &AuthorizationRequest<'_>,
        now: OffsetDateTime,
    ) -> Result<String, ProviderProblem>;

    /// The address at the provider that ends the session there, `None` when it has none (TM-08.9).
    async fn sign_out_address(
        &self,
        issuer: &str,
        client_id: &str,
        now: OffsetDateTime,
    ) -> Result<Option<String>, ProviderProblem>;

    /// Changes the code into the ID token and checks it: signature, algorithm, issuer, audience,
    /// authorized party, nonce and expiry (TM-08.3).
    async fn exchange_code(
        &self,
        exchange: &CodeExchange<'_>,
        now: OffsetDateTime,
    ) -> Result<ProviderIdentity, ProviderProblem>;
}
