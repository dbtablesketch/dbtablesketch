//! Sessions (SV-04.2 to SV-04.5, SV-04.7 to SV-04.9): signing in, finding the signed-in user from
//! a cookie's token, renewing and expiring sessions, and signing out.

use std::borrow::Cow;
use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use sha2::{Digest, Sha256};
use time::{Duration, OffsetDateTime};

use super::clock::Clock;
use super::password::PasswordHasher;
use super::repository::{NewSession, SessionRepository, SignInAttempt, SignedInWith};
use super::sign_in_limit::SignInLimiter;
use crate::error::{AppError, FieldError};
use crate::features::access::access_changes::{AccessChange, AccessChanges};
use crate::features::accounts::repository::{User, UserRepository};
use crate::features::after_answer::AfterAnswerTasks;
use crate::features::audit::event::{AuditSource, SignInFailure};
use crate::features::single_sign_on::settings_service::SingleSignOnSettingsService;
use crate::features::single_sign_on::team_memberships::ProviderVisit;
use crate::state::AppState;

/// How long a session works after its last renewal (SV-04.8); also the cookie's `Max-Age`. One from
/// the provider has its own end instead (TM-08.7).
pub const SESSION_LIFETIME: Duration = Duration::days(30);

/// How long after its last renewal a used session is renewed again (SV-04.8), so an active
/// session writes to the database at most once a day.
pub const SESSION_RENEWAL_INTERVAL: Duration = Duration::days(1);

/// How many random bytes a session token holds (SV-04.5).
pub const SESSION_TOKEN_BYTES: usize = 32;

/// The most events of failed sign-ins that wait to be stored, with the one that is. One beyond them
/// is lost with a warning, so a flood of guesses takes neither memory nor connections.
pub const FAILED_SIGN_IN_EVENT_CAPACITY: usize = 100;

/// A session token as the cookie holds it: 32 random bytes from the operating system as 64
/// lowercase hex characters. Not `Debug`, so it never reaches a log line by accident.
pub struct SessionToken(String);

impl SessionToken {
    /// A new random token.
    fn generate() -> Result<Self, AppError> {
        Ok(Self(random_token_text()?))
    }

    /// The token as the cookie holds it.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// [`SESSION_TOKEN_BYTES`] random bytes from the operating system as lowercase hex: the secret of a
/// session's cookie and of an invitation's link (TM-01.2).
pub(crate) fn random_token_text() -> Result<String, AppError> {
    let mut token = String::with_capacity(SESSION_TOKEN_BYTES * 2);
    for _ in 0..SESSION_TOKEN_BYTES / 8 {
        let random_number = getrandom::u64()
            .map_err(|_| AppError::internal("the operating system gave no random bytes"))?;
        token.push_str(&format!("{random_number:016x}"));
    }
    Ok(token)
}

/// The SHA-256 of a token as 64 lowercase hex characters: what the `sessions` table stores
/// (SV-04.5).
pub fn session_token_hash(token: &str) -> String {
    Sha256::digest(token.as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// What the person enters on `/login`. Not `Debug`, so the password never reaches a log line.
pub struct SignInInput {
    /// The email address, matched without case after trimming.
    pub email: String,
    /// The password, dropped once verified.
    pub password: String,
    /// Where the request came from, for the rate limit (SV-04.11, SV-04.12).
    pub client_address: IpAddr,
}

/// A session just started: its user and the token for the cookie.
pub struct StartedSession {
    /// The signed-in user.
    pub user: User,
    /// The token the cookie holds.
    pub token: SessionToken,
    /// How long the session works, which is the cookie's `Max-Age` too.
    pub lifetime: Duration,
}

/// The user a cookie's session belongs to.
pub struct AuthenticatedSession {
    /// The signed-in user.
    pub user: User,
    /// Whether this use renewed the session, so the answer sends the cookie again with a fresh
    /// `Max-Age` (SV-04.8).
    pub was_renewed: bool,
}

/// Starts, finds, renews and ends sessions, with the ports it needs.
#[derive(Clone)]
pub struct SessionService {
    sessions: Arc<dyn SessionRepository>,
    access_changes: Arc<dyn AccessChanges>,
    users: Arc<dyn UserRepository>,
    password_hasher: Arc<dyn PasswordHasher>,
    clock: Arc<dyn Clock>,
    sign_in_limiter: Arc<SignInLimiter>,
    failed_sign_in_events: Arc<AfterAnswerTasks>,
    single_sign_on_settings: SingleSignOnSettingsService,
}

impl FromRef<AppState> for SessionService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            sessions: state.sessions.clone(),
            access_changes: state.access_changes.clone(),
            users: state.users.clone(),
            password_hasher: state.password_hasher.clone(),
            clock: state.clock.clone(),
            sign_in_limiter: state.sign_in_limiter.clone(),
            failed_sign_in_events: state.failed_sign_in_events.clone(),
            single_sign_on_settings: SingleSignOnSettingsService::from_ref(state),
        }
    }
}

