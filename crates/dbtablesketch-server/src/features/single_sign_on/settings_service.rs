//! The rules of the single sign-on settings (TM-08.1): only the instance admin reads or changes them,
//! what the environment sets cannot be changed, a provider is saved only once its discovery document
//! was read, and the client secret is stored encrypted and never used for another provider than the one
//! it was entered for.

use std::borrow::Cow;
use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;

use super::dto::{
    SingleSignOnSettingsBody, SingleSignOnSettingsChanges, SingleSignOnSettingsRequest,
};
use super::provider::{OpenIdProvider, ProviderProblem};
use super::repository::SingleSignOnRepository;
use super::routes::callback_address;
use super::settings::{
    GivenSingleSignOnSettings, SINGLE_SIGN_ON_SETTINGS_KEY, SingleSignOnProblem,
    SingleSignOnSettings, StoredSingleSignOnSettings,
};
use crate::error::{AppError, FieldError};
use crate::features::accounts::repository::User;
use crate::features::audit::event::AuditSource;
use crate::features::auth::clock::Clock;
use crate::features::instance::repository::InstanceSettingsRepository;
use crate::features::instance::service::require_admin;
use crate::infrastructure::instance_key::InstanceKey;
use crate::state::AppState;

/// Reads and saves the single sign-on settings, with the ports it needs.
#[derive(Clone)]
pub struct SingleSignOnSettingsService {
    instance_settings: Arc<dyn InstanceSettingsRepository>,
    openid_provider: Arc<dyn OpenIdProvider>,
    single_sign_on: Arc<dyn SingleSignOnRepository>,
    clock: Arc<dyn Clock>,
    instance_key: InstanceKey,
    given: Arc<GivenSingleSignOnSettings>,
    /// Where the provider sends people back to, `None` without a public URL.
    redirect_address: Option<String>,
}

impl FromRef<AppState> for SingleSignOnSettingsService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            instance_settings: state.instance_settings.clone(),
            openid_provider: state.openid_provider.clone(),
            single_sign_on: state.single_sign_on.clone(),
            clock: state.clock.clone(),
            instance_key: state.instance_key.clone(),
            given: state.given_single_sign_on_settings.clone(),
            redirect_address: state.public_url.as_deref().map(callback_address),
        }
    }
}

impl SingleSignOnSettingsService {
    /// The settings to sign people in with, `None` without a provider or while something keeps it from
    /// working.
    pub async fn working_settings(&self) -> Result<Option<SingleSignOnSettings>, AppError> {
        let settings = self.settings_in_use(&self.stored_settings().await?);
        let is_working = settings.has_provider()
            && settings
                .problems(self.redirect_address.is_some())
                .is_empty();
        Ok(is_working.then_some(settings))
    }

    /// The settings in use, also while something keeps signing in at the provider from working.
    pub async fn current_settings(&self) -> Result<SingleSignOnSettings, AppError> {
        Ok(self.settings_in_use(&self.stored_settings().await?))
    }

    /// Whether teams take members from the provider now (TM-10).
    pub async fn fills_teams(&self) -> Result<bool, AppError> {
        Ok(self.current_settings().await?.fills_teams())
    }

    /// What keeps signing in at the provider from working although one is set.
    pub async fn problem(&self) -> Result<Option<SingleSignOnProblem>, AppError> {
        Ok(self.problem_of(&self.current_settings().await?))
    }

    /// The settings, for the instance admin only.
    pub async fn read_for_admin(&self, user: &User) -> Result<SingleSignOnSettingsBody, AppError> {
        require_admin(user)?;
        self.settings_body(&self.stored_settings().await?).await
    }

    /// Saves the changed fields for the instance admin and answers the settings after the save. A
    /// refused change saves nothing.
    pub async fn save(
        &self,
        admin: &User,
        request: SingleSignOnSettingsRequest,
        client_address: IpAddr,
    ) -> Result<SingleSignOnSettingsBody, AppError> {
        require_admin(admin)?;
        let mut refused_names = self.given.field_names();
        refused_names.retain(|name| request.contains_key(*name));
        if !refused_names.is_empty() {
            return Err(AppError::SetByEnvironment {
                field_names: refused_names,
            });
        }
        let changes =
            SingleSignOnSettingsChanges::from_request(&request).map_err(AppError::InvalidFields)?;
        let stored = self.stored_settings().await?;
        if request.is_empty() {
            return self.settings_body(&stored).await;
        }
        let changed = self.changed_settings(&stored, &changes)?;
        let settings_after = self.settings_in_use(&changed);
        // Only for a change of the provider: while it is down, an admin can still change the rest and
        // turn password sign-in on again.
        if changes.changes_client() && settings_after.has_provider() {
            self.openid_provider
                .read_discovery(&settings_after.client.issuer, self.clock.now())
                .await
                .map_err(|problem| match problem {
                    ProviderProblem::Unreachable | ProviderProblem::SignInRefused => {
                        AppError::IssuerUnreachable
                    }
                    ProviderProblem::IssuerMismatch => AppError::IssuerMismatch,
                })?;
        }
        let value_text = serde_json::to_string(&changed).map_err(AppError::internal)?;
        let audit_source =
            AuditSource::by_user(&admin.id, self.clock.now()).from_address(client_address);
        self.instance_settings
            .save(
                vec![(SINGLE_SIGN_ON_SETTINGS_KEY.to_owned(), value_text)],
                &|stored_rows| {
                    self.settings_in_use(&stored_single_sign_on_settings(stored_rows))
                        .changes_to(&settings_after)
                },
                audit_source,
            )
            .await?;
        self.settings_body(&changed).await
    }

