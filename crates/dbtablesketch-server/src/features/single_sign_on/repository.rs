//! The port single sign-on reads and writes: the sign-ins under way and who is connected.

use std::net::IpAddr;

use async_trait::async_trait;
use time::OffsetDateTime;

use super::identity::ProviderIdentity;
use super::joining::{JoinedMember, JoiningMember};
use super::sign_in_attempt::SignInAtProvider;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;

/// An identity somebody came back from the provider with, and the session they went there from.
#[derive(Clone, Copy)]
pub struct IdentityOfSession<'a> {
    /// The identity.
    pub identity: &'a ProviderIdentity,
    /// Whose session it is.
    pub user_id: &'a str,
    /// The SHA-256 of the session's token.
    pub session_token_hash: &'a str,
}

/// What [`SingleSignOnRepository::connect_identity`] did.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ConnectOutcome {
    /// The identity is the account's.
    Connected,
    /// The account has an identity of this issuer already, this one or another.
    AlreadyConnected,
    /// Another account has the identity.
    IdentityInUse,
    /// The session does not work any more.
    SessionEnded,
}

/// What [`SingleSignOnRepository::disconnect_identity`] did.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DisconnectOutcome {
    /// The account has no identity of the issuer any more.
    Disconnected,
    /// It had none.
    NotConnected,
    /// The account has no password, so the identity stays.
    LastSignInMethod,
}

/// Where the attempts to sign in at the provider and the connected identities are stored.
#[async_trait]
pub trait SingleSignOnRepository: Send + Sync {
    /// Stores a new attempt. Those that expired by `now` go, and the oldest beyond
    /// [`MAX_ATTEMPTS_OF_ADDRESS`](super::sign_in_attempt::MAX_ATTEMPTS_OF_ADDRESS) and
    /// [`MAX_ATTEMPTS`](super::sign_in_attempt::MAX_ATTEMPTS) make room for it.
    async fn store_attempt(
        &self,
        attempt: SignInAtProvider,
        now: OffsetDateTime,
    ) -> Result<(), AppError>;

    /// Takes the attempt with this hash of its state out, expired or not. One statement finds and
    /// deletes it, so of two requests at the same moment only one gets it (TM-08.3).
    async fn take_attempt(&self, state_hash: &str) -> Result<Option<SignInAtProvider>, AppError>;

    /// The person connected to this identity, by issuer and subject only (TM-08.4).
    async fn find_user_by_identity(
        &self,
        issuer: &str,
        subject: &str,
    ) -> Result<Option<User>, AppError>;

    /// Makes the account with its identity, uses its invitation up, and writes the events, all in one
    /// transaction (TM-08.5). An invitation to a team or a diagram lets the person in there, as
    /// accepting it does. `None`, and nothing stored, when somebody has the email, compared without
    /// case, when the identity is connected by now, or when the invitation does not work any more: of
    /// two first sign-ins at once, one makes the account. The client's address is for the event.
    async fn create_joining_member(
        &self,
        joining: JoiningMember<'_>,
        client_address: IpAddr,
    ) -> Result<Option<JoinedMember>, AppError>;

    /// Whether the person has an identity of this issuer.
    async fn has_identity(&self, user_id: &str, issuer: &str) -> Result<bool, AppError>;

    /// Connects the identity to the session's person, with the event, in one transaction, which looks
    /// again whether the session works at the time of the source (TM-08.6). A suspended account is
    /// refused (`account_suspended`). Anything but [`ConnectOutcome::Connected`] stores nothing.
    async fn connect_identity(
        &self,
        connecting: IdentityOfSession<'_>,
        audit_source: AuditSource<'_>,
    ) -> Result<ConnectOutcome, AppError>;

    /// Ends the person's connection to this issuer, their memberships from the provider as a sign-in
    /// without any value would (TM-10.3), and every session of theirs that started at a
    /// provider, but the one with the kept token hash, with the event, in one transaction. That is also
    /// where it is judged whether they have a password, so two requests at once cannot take the last way
    /// to sign in away (TM-08.6).
    async fn disconnect_identity(
        &self,
        user_id: &str,
        issuer: &str,
        kept_session_token_hash: &str,
        audit_source: AuditSource<'_>,
    ) -> Result<DisconnectOutcome, AppError>;

    /// The names of the teams the person is in because of the provider, which disconnecting ends, in no
    /// order.
    async fn list_provider_team_names(&self, user_id: &str) -> Result<Vec<String>, AppError>;

    /// How many people who are not suspended have no identity of this issuer.
    async fn count_people_not_connected(&self, issuer: &str) -> Result<i64, AppError>;

    /// Stores in the session that its person signed in at the provider again at `signed_in_at`
    /// (TM-08.9). `false`, and nothing stored, when the identity is not the one this person is connected
    /// to or the session does not work at `now`. A suspended account is refused (`account_suspended`).
    async fn record_sign_in_again(
        &self,
        signing_in: IdentityOfSession<'_>,
        signed_in_at: OffsetDateTime,
        now: OffsetDateTime,
    ) -> Result<bool, AppError>;
}