impl SessionService {
    /// Checks the email and password and starts a session (SV-04.2). A wrong password and an
    /// unknown email both answer `invalid_credentials`, and an unknown email still verifies once,
    /// against the hasher's dummy hash, so neither answer nor timing tells them apart (SV-04.3).
    /// A locked address or email answers `too_many_sign_ins` before the password is checked, even
    /// a right one; a wrong password counts as a failure, a right one clears that email's count
    /// (SV-04.11). Both write an event when the account exists (SV-12.2). The right password of a
    /// suspended account answers `account_suspended`, which only somebody who knows it learns, and
    /// is a failed sign-in in the log (SV-10.3). While the admin lets nobody but instance admins sign in
    /// with a password, a right one of anybody else is refused, counted and timed as a wrong one (TM-08.8).
    pub async fn sign_in(&self, input: SignInInput) -> Result<StartedSession, AppError> {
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
            sign_in_email_field_error(&input.email),
            sign_in_password_field_error(&input.password),
        ]
        .into_iter()
        .flatten()
        .collect();
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }

        let SignInInput {
            email,
            password,
            client_address,
        } = input;
        let settings = self.single_sign_on_settings.current_settings().await?;
        let found_user = self.users.find_by_email(&email).await?;
        let password_hasher = self.password_hasher.clone();
        let (user, is_right_password) = tokio::task::spawn_blocking(move || {
            let (user, password_hash) = match found_user {
                Some(found_user) => (Some(found_user.user), found_user.password_hash),
                None => (None, None),
            };
            let is_right_password = match password_hash {
                Some(password_hash) => password_hasher.verify(&password, &password_hash),
                // An unknown email and an account without a password take as long as a wrong one.
                None => {
                    password_hasher.verify(&password, &password_hasher.dummy_hash());
                    false
                }
            };
            (user, is_right_password)
        })
        .await
        .map_err(AppError::internal)?;

        match user {
            Some(user) if is_right_password && settings.takes_password_of(&user.role) => {
                self.sign_in_limiter.record_success(client_address, &email);
                self.start_signed_in_session(user, client_address).await
            }
            other_user => {
                let failed_at = self.clock.now();
                self.sign_in_limiter
                    .record_failure(client_address, &email, failed_at);
                if let Some(user) = other_user {
                    self.record_failed_sign_in(
                        user.id,
                        failed_at,
                        client_address,
                        SignedInWith::Password,
                        if is_right_password {
                            SignInFailure::PasswordSignInOff
                        } else {
                            SignInFailure::WrongPassword
                        },
                    );
                }
                Err(AppError::InvalidCredentials)
            }
        }
    }

    /// Starts the session of somebody the provider vouches for (TM-08.7), whose memberships follow what it
    /// says (TM-10). It ends `lifetime` from now, however much it is used. A suspended account gets
    /// `account_suspended` and no session. `None` when the identity is not theirs any more.
    pub async fn start_provider_session(
        &self,
        user: User,
        visit: ProviderVisit<'_>,
        client_address: IpAddr,
        lifetime: Duration,
    ) -> Result<Option<StartedSession>, AppError> {
        let user_id = user.id.clone();
        let started = self
            .store_provider_session(user, visit, Some(client_address), lifetime)
            .await;
        self.record_suspended_sign_in(&started, user_id, client_address, SignedInWith::Provider);
        started
    }

    /// The same for somebody whose account this sign-in has just made. As after sign-up, that is no
    /// sign-in of its own in the audit log.
    pub async fn start_first_provider_session(
        &self,
        user: User,
        visit: ProviderVisit<'_>,
        lifetime: Duration,
    ) -> Result<Option<StartedSession>, AppError> {
        self.store_provider_session(user, visit, None, lifetime)
            .await
    }

    async fn store_provider_session(
        &self,
        user: User,
        visit: ProviderVisit<'_>,
        signed_in_from: Option<IpAddr>,
        lifetime: Duration,
    ) -> Result<Option<StartedSession>, AppError> {
        let signed_in_with = SignedInWith::Provider;
        let (new_session, started) = self.new_session(user, signed_in_with, lifetime)?;
        let sign_in = sign_in_of(&started.user, &new_session, signed_in_from);
        let is_stored = self
            .sessions
            .create_provider_session(new_session, sign_in, visit)
            .await?;
        if is_stored {
            // Whether it changed a membership is not asked: one call too many costs nothing.
            self.access_changes
                .tell(AccessChange::OfPerson(started.user.id.clone()));
        }
        Ok(is_stored.then_some(started))
    }

    /// Starts the session of a sign-in with a password, with its event.
    async fn start_signed_in_session(
        &self,
        user: User,
        client_address: IpAddr,
    ) -> Result<StartedSession, AppError> {
        let user_id = user.id.clone();
        let started = self.store_session(user, Some(client_address)).await;
        self.record_suspended_sign_in(&started, user_id, client_address, SignedInWith::Password);
        started
    }

    /// Writes the event of a failed sign-in when a suspended account was refused its session (SV-10.3).
    fn record_suspended_sign_in<Started>(
        &self,
        started: &Result<Started, AppError>,
        user_id: String,
        client_address: IpAddr,
        signed_in_with: SignedInWith,
    ) {
        if matches!(started, Err(AppError::AccountSuspended)) {
            self.record_failed_sign_in(
                user_id,
                self.clock.now(),
                client_address,
                signed_in_with,
                SignInFailure::AccountSuspended,
            );
        }
    }

    /// Writes the event of a failed sign-in in the background and returns at once: an answer that
    /// waited for the database would tell that the account exists (SV-04.3).
    fn record_failed_sign_in(
        &self,
        user_id: String,
        failed_at: OffsetDateTime,
        client_address: IpAddr,
        signed_in_with: SignedInWith,
        failure: SignInFailure,
    ) {
        let sessions = self.sessions.clone();
        let is_taken = self.failed_sign_in_events.run(async move {
            let sign_in = SignInAttempt {
                audit_source: AuditSource::by_nobody_known(failed_at).from_address(client_address),
                way: signed_in_with.account_way(),
            };
            if let Err(error) = sessions
                .record_failed_sign_in(&user_id, sign_in, failure)
                .await
            {
                tracing::error!(%error, "the event of a failed sign-in could not be stored");
            }
        });
        if !is_taken {
            tracing::warn!("too many events of failed sign-ins are waiting, so one was lost");
        }
    }

    /// Starts the session of somebody who just made their account with a password, which is no sign-in of its own
    /// in the audit log.
    pub async fn start_session(&self, user: User) -> Result<StartedSession, AppError> {
        self.store_session(user, None).await
    }

    /// Starts a session for the user. A sign-in gives the address it came from.
    async fn store_session(
        &self,
        user: User,
        signed_in_from: Option<IpAddr>,
    ) -> Result<StartedSession, AppError> {
        let signed_in_with = SignedInWith::Password;
        let (new_session, started) = self.new_session(user, signed_in_with, SESSION_LIFETIME)?;
        let sign_in = sign_in_of(&started.user, &new_session, signed_in_from);
        self.sessions.create_session(new_session, sign_in).await?;
        Ok(started)
    }

    /// A session to store and what its cookie is made of: a new random token, stored only as its hash,
    /// that works for `lifetime` (SV-04.5).
    fn new_session(
        &self,
        user: User,
        signed_in_with: SignedInWith,
        lifetime: Duration,
    ) -> Result<(NewSession, StartedSession), AppError> {
        let token = SessionToken::generate()?;
        let now = self.clock.now();
        let new_session = NewSession {
            token_hash: session_token_hash(token.as_str()),
            user_id: user.id.clone(),
            created_at: now,
            expires_at: now + lifetime,
            signed_in_with,
        };
        let started_session = StartedSession {
            user,
            token,
            lifetime,
        };
        Ok((new_session, started_session))
    }

    /// The session a cookie's token belongs to, `None` when there is none or it has expired. An
    /// expired session's row is deleted; a session used more than [`SESSION_RENEWAL_INTERVAL`]
    /// after its last renewal is renewed (SV-04.8), but for one from the provider, which ends when its
    /// sign-in said (TM-08.7).
    pub async fn authenticate(
        &self,
        token: &str,
    ) -> Result<Option<AuthenticatedSession>, AppError> {
        let token_hash = session_token_hash(token);
        let Some(session) = self.sessions.find_session(&token_hash).await? else {
            return Ok(None);
        };
        let now = self.clock.now();
        if now >= session.expires_at {
            self.sessions.delete_session(&token_hash).await?;
            return Ok(None);
        }
        let is_due_for_renewal = session.signed_in_with == SignedInWith::Password
            && now - session.last_used_at > SESSION_RENEWAL_INTERVAL;
        if is_due_for_renewal {
            self.sessions
                .renew_session(&token_hash, now, now + SESSION_LIFETIME)
                .await?;
        }
        Ok(Some(AuthenticatedSession {
            user: session.user,
            was_renewed: is_due_for_renewal,
        }))
    }

    /// Whether the session with this token hash still works, for a live connection that outlives its
    /// request (RT-04). It renews nothing: no answer could send the cookie again, and an open tab is
    /// no use of the session.
    pub async fn is_working(&self, token_hash: &str) -> Result<bool, AppError> {
        let session = self.sessions.find_session(token_hash).await?;
        Ok(session.is_some_and(|session| self.clock.now() < session.expires_at))
    }

    /// Ends the session this token belongs to, if there is one (SV-04.9), and answers how it started.
    pub async fn sign_out(&self, token: &str) -> Result<Option<SignedInWith>, AppError> {
        let token_hash = session_token_hash(token);
        let session = self.sessions.find_session(&token_hash).await?;
        self.sessions.delete_session(&token_hash).await?;
        self.access_changes
            .tell(AccessChange::OfSession(token_hash));
        Ok(session.map(|session| session.signed_in_with))
    }

    /// Ends every session of the user, in every browser (SV-04.9).
    pub async fn sign_out_everywhere(
        &self,
        user_id: &str,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        let audit_source =
            AuditSource::by_user(user_id, self.clock.now()).from_address(client_address);
        self.sessions
            .delete_user_sessions(user_id, audit_source)
            .await?;
        self.access_changes
            .tell(AccessChange::OfPerson(user_id.to_owned()));
        Ok(())
    }
}

