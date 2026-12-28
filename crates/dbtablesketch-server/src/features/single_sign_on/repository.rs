//! The port single sign-on reads and writes: the sign-ins under way and who is connected.

use std::net::IpAddr;

use async_trait::async_trait;
use time::OffsetDateTime;

use super::joining::{JoinedMember, JoiningMember};
use super::sign_in_attempt::SignInAtProvider;
use crate::error::AppError;
use crate::features::accounts::repository::User;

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
}