    /// The stored settings with the changes, or why they are refused.
    fn changed_settings(
        &self,
        stored: &StoredSingleSignOnSettings,
        changes: &SingleSignOnSettingsChanges,
    ) -> Result<StoredSingleSignOnSettings, AppError> {
        let mut changed = stored.clone();
        let before = self.settings_in_use(stored);
        if !before.has_provider() {
            // Turned off for a provider that the environment gave and does not any more: the next one
            // must not turn passwords off without anybody asking for it.
            changed.password_sign_in = true;
        }
        changes.apply_without_client_secret(&mut changed);
        let without_new_secret = self.settings_in_use(&changed);
        let client = &without_new_secret.client;
        match &changes.client_secret {
            Some(Some(_)) if !without_new_secret.has_provider() => {
                return Err(AppError::InvalidFields(vec![FieldError {
                    field: Cow::Borrowed("issuer"),
                    code: "issuer_required",
                    message: "Enter the provider this client secret belongs to.",
                }]));
            }
            Some(Some(client_secret)) => {
                let encrypted_secret = client
                    .encrypt_secret(client_secret, &self.instance_key)
                    .map_err(AppError::internal)?;
                changed.encrypted_client_secret = Some(encrypted_secret);
            }
            Some(None) => changed.encrypted_client_secret = None,
            // Without a provider there is nothing to keep a secret for.
            None if !without_new_secret.has_provider() => changed.encrypted_client_secret = None,
            None if changed.encrypted_client_secret.is_some() && *client != before.client => {
                return Err(AppError::ClientSecretRequired);
            }
            None => {}
        }

        let after = self.settings_in_use(&changed);
        if let Some(refusal) = refusal_of(&after.problems(self.redirect_address.is_some())) {
            return Err(refusal);
        }
        let turned_password_off =
            !changed.password_sign_in && self.given.password_sign_in.is_none();
        if turned_password_off && !after.has_provider() {
            return Err(AppError::InvalidFields(vec![FieldError {
                field: Cow::Borrowed("password_sign_in"),
                code: "provider_required",
                message: "People need a provider to sign in at before passwords can be turned off.",
            }]));
        }
        Ok(changed)
    }

    /// The stored settings, or those of a new instance when there are none or this version cannot
    /// read them.
    async fn stored_settings(&self) -> Result<StoredSingleSignOnSettings, AppError> {
        Ok(stored_single_sign_on_settings(
            &self.instance_settings.read_all().await?,
        ))
    }

    fn settings_in_use(&self, stored: &StoredSingleSignOnSettings) -> SingleSignOnSettings {
        SingleSignOnSettings::new(&self.given, stored, &self.instance_key)
    }

    fn problem_of(&self, settings: &SingleSignOnSettings) -> Option<SingleSignOnProblem> {
        settings
            .problems(self.redirect_address.is_some())
            .into_iter()
            .next()
    }

    async fn settings_body(
        &self,
        stored: &StoredSingleSignOnSettings,
    ) -> Result<SingleSignOnSettingsBody, AppError> {
        let settings = self.settings_in_use(stored);
        let problem = self.problem_of(&settings);
        let people_not_connected = if settings.has_provider() {
            let issuer = &settings.client.issuer;
            Some(
                self.single_sign_on
                    .count_people_not_connected(issuer)
                    .await?,
            )
        } else {
            None
        };
        Ok(SingleSignOnSettingsBody::new(
            settings,
            problem,
            people_not_connected,
            self.redirect_address.clone(),
            self.given.field_names(),
        ))
    }
}

/// The single sign-on settings among the stored rows, those of a new instance when there are none or
/// this version cannot read them.
fn stored_single_sign_on_settings(stored_rows: &[(String, String)]) -> StoredSingleSignOnSettings {
    stored_rows
        .iter()
        .find(|(key, _)| key == SINGLE_SIGN_ON_SETTINGS_KEY)
        .and_then(|(_, value_text)| serde_json::from_str(value_text).ok())
        .unwrap_or_default()
}

/// The answer to settings with these problems, `None` without one: every field left empty at once,
/// else the first of the others.
fn refusal_of(problems: &[SingleSignOnProblem]) -> Option<AppError> {
    let field_errors: Vec<_> = problems
        .iter()
        .filter_map(|problem| problem.field_error())
        .collect();
    if !field_errors.is_empty() {
        return Some(AppError::InvalidFields(field_errors));
    }
    problems.iter().find_map(|problem| match problem {
        SingleSignOnProblem::ClientSecretRequired => Some(AppError::ClientSecretRequired),
        SingleSignOnProblem::PublicUrlRequired => Some(AppError::PublicUrlRequired),
        SingleSignOnProblem::ClientIdRequired
        | SingleSignOnProblem::RequiredClaimRequired
        | SingleSignOnProblem::RequiredClaimValueRequired => None,
    })
}