/// The sign-in that starts this session, for the audit log; `None` without an address it came from.
fn sign_in_of<'a>(
    user: &'a User,
    new_session: &NewSession,
    signed_in_from: Option<IpAddr>,
) -> Option<SignInAttempt<'a>> {
    signed_in_from.map(|client_address| SignInAttempt {
        audit_source: AuditSource::by_user(&user.id, new_session.created_at)
            .from_address(client_address),
        way: new_session.signed_in_with.account_way(),
    })
}

/// Whole seconds from `now` to `later`, rounded up and at least 1, for `Retry-After`.
pub(crate) fn seconds_until(now: OffsetDateTime, later: OffsetDateTime) -> u64 {
    let wait = later - now;
    let whole_seconds = wait.whole_seconds() + i64::from(wait.subsec_nanoseconds() > 0);
    u64::try_from(whole_seconds).unwrap_or(0).max(1)
}

/// Sign-in only asks for an email address; whether it is a known one is the password check's
/// answer, so its shape is not checked here.
fn sign_in_email_field_error(email: &str) -> Option<FieldError> {
    email.trim().is_empty().then_some(FieldError {
        field: Cow::Borrowed("email"),
        code: "email_required",
        message: "Enter your email address.",
    })
}

/// Sign-in only asks for a password; the length rule (SV-04.10) applies where passwords are set.
fn sign_in_password_field_error(password: &str) -> Option<FieldError> {
    password.is_empty().then_some(FieldError {
        field: Cow::Borrowed("password"),
        code: "password_required",
        message: "Enter your password.",
    })
}
