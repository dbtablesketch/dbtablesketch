//! Signing in at the provider (TM-08.3, TM-08.4, TM-08.7): the authorization code flow with PKCE, a
//! state and a nonce, each attempt good for one way back from the browser that started it.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::Duration;

use super::provider::{AuthorizationRequest, ClientAtProvider, CodeExchange, OpenIdProvider};
use super::repository::SingleSignOnRepository;
use super::routes::CALLBACK_PATH;
use super::settings::SingleSignOnSettings;
use super::settings_service::SingleSignOnSettingsService;
use super::sign_in_attempt::{
    ATTEMPT_LIFETIME, AttemptSecrets, SignInAtProvider, page_after_sign_in,
};
use crate::error::AppError;
use crate::features::auth::clock::Clock;
use crate::features::auth::session_service::{
    SessionService, StartedSession, seconds_until, session_token_hash,
};
use crate::features::auth::sign_in_limit::SignInLimiter;
use crate::state::AppState;

/// Where the browser goes, and the token of the cookie that ties the attempt to it.
pub struct StartedAttempt {
    /// The address at the provider, with the state, the nonce and the challenge.
    pub provider_address: String,
    /// The cookie's token.
    pub browser_token: String,
}

/// What the browser brings back from the provider. Not `Debug`: it holds the code and the state.
pub struct ProviderAnswer {
    /// The state it was sent with.
    pub state: Option<String>,
    /// The code, `None` when the provider signed nobody in.
    pub code: Option<String>,
    /// The issuer, which some providers add (RFC 9207).
    pub issuer: Option<String>,
    /// The token of the browser's cookie.
    pub browser_token: Option<String>,
}

/// An answer that belongs to an attempt of this browser, taken out and good for one sign-in.
pub struct AcceptedAnswer {
    attempt: SignInAtProvider,
    code: Option<String>,
    settings: SingleSignOnSettings,
}

impl AcceptedAnswer {
    /// The page to open afterwards, a path on this server.
    pub fn next(&self) -> &str {
        &self.attempt.next
    }
}

/// Signs people in at the provider, with the ports it needs.
#[derive(Clone)]
pub struct ProviderSignInService {
    settings: SingleSignOnSettingsService,
    openid_provider: Arc<dyn OpenIdProvider>,
    single_sign_on: Arc<dyn SingleSignOnRepository>,
    sessions: SessionService,
    sign_in_limiter: Arc<SignInLimiter>,
    clock: Arc<dyn Clock>,
    public_url: Option<String>,
}

impl FromRef<AppState> for ProviderSignInService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            settings: SingleSignOnSettingsService::from_ref(state),
            openid_provider: state.openid_provider.clone(),
            single_sign_on: state.single_sign_on.clone(),
            sessions: SessionService::from_ref(state),
            sign_in_limiter: state.sign_in_limiter.clone(),
            clock: state.clock.clone(),
            public_url: state.public_url.clone(),
        }
    }
}

impl ProviderSignInService {
    /// Starts an attempt that ends on the page `next` names. 404 without a provider (TM-08.2).
    pub async fn start(
        &self,
        next: Option<&str>,
        client_address: IpAddr,
    ) -> Result<StartedAttempt, AppError> {
        let settings = self.settings_in_use().await?;
        self.refuse_locked_address(client_address)?;
        let secrets = AttemptSecrets::generate()?;
        let now = self.clock.now();
        let redirect_address = self.redirect_address()?;
        let request = AuthorizationRequest {
            client: client_at_provider(&settings, &redirect_address),
            state: &secrets.state,
            nonce: &secrets.nonce,
            pkce_verifier: &secrets.pkce_verifier,
        };
        // Asked first: a provider that is down leaves no attempt behind.
        let provider_address = self
            .openid_provider
            .authorization_address(&request, now)
            .await
            .map_err(|_| AppError::SignInFailed)?;
        let attempt = SignInAtProvider {
            state_hash: session_token_hash(&secrets.state),
            browser_token_hash: session_token_hash(&secrets.browser_token),
            issuer: settings.client.issuer,
            nonce: secrets.nonce,
            pkce_verifier: secrets.pkce_verifier,
            next: page_after_sign_in(next),
            client_address: client_address.to_string(),
            expires_at: now + ATTEMPT_LIFETIME,
        };
        self.single_sign_on.store_attempt(attempt, now).await?;
        Ok(StartedAttempt {
            provider_address,
            browser_token: secrets.browser_token,
        })
    }

