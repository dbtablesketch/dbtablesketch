//! Whether somebody with a session is the account's person, asked before what only that person may do
//! (AC-01.5 to AC-01.7, AC-02.2): by the current password, or for an account without one by a sign-in at
//! the provider a moment ago (TM-08.9).

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::Duration;

use super::repository::UserRepository;
use crate::error::AppError;
use crate::features::auth::clock::Clock;
use crate::features::auth::current_user::CurrentUser;
use crate::features::auth::password::PasswordHasher;
use crate::features::auth::repository::SessionRepository;
use crate::features::auth::session_service::seconds_until;
use crate::features::auth::sign_in_limit::SignInLimiter;
use crate::state::AppState;

/// How long a sign-in at the provider stands for the password an account does not have (TM-08.9).
pub const SIGNED_IN_AGAIN_FOR: Duration = Duration::minutes(5);

/// Checks it, with the ports it needs.
#[derive(Clone)]
pub struct PersonCheckService {
    users: Arc<dyn UserRepository>,
    sessions: Arc<dyn SessionRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
    sign_in_limiter: Arc<SignInLimiter>,
}

impl FromRef<AppState> for PersonCheckService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            users: state.users.clone(),
            sessions: state.sessions.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
            sign_in_limiter: state.sign_in_limiter.clone(),
        }
    }
}

impl PersonCheckService {
    /// Checks the user's current password as sign-in does (SV-04.11, AC-01.7): a locked address
    /// or stored email answers `too_many_sign_ins` before the password is checked; a missing
    /// password answers `wrong_password` and is not counted; a wrong one answers
    /// `wrong_password` and counts as a failed sign-in; a right one clears that email's count.
    /// An account without a password answers `sign_in_again` unless its person signed in at the
    /// provider again in this session in the last [`SIGNED_IN_AGAIN_FOR`]. That is good for everything
    /// they do meanwhile, and counts as no failed sign-in, since there is nothing to guess.
    pub async fn check(
        &self,
        current_user: &CurrentUser,
        current_password: Option<String>,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        let user = &current_user.user;
        self.ensure_not_locked(client_address, &user.email)?;
        let Some(password_hash) = self.password_hash(&user.id).await? else {
            return self.check_signed_in_again(current_user).await;
        };
        let Some(current_password) = current_password.filter(|password| !password.is_empty())
        else {
            return Err(AppError::WrongPassword);
        };
        let password_hasher = self.password_hasher.clone();
        let is_right_password = tokio::task::spawn_blocking(move || {
            password_hasher.verify(&current_password, &password_hash)
        })
        .await
        .map_err(AppError::internal)?;
        if is_right_password {
            self.sign_in_limiter
                .record_success(client_address, &user.email);
            Ok(())
        } else {
            self.sign_in_limiter
                .record_failure(client_address, &user.email, self.clock.now());
            Err(AppError::WrongPassword)
        }
    }

    /// Whether the account has a password.
    pub async fn has_password(&self, user_id: &str) -> Result<bool, AppError> {
        Ok(self.password_hash(user_id).await?.is_some())
    }

    /// `too_many_sign_ins` while the sign-in limit locks this address or this email from it.
    pub fn ensure_not_locked(&self, client_address: IpAddr, email: &str) -> Result<(), AppError> {
        let now = self.clock.now();
        match self
            .sign_in_limiter
            .locked_until(client_address, email, now)
        {
            Some(locked_until) => Err(AppError::TooManySignIns {
                retry_after_seconds: seconds_until(now, locked_until),
            }),
            None => Ok(()),
        }
    }

    async fn password_hash(&self, user_id: &str) -> Result<Option<String>, AppError> {
        let stored_user = self
            .users
            .find_with_password_hash(user_id)
            .await?
            .ok_or(AppError::Unauthenticated)?;
        Ok(stored_user.password_hash)
    }

    async fn check_signed_in_again(&self, current_user: &CurrentUser) -> Result<(), AppError> {
        let session = self
            .sessions
            .find_session(&current_user.session_token_hash)
            .await?
            .ok_or(AppError::Unauthenticated)?;
        let is_recent = session
            .signed_in_again_at
            .is_some_and(|signed_in_at| self.clock.now() - signed_in_at < SIGNED_IN_AGAIN_FOR);
        if is_recent {
            Ok(())
        } else {
            Err(AppError::SignInAgain)
        }
    }
}
