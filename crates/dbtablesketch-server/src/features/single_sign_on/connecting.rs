//! What somebody who is signed in does at the provider: connecting their account to an identity there
//! (TM-08.6), and showing that it is still them where others enter their password (TM-08.9). Neither
//! starts a session: the one it was started from goes on, and only with that one the way back counts.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::{Duration, OffsetDateTime};

use super::identity::ProviderIdentity;
use super::repository::{
    ConnectOutcome, DisconnectOutcome, IdentityOfSession, SingleSignOnRepository,
};
use super::settings_service::SingleSignOnSettingsService;
use super::sign_in_attempt::AttemptPurpose;
use super::sign_in_service::{AcceptedAnswer, ProviderSignInService, StartedAttempt};
use crate::error::AppError;
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::accounts::person_check::{PersonCheckService, SIGNED_IN_AGAIN_FOR};
use crate::features::accounts::repository::User;
use crate::features::accounts::security_notices::SecurityNoticeService;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::Clock;
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::repository::SessionRepository;
use crate::features::auth::session_service::session_token_hash;
use crate::features::email::mail_text::AccountChange;
use crate::state::AppState;

/// The page where somebody connects their account.
pub const ACCOUNT_PAGE_PATH: &str = "/settings/account";

/// How far the provider's clock may be ahead of this server's.
const CLOCK_DIFFERENCE: Duration = Duration::minutes(1);

/// Connects accounts to the provider and disconnects them, with the ports it needs.
#[derive(Clone)]
pub struct ProviderConnectionService {
    sign_ins: ProviderSignInService,
    settings: SingleSignOnSettingsService,
    single_sign_on: Arc<dyn SingleSignOnRepository>,
    sessions: Arc<dyn SessionRepository>,
    access_changes: Arc<dyn AccessChanges>,
    person_check: PersonCheckService,
    security_notices: SecurityNoticeService,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for ProviderConnectionService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            sign_ins: ProviderSignInService::from_ref(state),
            settings: SingleSignOnSettingsService::from_ref(state),
            single_sign_on: state.single_sign_on.clone(),
            sessions: state.sessions.clone(),
            access_changes: state.access_changes.clone(),
            person_check: PersonCheckService::from_ref(state),
            security_notices: SecurityNoticeService::from_ref(state),
            clock: state.clock.clone(),
        }
    }
}

impl ProviderConnectionService {
    /// Whether the account is connected to the provider in use. An identity of an earlier one is no way
    /// to sign in.
    pub async fn is_connected(&self, user_id: &str) -> Result<bool, AppError> {
        match self.settings.working_settings().await? {
            Some(settings) => {
                self.single_sign_on
                    .has_identity(user_id, &settings.client.issuer)
                    .await
            }
            None => Ok(false),
        }
    }

    /// The names of the teams the person is in because of the provider, which disconnecting ends.
    pub async fn list_team_names(&self, user_id: &str) -> Result<Vec<String>, AppError> {
        let mut team_names = self
            .single_sign_on
            .list_provider_team_names(user_id)
            .await?;
        team_names.sort_by_cached_key(|team_name| team_name.to_lowercase());
        Ok(team_names)
    }

    /// Starts connecting the account, once the person is checked. 404 without a provider, 409
    /// `already_connected`.
    pub async fn start_connecting(
        &self,
        current_user: &CurrentUser,
        current_password: Option<String>,
        client_address: IpAddr,
    ) -> Result<StartedAttempt, AppError> {
        let settings = self.sign_ins.settings_in_use().await?;
        self.person_check
            .check(current_user, current_password, client_address)
            .await?;
        let issuer = &settings.client.issuer;
        if self
            .single_sign_on
            .has_identity(&current_user.user.id, issuer)
            .await?
        {
            return Err(AppError::AlreadyConnected);
        }
        let purpose = AttemptPurpose::Connect {
            session_token_hash: current_user.session_token_hash.clone(),
        };
        let next = Some(ACCOUNT_PAGE_PATH);
        self.sign_ins
            .start_attempt(settings, purpose, next, None, client_address)
            .await
    }

    /// Starts signing in again, to go on at `next`, by default the account page. 404 without a provider.
    pub async fn start_signing_in_again(
        &self,
        current_user: &CurrentUser,
        next: Option<&str>,
        client_address: IpAddr,
    ) -> Result<StartedAttempt, AppError> {
        let settings = self.sign_ins.settings_in_use().await?;
        self.sign_ins.refuse_locked_address(client_address)?;
        let purpose = AttemptPurpose::SignInAgain {
            session_token_hash: current_user.session_token_hash.clone(),
        };
        let next = next.or(Some(ACCOUNT_PAGE_PATH));
        self.sign_ins
            .start_attempt(settings, purpose, next, None, client_address)
            .await
    }

