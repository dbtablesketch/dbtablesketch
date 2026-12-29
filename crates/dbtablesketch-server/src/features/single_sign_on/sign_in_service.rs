//! Signing in at the provider (TM-08.3, TM-08.4, TM-08.7): the authorization code flow with PKCE, a
//! state and a nonce, each attempt good for one way back from the browser that started it. An identity
//! nobody is connected to gets an account only where `joining` allows it (TM-08.5).

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::Duration;

use super::claims::TeamValues;
use super::identity::ProviderIdentity;
use super::joining::{
    InvitationToUse, JoinedMember, JoiningMember, has_required_claim, is_invited, new_member,
    usable_email,
};
use super::provider::{AuthorizationRequest, ClientAtProvider, CodeExchange, OpenIdProvider};
use super::repository::SingleSignOnRepository;
use super::routes::callback_address;
use super::settings::SingleSignOnSettings;
use super::settings_service::SingleSignOnSettingsService;
use super::sign_in_attempt::{
    ATTEMPT_LIFETIME, AttemptPurpose, AttemptSecrets, SignInAtProvider, page_after_sign_in,
    page_with_error,
};
use super::team_memberships::ProviderVisit;
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::auth::clock::Clock;
use crate::features::auth::guards::{SIGN_IN_PAGE_PATH, percent_encoded};
use crate::features::auth::session_service::{
    SessionService, StartedSession, seconds_until, session_token_hash,
};
use crate::features::auth::sign_in_limit::SignInLimiter;
use crate::features::invitations::repository::AcceptedInvitation;
use crate::features::invitations::service::InvitationService;
use crate::features::invitations::token::InvitationToken;
use crate::routes::START_PAGE_PATH;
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

/// Where a browser is led that has an answer refused.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum RefusalPage {
    /// The sign-in page, which goes on to a page afterwards when it knows one.
    SignIn {
        /// That page, a path on this server.
        next: Option<String>,
    },
    /// The page that asked: whoever connects an account or signs in again is signed in.
    Asking(String),
}

impl RefusalPage {
    /// The page's address with the refusal's code.
    pub fn address(&self, code: &str) -> String {
        match self {
            Self::SignIn { next } => {
                let next = next
                    .as_deref()
                    .filter(|next| *next != START_PAGE_PATH)
                    .map(|next| format!("&next={}", percent_encoded(next)))
                    .unwrap_or_default();
                format!("{SIGN_IN_PAGE_PATH}?error={code}{next}")
            }
            Self::Asking(page) => page_with_error(page, code),
        }
    }
}

/// An answer of the provider that is refused, with the page to lead a browser to.
pub struct RefusedAnswer {
    /// Why.
    pub error: AppError,
    /// The page.
    pub page: RefusalPage,
}

impl From<AppError> for RefusedAnswer {
    /// A refusal before anybody knows what the answer was for.
    fn from(error: AppError) -> Self {
        Self {
            error,
            page: RefusalPage::SignIn { next: None },
        }
    }
}

impl AcceptedAnswer {
    /// What the identity is for.
    pub fn purpose(&self) -> &AttemptPurpose {
        &self.attempt.purpose
    }

    /// The page to lead a browser to when it is refused from here on.
    pub fn refusal_page(&self) -> RefusalPage {
        let next = self.attempt.next.clone();
        match self.attempt.purpose {
            AttemptPurpose::SignIn => RefusalPage::SignIn { next: Some(next) },
            _ => RefusalPage::Asking(next),
        }
    }

    /// The page to open afterwards, a path on this server.
    pub fn next(&self) -> &str {
        &self.attempt.next
    }
}

/// Somebody the provider vouched for, signed in.
pub struct SignedInAtProvider {
    /// Their session.
    pub started_session: StartedSession,
    /// The page to open now, a path on this server.
    pub page: String,
}

