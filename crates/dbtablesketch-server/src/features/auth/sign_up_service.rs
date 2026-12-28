//! Sign-up (SV-05.6, AC-01.2, AC-01.3): while the instance admin has it on, a person creates their
//! own account as a `member`, one account per email. An invited person can also while it is off
//! (TM-01.5).

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::clock::{Clock, uuid_v7_at};
use super::password::{PasswordHasher, password_field_error};
use super::session_service::seconds_until;
use super::sign_in_limit::SignInLimiter;
use crate::error::AppError;
use crate::features::accounts::repository::{MEMBER_ROLE, NewUser, User, UserRepository};
use crate::features::accounts::{email_field_error, name_field_error};
use crate::features::audit::event::AccountWay;
use crate::features::instance::service::InstanceSettingsService;
use crate::features::single_sign_on::settings_service::SingleSignOnSettingsService;
use crate::state::AppState;

/// What the person enters on `/sign-up`. Not `Debug`, so the password never reaches a log line.
pub struct SignUpInput {
    /// The name.
    pub name: String,
    /// The email address, stored trimmed.
    pub email: String,
    /// The password, dropped once hashed.
    pub password: String,
    /// Where the request came from, for the sign-in limit (SV-04.11, AC-01.3).
    pub client_address: IpAddr,
}

/// How a new member comes in.
#[derive(Clone, Copy)]
pub enum SignUpWay<'a> {
    /// By public sign-up.
    Public,
    /// With an invitation to a team or a diagram, which stays until it is accepted (TM-01.5).
    Invitation,
    /// With an invitation to the instance, which the account uses up (SV-10.2).
    InstanceInvitation {
        /// The SHA-256 of the link's token.
        token_hash: &'a str,
    },
}

/// Creates members, with the ports it needs.
#[derive(Clone)]
pub struct SignUpService {
    instance_settings_service: InstanceSettingsService,
    single_sign_on_settings: SingleSignOnSettingsService,
    users: Arc<dyn UserRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
    sign_in_limiter: Arc<SignInLimiter>,
}

impl FromRef<AppState> for SignUpService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            instance_settings_service: InstanceSettingsService::from_ref(state),
            single_sign_on_settings: SingleSignOnSettingsService::from_ref(state),
            users: state.users.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
            sign_in_limiter: state.sign_in_limiter.clone(),
        }
    }
}

impl SignUpService {
    /// What sign-up checks before it reads the body: `sign_up_closed` while the instance admin
    /// has sign-up off (SV-05.6) or lets nobody new sign in with a password (TM-08.8), then `too_many_sign_ins` while the client address is locked by
    /// the sign-in limit (SV-04.11).
    pub async fn ensure_sign_up_allowed(&self, client_address: IpAddr) -> Result<(), AppError> {
        if !self.is_sign_up_open().await? {
            return Err(AppError::SignUpClosed);
        }
        self.ensure_address_open(client_address)
    }

    /// Whether anybody can make an account on `/sign-up`.
    pub async fn is_sign_up_open(&self) -> Result<bool, AppError> {
        let settings = self.instance_settings_service.read().await?;
        Ok(settings.sign_up_open && self.takes_password_of_members().await?)
    }

    /// Whether a new member could sign in with a password (TM-08.8). No account is made with one that
    /// could not.
    pub async fn takes_password_of_members(&self) -> Result<bool, AppError> {
        let settings = self.single_sign_on_settings.current_settings().await?;
        Ok(settings.takes_password_of(MEMBER_ROLE))
    }

    /// `too_many_sign_ins` while the client address is locked by the sign-in limit (SV-04.11).
    pub fn ensure_address_open(&self, client_address: IpAddr) -> Result<(), AppError> {
        let now = self.clock.now();
        if let Some(locked_until) = self
            .sign_in_limiter
            .address_locked_until(client_address, now)
        {
            return Err(AppError::TooManySignIns {
                retry_after_seconds: seconds_until(now, locked_until),
            });
        }
        Ok(())
    }

    /// Public sign-up: [`Self::ensure_sign_up_allowed`], then [`Self::create_member`].
    pub async fn sign_up(&self, input: SignUpInput) -> Result<User, AppError> {
        self.ensure_sign_up_allowed(input.client_address).await?;
        self.create_member(input, SignUpWay::Public).await
    }

    /// Stores a new member, once the caller has checked that sign-up is allowed. In order: the
    /// email's own lock, then every field that breaks its rule at once (`invalid_fields`, AC-01.2), then
    /// `email_taken` when an account has this email without regard to case (AC-01.3), which
    /// counts as a failed sign-in from the address, so sign-up cannot test many emails. An invitation
    /// to the instance that somebody else used meanwhile answers `invitation_not_found`. Nothing is
    /// stored on any of them.
    pub async fn create_member(
        &self,
        input: SignUpInput,
        way: SignUpWay<'_>,
    ) -> Result<User, AppError> {
        let now = self.clock.now();
        if let Some(locked_until) =
            self.sign_in_limiter
                .locked_until(input.client_address, &input.email, now)
        {
            return Err(AppError::TooManySignIns {
                retry_after_seconds: seconds_until(now, locked_until),
            });
        }

        let field_errors: Vec<_> = [
            name_field_error(&input.name),
            email_field_error(&input.email),
            password_field_error(&input.password),
        ]
        .into_iter()
        .flatten()
        .collect();
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }

        let SignUpInput {
            name,
            email,
            password,
            client_address,
        } = input;
        let password_hasher = self.password_hasher.clone();
        let password_hash = tokio::task::spawn_blocking(move || password_hasher.hash(&password))
            .await
            .map_err(AppError::internal)??;
        let created_at = self.clock.now();
        let new_user = NewUser {
            id: uuid_v7_at(created_at),
            name: name.trim().to_owned(),
            email: email.trim().to_owned(),
            password_hash: Some(password_hash),
            email_confirmed_at: None,
            role: MEMBER_ROLE.to_owned(),
            created_at,
        };
        let created_user = match way {
            SignUpWay::Public => {
                self.users
                    .create_member(new_user, AccountWay::SignUp, client_address)
                    .await?
            }
            SignUpWay::Invitation => {
                self.users
                    .create_member(new_user, AccountWay::Invitation, client_address)
                    .await?
            }
            SignUpWay::InstanceInvitation { token_hash } => {
                self.users
                    .create_member_by_instance_invitation(new_user, token_hash, client_address)
                    .await?
            }
        };
        match created_user {
            Some(user) => Ok(user),
            None => {
                self.sign_in_limiter
                    .record_failure(client_address, &email, self.clock.now());
                Err(AppError::EmailTaken)
            }
        }
    }
}