    /// Does what the attempt was for, once the browser is back with the session it started from. Any
    /// other session, or none, answers `sign_in_failed` before the provider is asked.
    pub async fn finish(
        &self,
        accepted: &AcceptedAnswer,
        session_token: Option<&str>,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        let purpose = accepted.purpose();
        let session_token_hash = purpose
            .session_token_hash()
            .filter(|started_from| {
                session_token.is_some_and(|token| session_token_hash(token) == **started_from)
            })
            .ok_or(AppError::SignInFailed)?;
        let user = self.user_of_working_session(session_token_hash).await?;
        let identity = self.sign_ins.vouched_identity(accepted).await?;
        let identity_of_session = IdentityOfSession {
            identity: &identity,
            user_id: &user.id,
            session_token_hash,
        };
        match purpose {
            AttemptPurpose::SignIn => Err(AppError::SignInFailed),
            AttemptPurpose::Connect { .. } => {
                self.connect(identity_of_session, &user, client_address)
                    .await
            }
            AttemptPurpose::SignInAgain { .. } => self.sign_in_again(identity_of_session).await,
        }
    }

    async fn user_of_working_session(&self, session_token_hash: &str) -> Result<User, AppError> {
        let now = self.clock.now();
        self.sessions
            .find_session(session_token_hash)
            .await?
            .filter(|session| now < session.expires_at)
            .map(|session| session.user)
            .ok_or(AppError::SignInFailed)
    }

    async fn connect(
        &self,
        identity_of_session: IdentityOfSession<'_>,
        user: &User,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        let audit_source =
            AuditSource::by_user(&user.id, self.clock.now()).from_address(client_address);
        match self
            .single_sign_on
            .connect_identity(identity_of_session, audit_source)
            .await?
        {
            ConnectOutcome::Connected => {
                self.security_notices
                    .notify(user.email.clone(), AccountChange::ProviderConnected)
                    .await;
                Ok(())
            }
            ConnectOutcome::AlreadyConnected => Err(AppError::AlreadyConnected),
            ConnectOutcome::IdentityInUse => Err(AppError::IdentityInUse),
            ConnectOutcome::SessionEnded => Err(AppError::SignInFailed),
        }
    }

    async fn sign_in_again(
        &self,
        identity_of_session: IdentityOfSession<'_>,
    ) -> Result<(), AppError> {
        let now = self.clock.now();
        let signed_in_at =
            time_of_signing_in(identity_of_session.identity, now).ok_or(AppError::SignInAgain)?;
        let is_the_person = self
            .single_sign_on
            .record_sign_in_again(identity_of_session, signed_in_at, now)
            .await?;
        if is_the_person {
            Ok(())
        } else {
            Err(AppError::SignInAgain)
        }
    }

    /// Ends the connection to the provider in use, once the person is checked, every other session that
    /// started there and every membership that came from there. 409 `last_sign_in_method` for somebody who could not sign in without it: an
    /// account without a password, and one whose password the admin's setting takes at no sign-in
    /// (TM-08.8). 404 without a provider or a connection.
    pub async fn disconnect(
        &self,
        current_user: &CurrentUser,
        current_password: Option<String>,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        let settings = self.sign_ins.settings_in_use().await?;
        let user = &current_user.user;
        if !settings.takes_password_of(&user.role)
            || !self.person_check.has_password(&user.id).await?
        {
            return Err(AppError::LastSignInMethod);
        }
        self.person_check
            .check(current_user, current_password, client_address)
            .await?;
        let audit_source =
            AuditSource::by_user(&user.id, self.clock.now()).from_address(client_address);
        match self
            .single_sign_on
            .disconnect_identity(
                &user.id,
                &settings.client.issuer,
                &current_user.session_token_hash,
                audit_source,
            )
            .await?
        {
            DisconnectOutcome::Disconnected => {
                self.access_changes
                    .tell(AccessChange::OfPerson(user.id.clone()));
                self.security_notices
                    .notify(user.email.clone(), AccountChange::ProviderDisconnected)
                    .await;
                Ok(())
            }
            DisconnectOutcome::NotConnected => Err(AppError::NotFound {
                message: "Your account is not connected.".to_owned(),
            }),
            DisconnectOutcome::LastSignInMethod => Err(AppError::LastSignInMethod),
        }
    }
}

/// When the person signed in at the provider, `None` when that is too long ago to show that it is still
/// them, or in the future. A provider that was asked for it with `max_age` has to say, and some do not:
/// then the way there and back just now counts, for which the provider was asked to have them sign in.
fn time_of_signing_in(identity: &ProviderIdentity, now: OffsetDateTime) -> Option<OffsetDateTime> {
    let Some(authenticated_at) = identity.authenticated_at else {
        return Some(now);
    };
    let is_recent =
        authenticated_at <= now + CLOCK_DIFFERENCE && now - authenticated_at < SIGNED_IN_AGAIN_FOR;
    is_recent.then(|| authenticated_at.min(now))
}