/// Signs people in at the provider, with the ports it needs.
#[derive(Clone)]
pub struct ProviderSignInService {
    settings: SingleSignOnSettingsService,
    openid_provider: Arc<dyn OpenIdProvider>,
    single_sign_on: Arc<dyn SingleSignOnRepository>,
    sessions: SessionService,
    invitations: InvitationService,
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
            invitations: InvitationService::from_ref(state),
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
        self.start_attempt(settings, AttemptPurpose::SignIn, next, None, client_address)
            .await
    }

    /// The same for somebody who has the link of an invitation, which the attempt remembers by its
    /// token's hash (TM-08.5). 404 `invitation_not_found` for one that does not work.
    pub async fn start_with_invitation(
        &self,
        token: &InvitationToken,
        next: Option<&str>,
        client_address: IpAddr,
    ) -> Result<StartedAttempt, AppError> {
        let settings = self.settings_in_use().await?;
        self.refuse_locked_address(client_address)?;
        self.invitations.read(token).await?;
        self.start_attempt(
            settings,
            AttemptPurpose::SignIn,
            next,
            Some(token.hash()),
            client_address,
        )
        .await
    }

    /// Stores an attempt and answers where the browser goes. Every way to the provider ends here, and
    /// asks before it who may start.
    pub(super) async fn start_attempt(
        &self,
        settings: SingleSignOnSettings,
        purpose: AttemptPurpose,
        next: Option<&str>,
        invitation_token_hash: Option<String>,
        client_address: IpAddr,
    ) -> Result<StartedAttempt, AppError> {
        let secrets = AttemptSecrets::generate()?;
        let now = self.clock.now();
        let redirect_address = self.redirect_address()?;
        let request = AuthorizationRequest {
            client: client_at_provider(&settings, &redirect_address),
            state: &secrets.state,
            nonce: &secrets.nonce,
            pkce_verifier: &secrets.pkce_verifier,
            asks_to_sign_in_again: matches!(purpose, AttemptPurpose::SignInAgain { .. }),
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
            purpose,
            invitation_token_hash,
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
    ) -> Result<AcceptedAnswer, RefusedAnswer> {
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
        if !is_of_this_browser {
            // Whoever has only the state learns nothing of what it was for.
            return Err(AppError::SignInFailed.into());
        }
        if !(is_in_time && is_of_this_provider) {
            let page = match attempt.purpose {
                AttemptPurpose::SignIn => RefusalPage::SignIn { next: None },
                _ => RefusalPage::Asking(attempt.next),
            };
            let error = AppError::SignInFailed;
            return Err(RefusedAnswer { error, page });
        }
        Ok(AcceptedAnswer {
            attempt,
            code: answer.code,
            settings,
        })
    }

    /// Changes the code into the identity the provider vouches for. Without the claim the admin asks of
    /// everybody it answers what a stranger gets, and nobody looks who it was (TM-08.5).
    pub(super) async fn vouched_identity(
        &self,
        accepted: &AcceptedAnswer,
    ) -> Result<ProviderIdentity, AppError> {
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
        if !has_required_claim(settings, &identity.claims) {
            return Err(no_account(settings));
        }
        Ok(identity)
    }

    /// Starts a session for the person connected to the identity, or for the account it makes. An
    /// attempt for anything else gives no session.
    pub async fn sign_in(
        &self,
        accepted: &AcceptedAnswer,
        client_address: IpAddr,
    ) -> Result<SignedInAtProvider, AppError> {
        if accepted.attempt.purpose != AttemptPurpose::SignIn {
            return Err(AppError::SignInFailed);
        }
        let settings = &accepted.settings;
        let identity = self.vouched_identity(accepted).await?;
        let lifetime = Duration::hours(i64::from(settings.session_hours));
        let team_values = TeamValues::of(settings, &identity.claims);
        if matches!(team_values, TeamValues::Unreadable) {
            tracing::warn!(
                "the claim that names the teams of somebody who signed in could not be read, so no \
                 membership of theirs changed"
            );
        }
        let visit = ProviderVisit {
            issuer: &identity.issuer,
            subject: &identity.subject,
            team_values: team_values.to_follow(),
        };
        let mut connected_user = self.find_connected_user(&identity).await?;
        if connected_user.is_none() {
            if let Some((joined, page)) = self.join(accepted, &identity, client_address).await? {
                return self
                    .start_first_session(accepted, joined, page, visit, lifetime)
                    .await;
            }
            // Of two first sign-ins at once the other one may have made the account.
            connected_user = self.find_connected_user(&identity).await?;
        }
        let user = connected_user.ok_or_else(|| no_account(settings))?;
        let started_session = self
            .sessions
            .start_provider_session(user, visit, client_address, lifetime)
            .await?
            // They disconnected since they were found.
            .ok_or_else(|| no_account(settings))?;
        Ok(SignedInAtProvider {
            started_session,
            page: accepted.next().to_owned(),
        })
    }

    async fn find_connected_user(
        &self,
        identity: &ProviderIdentity,
    ) -> Result<Option<User>, AppError> {
        self.single_sign_on
            .find_user_by_identity(&identity.issuer, &identity.subject)
            .await
    }

    /// Makes an account for an identity nobody is connected to, `None` where it may not join. With an
    /// invitation that works, the provider's email has to be the invited one, and it lets the person in
    /// by TM-01.5's rules or by the admin's setting; without one only that setting does. An address
    /// that has an account makes none, and nobody is told. Comes with the page to open: the team or the
    /// diagram of the invitation, or the start page after one to the instance, whose link is used up.
    async fn join(
        &self,
        accepted: &AcceptedAnswer,
        identity: &ProviderIdentity,
        client_address: IpAddr,
    ) -> Result<Option<(JoinedMember, String)>, AppError> {
        let email = usable_email(&identity.claims);
        let token_hash = accepted.attempt.invitation_token_hash.as_deref();
        // Looked up again: it may be used, revoked or expired since the browser was sent away.
        let opened_invitation = match token_hash {
            Some(token_hash) => self.invitations.find_open_by_hash(token_hash).await?,
            None => None,
        };
        if let Some(opened) = &opened_invitation
            && !is_invited(&opened.invitation, email)
        {
            return Err(AppError::InvitationEmailMismatch);
        }
        let may_join = accepted.settings.creates_accounts
            || opened_invitation
                .as_ref()
                .is_some_and(|opened| opened.can_create_account);
        let Some(email) = email.filter(|_| may_join) else {
            return Ok(None);
        };
        let invitation = opened_invitation
            .as_ref()
            .zip(token_hash)
            .map(|(opened, token_hash)| InvitationToUse {
                token_hash,
                target: &opened.invitation.target,
            });
        let joining = JoiningMember {
            new_user: new_member(email, &identity.claims, self.clock.now()),
            identity,
            invitation,
        };
        let joined = self
            .single_sign_on
            .create_joining_member(joining, client_address)
            .await?;
        let is_invited_to_instance =
            invitation.is_some_and(|invitation| invitation.target.is_instance());
        Ok(joined.map(|joined| {
            let page = match &joined.used_invitation {
                Some(used) => page_of(&used.accepted),
                None if is_invited_to_instance => START_PAGE_PATH.to_owned(),
                None => accepted.next().to_owned(),
            };
            (joined, page)
        }))
    }

    /// The first session of an account that was just made, on this page. Whoever made the invitation it
    /// used is told.
    async fn start_first_session(
        &self,
        accepted: &AcceptedAnswer,
        joined: JoinedMember,
        page: String,
        visit: ProviderVisit<'_>,
        lifetime: Duration,
    ) -> Result<SignedInAtProvider, AppError> {
        if let Some(used) = &joined.used_invitation {
            self.invitations.tell_inviter(used, &joined.user.id).await;
        }
        let started_session = self
            .sessions
            .start_first_provider_session(joined.user, visit, lifetime)
            .await?
            .ok_or_else(|| no_account(&accepted.settings))?;
        Ok(SignedInAtProvider {
            started_session,
            page,
        })
    }

    /// 404 while nobody can sign in at a provider, before a request's body is judged.
    pub async fn ensure_provider(&self) -> Result<(), AppError> {
        self.settings_in_use().await.map(|_| ())
    }

    /// The settings, 404 as for any unknown path while nobody can sign in at a provider.
    pub(super) async fn settings_in_use(&self) -> Result<SingleSignOnSettings, AppError> {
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
    pub(super) fn refuse_locked_address(&self, client_address: IpAddr) -> Result<(), AppError> {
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

    /// Where the provider sends the browser back to.
    fn redirect_address(&self) -> Result<String, AppError> {
        let public_url = self
            .public_url
            .as_deref()
            .ok_or_else(|| AppError::internal("a provider works only with a public URL"))?;
        Ok(callback_address(public_url))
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

/// The page of what an invitation let somebody into.
fn page_of(accepted: &AcceptedInvitation) -> String {
    match accepted {
        AcceptedInvitation::Team(team) => format!("/?team={}", team.id),
        AcceptedInvitation::Diagram(diagram) => format!("/d/{}", percent_encoded(&diagram.id)),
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::access::level::AccessLevel;
    use crate::features::invitations::repository::AcceptedDiagram;

    // AC: TM-08.4
    #[test]
    fn tm_08_4_the_id_of_an_accepted_diagram_stays_one_part_of_the_address() {
        for (id, page) in [
            ("some-id", "/d/some-id"),
            ("a/b?c#d e", "/d/a%2Fb%3Fc%23d%20e"),
        ] {
            let accepted = AcceptedInvitation::Diagram(AcceptedDiagram {
                id: id.to_owned(),
                name: "Library".to_owned(),
                level: AccessLevel::View,
            });
            assert_eq!(page_of(&accepted), page);
        }
    }
}