    /// Takes the attempt out that the answer belongs to. A state that is missing, unknown, used or
    /// expired, or of another browser, answers `sign_in_failed`; whichever it was, the attempt is gone.
    pub async fn accept(
        &self,
        answer: ProviderAnswer,
        client_address: IpAddr,
    ) -> Result<AcceptedAnswer, AppError> {
        let settings = self.settings_in_use().await?;
        self.refuse_locked_address(client_address)?;
        let state = answer.state.ok_or(AppError::SignInFailed)?;
        let attempt = self
            .single_sign_on
            .take_attempt(&session_token_hash(&state))
            .await?
            .ok_or(AppError::SignInFailed)?;
        let is_of_this_browser = answer
            .browser_token
            .is_some_and(|browser_token| attempt.is_of_browser(&browser_token));
        let is_in_time = self.clock.now() < attempt.expires_at;
        // The admin may have set another provider since, and an answer may name the one it is from.
        let is_of_this_provider = attempt.issuer == settings.client.issuer
            && answer
                .issuer
                .is_none_or(|issuer| issuer == settings.client.issuer);
        if !(is_of_this_browser && is_in_time && is_of_this_provider) {
            return Err(AppError::SignInFailed);
        }
        Ok(AcceptedAnswer {
            attempt,
            code: answer.code,
            settings,
        })
    }

    /// Changes the code into an identity and starts a session for the person connected to it.
    pub async fn sign_in(
        &self,
        accepted: &AcceptedAnswer,
        client_address: IpAddr,
    ) -> Result<StartedSession, AppError> {
        let settings = &accepted.settings;
        // Without a code the person turned back, or the provider refused them.
        let code = accepted.code.as_deref().ok_or(AppError::SignInFailed)?;
        let client_secret = settings
            .client_secret
            .as_ref()
            .ok_or(AppError::SignInFailed)?;
        let redirect_address = self.redirect_address()?;
        let exchange = CodeExchange {
            client: client_at_provider(settings, &redirect_address),
            client_secret,
            code,
            nonce: &accepted.attempt.nonce,
            pkce_verifier: &accepted.attempt.pkce_verifier,
        };
        let identity = self
            .openid_provider
            .exchange_code(&exchange, self.clock.now())
            .await
            .map_err(|_| AppError::SignInFailed)?;
        let user = self
            .single_sign_on
            .find_user_by_identity(&identity.issuer, &identity.subject)
            .await?
            .ok_or_else(|| no_account(settings))?;
        let lifetime = Duration::hours(i64::from(settings.session_hours));
        self.sessions
            .start_provider_session(user, client_address, lifetime)
            .await
    }

    /// The settings, 404 as for any unknown path while nobody can sign in at a provider.
    async fn settings_in_use(&self) -> Result<SingleSignOnSettings, AppError> {
        self.settings
            .working_settings()
            .await?
            .ok_or_else(|| AppError::NotFound {
                message: "This server has no sign-in provider.".to_owned(),
            })
    }

    /// An address with too many failed sign-ins waits here too (SV-04.11). Nothing that fails here
    /// counts as one: there is no password to guess, and one wrong setting would lock a whole office out
    /// of signing in with passwords as well.
    fn refuse_locked_address(&self, client_address: IpAddr) -> Result<(), AppError> {
        let now = self.clock.now();
        match self
            .sign_in_limiter
            .address_locked_until(client_address, now)
        {
            Some(locked_until) => Err(AppError::TooManySignIns {
                retry_after_seconds: seconds_until(now, locked_until),
            }),
            None => Ok(()),
        }
    }

    /// Where the provider sends the browser back to: below the public URL, never the request's host,
    /// which its sender chooses.
    fn redirect_address(&self) -> Result<String, AppError> {
        let public_url = self
            .public_url
            .as_deref()
            .ok_or_else(|| AppError::internal("a provider works only with a public URL"))?;
        Ok(format!(
            "{}{CALLBACK_PATH}",
            public_url.trim_end_matches('/')
        ))
    }
}

fn client_at_provider<'a>(
    settings: &'a SingleSignOnSettings,
    redirect_address: &'a str,
) -> ClientAtProvider<'a> {
    ClientAtProvider {
        issuer: &settings.client.issuer,
        client_id: &settings.client.client_id,
        redirect_address,
    }
}

/// The answer to an identity without an account here, the same for every reason (TM-08.4).
fn no_account(settings: &SingleSignOnSettings) -> AppError {
    AppError::NoAccount {
        message: format!(
            "This sign-in has no account here. If you have one, sign in with your password and \
             connect {} in your account settings.",
            settings.provider_name()
        ),
    }
}
